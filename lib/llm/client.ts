import { AsyncLocalStorage } from 'node:async_hooks'
import { setTimeout as sleep } from 'node:timers/promises'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import type { Prompt } from './prompts.ts'

/** Recorded and live answers come from this one model. There is no fallback, or they could not be compared. */
export const MODEL = 'claude-opus-5-6'

const PAUSE_MS = 1000

/** Aborts when the caller of the current request goes away. Set per request by `route`, unset in the recorder. */
export const requestSignal = new AsyncLocalStorage<AbortSignal>()

/** `message` is safe to show: it never contains a picture, an answer or the provider's own error text. */
export class LlmError extends Error {
  readonly code: 'llm-failed' | 'not-configured'
  constructor(code: LlmError['code'], message: string) {
    super(message)
    this.code = code
  }
}

/** Tokens billed to this process so far. The recorder prints them as a price. */
export const spent = { requests: 0, input: 0, output: 0 }

let client: Anthropic | undefined

function connect() {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new LlmError('not-configured', 'Live model is not configured on this server')
  // The retry lives in askJson. Logging is off because SDK logs include request bodies, that is, photos.
  return (client ??= new Anthropic({ apiKey, maxRetries: 0, logLevel: 'off' }))
}

type Params = Anthropic.MessageCreateParamsNonStreaming

/**
 * The whole request as it is sent. `inputHash` covers exactly this object, so nothing the model sees can
 * change without making the recorded answers stale.
 */
export const buildRequest = ({ system, user }: Prompt, answer: z.ZodType, effort: 'low' | 'medium'): Params => ({
  model: MODEL,
  // Thinking is always on for this model and counts towards the limit.
  max_tokens: 16_000,
  system,
  messages: [{ role: 'user', content: user }],
  output_config: { effort, format: zodOutputFormat(answer) },
})

/**
 * One structured answer. The request carries a schema the provider can enforce, `result` is what we accept:
 * lengths and number ranges only exist in the second. Once the visitor leaves, nothing more is sent.
 */
export async function askJson<T>(
  request: Params,
  result: z.ZodType<T>,
  { timeoutMs, attempts }: { timeoutMs: number; attempts: number },
): Promise<T> {
  const client = connect()
  const cancelled = requestSignal.getStore()
  for (let attempt = 1; ; attempt++) {
    cancelled?.throwIfAborted()
    // A signal, unlike the SDK's own timeout, also covers a response body that stalls halfway.
    const timeout = AbortSignal.timeout(timeoutMs)
    try {
      const response = await client.messages.create(request, {
        signal: cancelled ? AbortSignal.any([cancelled, timeout]) : timeout,
      })
      spent.requests++
      spent.input += response.usage.input_tokens
      spent.output += response.usage.output_tokens
      // Anything but a normal end (refusal, cut-off, schema failure) is a bad answer, even if it parses.
      if (response.stop_reason !== 'end_turn') throw new Error(`stopped: ${response.stop_reason}`)
      const text = response.content.findLast((block) => block.type === 'text')?.text ?? ''
      return result.parse(JSON.parse(text))
    } catch (error) {
      cancelled?.throwIfAborted()
      if (attempt === attempts || !retryable(error))
        throw new LlmError('llm-failed', timeout.aborted ? 'timed out' : describe(error))
      await sleep(PAUSE_MS, undefined, { signal: cancelled })
    }
  }
}

/** A request the provider refused (bad key, bad input) is refused again. Anything else may go better. */
function retryable(error: unknown): boolean {
  const status = error instanceof Anthropic.APIError ? error.status : undefined
  return status === undefined || status === 429 || status >= 500
}

function describe(error: unknown): string {
  if (error instanceof Anthropic.APIConnectionError) return 'provider unreachable'
  if (error instanceof Anthropic.APIError) return `provider answered ${error.status}`
  return 'answer did not match the schema'
}
