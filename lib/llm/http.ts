import { z } from 'zod'
import type { ApiError, ImageData } from '../contract.ts'
import { LlmError, requestSignal } from './client.ts'

/** One live run of a venue takes 11 requests, so this is five full runs and some spare. */
const MAX_REQUESTS = 60
const WINDOW_MS = 10 * 60_000

const STATUS = { 'bad-request': 400, 'rate-limited': 429, 'llm-failed': 502, 'not-configured': 503 } as const

const fail = (error: ApiError['error'], detail?: string, status: number = STATUS[error]) =>
  Response.json({ error, detail } satisfies ApiError, { status })

// ponytail: best effort. On serverless every instance counts on its own, and outside a trusted proxy the
// header can be faked. The spending limit at the provider is the real protection.
const hits = new Map<string, number>()
let windowEnd = 0

function limited(req: Request): boolean {
  if (Date.now() > windowEnd) {
    hits.clear()
    windowEnd = Date.now() + WINDOW_MS
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  const count = (hits.get(ip) ?? 0) + 1
  hits.set(ip, count)
  return count > MAX_REQUESTS
}

/** Body text, or null once it grows over the cap. Counts real bytes: Content-Length can lie. */
async function readBody(req: Request, maxBytes: number): Promise<string | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = req.body?.getReader()
  for (let next = await reader?.read(); next?.value; next = await reader?.read()) {
    size += next.value.length
    if (size > maxBytes) {
      await reader?.cancel()
      return null
    }
    chunks.push(next.value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Keeps other websites from spending our budget through a visitor's browser. Old browsers send no
 * Sec-Fetch-Site, but for them a JSON content type forces a CORS preflight, which these routes never pass.
 */
function foreign(req: Request): Response | null {
  if (req.headers.get('sec-fetch-site') === 'cross-site')
    return fail('bad-request', 'cross-site requests are not allowed', 403)
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  return type === 'application/json' ? null : fail('bad-request', 'content-type must be application/json', 415)
}

const SIGNATURES: Record<ImageData['mediaType'], RegExp> = {
  'image/png': /^\x89PNG\r\n\x1a\n/,
  'image/jpeg': /^\xff\xd8\xff/,
  'image/webp': /^RIFF[^]{4}WEBP/,
}
/** Whether the first bytes are those of the declared type. 16 characters of base64 hold 12 bytes. */
export const isImage = ({ mediaType, data }: ImageData): boolean =>
  SIGNATURES[mediaType].test(Buffer.from(data.slice(0, 16), 'base64').toString('latin1'))

/** Nobody reads this answer: the client has already hung up. */
const hungUp = () => new Response(null, { status: 499 })

/** Turns a task into a POST handler: check the origin, limit, parse, run, map errors. */
export const route =
  <S extends z.ZodType>(schema: S, maxBytes: number, task: (body: z.output<S>) => Promise<unknown>) =>
  async (req: Request): Promise<Response> => {
    const refused = foreign(req)
    if (refused) return refused
    if (limited(req)) return fail('rate-limited')
    let text: string | null
    try {
      text = await readBody(req, maxBytes)
    } catch (error) {
      if (req.signal.aborted) return hungUp()
      throw error
    }
    if (text === null) return fail('bad-request', 'body is too large')
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      return fail('bad-request', 'body is not JSON')
    }
    const body = schema.safeParse(json)
    if (!body.success) {
      const [{ path, message }] = body.error.issues
      return fail('bad-request', path.length ? `${path.join('.')}: ${message}` : message)
    }
    try {
      return Response.json(await requestSignal.run(req.signal, () => task(body.data)))
    } catch (error) {
      if (req.signal.aborted) return hungUp()
      if (error instanceof LlmError) return fail(error.code, error.message)
      throw error
    }
  }
