import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, beforeEach, test } from 'node:test'
import { POST as inspect } from '../app/api/inspect-frame/route.ts'
import { POST as naive } from '../app/api/naive/route.ts'
import { loadPictures, naiveStates } from '../lib/llm/hash.ts'
import { naiveInput } from '../lib/llm/prompts.ts'
import { VENUES } from '../lib/scenarios.ts'

/** A local stand-in for the provider. Each request takes the next answer: a status code, output text or silence. */
let answers: (number | string)[] = []
/** Called when a request gets the answer 'hang', that is, none at all. */
let onHang = () => {}
let requests: any[] = []
const provider = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  requests.push(JSON.parse(body))
  const answer = answers.shift() ?? 500
  if (answer === 'hang') return onHang()
  res.setHeader('content-type', 'application/json')
  if (typeof answer === 'number') {
    res.statusCode = answer
    return res.end(JSON.stringify({ error: { message: 'secret: what the request said' } }))
  }
  const [, stop_reason, text] = /^(?:(\w+):)?([^]*)$/.exec(answer)!
  // Thinking is always on, so the text is never the first block.
  const content = [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text }]
  const usage = { input_tokens: 1, output_tokens: 1 }
  res.end(JSON.stringify({ type: 'message', role: 'assistant', stop_reason: stop_reason ?? 'end_turn', content, usage }))
})
await new Promise<void>((done) => provider.listen(0, '127.0.0.1', done))
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(provider.address() as AddressInfo).port}`
after(() => {
  provider.close()
  provider.closeAllConnections()
})

let visitor = 0
beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = 'test'
  answers = []
  requests = []
  visitor++
})

const request = (body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) =>
  new Request('http://local/api', {
    method: 'POST',
    // Every test is its own visitor, so they do not use up each other's limit.
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${visitor}`, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    signal,
  })
type Route = (req: Request) => Promise<Response>
const post = async (route: Route, body: unknown, headers?: Record<string, string>) => {
  const res = await route(request(body, headers))
  return { status: res.status, body: await res.json() }
}

const [venue] = VENUES
const pictures = loadPictures(venue)
const image = pictures['v1-a1']
const naiveBody = naiveInput(naiveStates(venue)[0], pictures)
const reading = {
  camera: 'A',
  clock: ['16:02:10'],
  gate: null,
  flash: false,
  caseVisible: true,
  marking: 'circle',
  markingBox: [500, 400, 130, 150],
  cue: 'A dark disc on a cream label.',
}
const answer = {
  verdict: 'HOLD',
  onGate: 'unclear',
  seen: ['circle', 'stripes', 'none_visible', 'none_visible'],
  travelSeconds: [],
  explanation: 'Both orders fit an offset of 5.',
}
const good = JSON.stringify(reading)

test('a valid answer comes back as it is', async () => {
  answers = [good, JSON.stringify(answer)]
  assert.deepEqual(await post(inspect, { image }), { status: 200, body: reading })
  assert.deepEqual(await post(naive, naiveBody), { status: 200, body: answer })
  assert.deepEqual(requests[0].messages[0].content[0].source, {
    type: 'base64',
    media_type: 'image/png',
    data: image.data,
  })
})

test('no key: 503 and no request', async () => {
  delete process.env.ANTHROPIC_API_KEY
  for (const [route, body] of [[inspect, { image }], [naive, naiveBody]] as [Route, unknown][]) {
    const res = await post(route, body)
    assert.equal(res.status, 503)
    assert.equal(res.body.error, 'not-configured')
  }
  assert.equal(requests.length, 0)
})

test('a frame is read again after an answer our schema rejects', async () => {
  const wrong = [{ markingBox: [1, 2, 3] }, { clock: ['25:00:00'] }, { marking: 'hexagon' }]
  answers = wrong.flatMap((part) => [JSON.stringify({ ...reading, ...part }), good])
  for (const _ of wrong) assert.equal((await post(inspect, { image })).status, 200)
  assert.equal(requests.length, 2 * wrong.length)
})

test('the baseline is asked once, and a stop other than end_turn is a failure even if the text parses', async () => {
  const text = JSON.stringify(answer)
  for (const first of ['not json', `refusal:${text}`, `max_tokens:${text}`, `schema_enforcement_failed:${text}`, 500]) {
    answers = [first, text]
    requests = []
    const res = await post(naive, naiveBody)
    assert.equal(res.status, 502, String(first))
    assert.equal(res.body.error, 'llm-failed')
    // The provider's own text may quote the request.
    assert.doesNotMatch(JSON.stringify(res.body), /secret/)
    assert.equal(requests.length, 1)
  }
})

test('a request the provider refused is not sent again', async () => {
  answers = [401, good]
  const body = { error: 'llm-failed', detail: 'provider answered 401' }
  assert.deepEqual(await post(inspect, { image }), { status: 502, body })
  assert.equal(requests.length, 1)
})

test('bad bodies give 400 without a request', async () => {
  const { witness, ...silent } = naiveBody
  const three = [image, image, image]
  const bad: [string, Route, unknown, RegExp][] = [
    ['a file name', inspect, { image, name: 'v1-a1.png' }, /name/],
    ['a scenario', inspect, { image: { ...image, venue: 'venue-1' } }, /^image: .*venue/],
    ['another type', inspect, { image: { ...image, mediaType: 'image/gif' } }, /^image\.mediaType/],
    ['a PNG called JPEG', inspect, { image: { ...image, mediaType: 'image/jpeg' } }, /^image: .*declared type/],
    ['text called PNG', inspect, { image: { ...image, data: btoa('<svg xmlns="x"></svg>') } }, /declared type/],
    ['not base64', inspect, { image: { ...image, data: '***' } }, /^image\.data/],
    ['not JSON', inspect, '{', /JSON/],
    ['stickers known in advance', naive, { ...naiveBody, marks: ['circle'] }, /marks/],
    ['five frames', naive, { ...naiveBody, frames: [...naiveBody.frames, image] }, /^frames/],
    ['one false frame', naive, { ...naiveBody, frames: [...three, { ...image, mediaType: 'image/webp' }] }, /^frames: .*declared type/],
    ['no volunteer', naive, silent, /^witness/],
    ['a long speech', naive, { ...naiveBody, witness: 'x'.repeat(301) }, /^witness/],
  ]
  for (const [name, route, body, detail] of bad) {
    const res = await post(route, body)
    assert.equal(res.status, 400, name)
    assert.equal(res.body.error, 'bad-request', name)
    assert.match(res.body.detail, detail, name)
  }
  assert.equal(requests.length, 0)
})

/** A PNG signature followed by nothing of use, in exactly `length` characters of base64. */
const heavy = (length: number) => ({ mediaType: 'image/png', data: 'iVBORw0KGgoAAAAA'.padEnd(length, 'A') })

test('each route has its own limit on the body', async () => {
  const MB = 1024 * 1024
  const frames = (length: number) => ({ ...naiveBody, frames: Array(4).fill(heavy(length)) })
  answers = [good, JSON.stringify(answer)]
  assert.equal((await post(inspect, { image: heavy(MB - 100) })).status, 200)
  assert.equal((await post(naive, frames(MB - 400))).status, 200)
  requests = []
  const body = { error: 'bad-request', detail: 'body is too large' }
  assert.deepEqual(await post(inspect, { image: heavy(MB) }), { status: 400, body })
  assert.deepEqual(await post(naive, frames(MB)), { status: 400, body })
  assert.equal(requests.length, 0)
})

test('the 61st request of a visitor is refused, other visitors are not affected', async () => {
  for (let i = 0; i < 60; i++) assert.equal((await post(inspect, {})).status, 400)
  assert.deepEqual(await post(inspect, {}), { status: 429, body: { error: 'rate-limited' } })
  assert.equal((await post(inspect, {}, { 'x-forwarded-for': '10.9.9.9' })).status, 400)
})

test('other websites cannot spend the budget through a visitor’s browser', async () => {
  assert.equal((await post(inspect, { image }, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await post(inspect, { image }, { 'content-type': 'text/plain' })).status, 415)
  assert.equal(requests.length, 0)
})

test('when the visitor leaves, the request is cancelled and not sent again', async () => {
  const visit = new AbortController()
  onHang = () => visit.abort()
  answers = ['hang', good]
  assert.equal((await inspect(request({ image }, {}, visit.signal))).status, 499)
  assert.equal(requests.length, 1)
})
