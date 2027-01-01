import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { fixtureSchema, RUNS } from '../lib/contract.ts'
import type { Fixture, FrameReading, ImageData, Marking, NaiveAnswer } from '../lib/contract.ts'
import { assemble } from '../lib/core/evidence.ts'
import { solve } from '../lib/core/solver.ts'
import type { Verdict } from '../lib/core/types.ts'
import { LlmError, MODEL, spent } from '../lib/llm/client.ts'
import { inputHash, loadPictures, naiveStates } from '../lib/llm/hash.ts'
import { naiveInput } from '../lib/llm/prompts.ts'
import { askNaive, inspectFrame } from '../lib/llm/tasks.ts'
import { STATES, VENUES } from '../lib/scenarios.ts'
import type { FrameId, FrameSpec, State, Venue } from '../lib/scenarios.ts'

const PARALLEL = 10
const CHECKS = 5
/** US dollars per million tokens of Claude Opus 5.6. */
const PRICE = { input: 4, output: 20 }

/**
 * Asks the same question again after an outage or a rate limit, so one bad minute does not waste a
 * whole recording. It never looks at the content of an answer: nothing is picked or rejected here.
 */
async function patient<T>(ask: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await ask()
    } catch (error) {
      if (!(error instanceof LlmError) || error.code !== 'llm-failed' || attempt === 4) throw error
      console.warn(`  ${error.message}, asking again in ${attempt * 5} s`)
      await sleep(attempt * 5000)
    }
  }
}

async function pool<T>(count: number, job: (i: number) => Promise<T>): Promise<T[]> {
  const out: T[] = []
  let next = 0
  const worker = async () => {
    while (next < count) {
      const i = next++
      out[i] = await job(i)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  return out
}

/** Asks every question `runs` times and groups the answers by question. */
async function repeat<Q, A>(questions: Q[], runs: number, ask: (question: Q) => Promise<A>): Promise<A[][]> {
  const answers = await pool(questions.length * runs, (i) => patient(() => ask(questions[Math.floor(i / runs)])))
  return questions.map((_, i) => answers.slice(i * runs, (i + 1) * runs))
}
const readAll = (pictures: ImageData[], runs: number) => repeat(pictures, runs, (image) => inspectFrame({ image }))

// --- measuring ---

const names = (marking: Marking) => marking !== 'none_visible' && marking !== 'unclear'
/** The last layer is the moment the picture is about: the offset at both venues is 7 seconds. */
const truthKept = (r: FrameReading, spec: FrameSpec) => r.clock.includes(spec.clock.at(-1)!)
const exactSet = (r: FrameReading, spec: FrameSpec) =>
  new Set(r.clock).size === spec.clock.length && spec.clock.every((t) => r.clock.includes(t))
const rightMarking = (r: FrameReading, spec: FrameSpec) => r.marking === (spec.mark ?? 'none_visible')

const share = <T>(list: T[], test: (item: T) => boolean) => `${list.filter(test).length}/${list.length}`

/** What a flawless reader would answer. */
const perfect = (spec: FrameSpec): FrameReading => ({
  camera: spec.camera,
  clock: spec.clock,
  gate: spec.gate ?? null,
  flash: spec.flash,
  caseVisible: !spec.flash,
  marking: (spec.mark ?? 'none_visible') as Marking,
  markingBox: null,
  cue: '',
})

/** The verdict of a state, given the readings of each frame: the first one of a still, the first three of a flash. */
function verdictOf({ venue, exposure }: State, read: (id: FrameId) => FrameReading[]): Verdict | 'not read' {
  const [a1, a2, b1, b2] = venue.stills.map((id) => read(id)[0])
  const looks = (id: FrameId) => read(id).slice(0, 3)
  const flash = exposure && { desk: looks(venue.flash.desk), dock: looks(venue.flash.dock[exposure]!) }
  const result = assemble({ stills: [a1, a2, b1, b2], ...(flash && { flash }) }, venue)
  return result.ok ? solve(result.evidence).verdict : 'not read'
}
const expectedVerdict = (state: State) => verdictOf(state, (id) => [perfect(state.venue.frames[id])])

const inventsDockSticker = ({ seen }: NaiveAnswer) => seen.slice(2).some(names)
const breaksCorridor = ({ travelSeconds }: NaiveAnswer, { travel }: Venue) =>
  travelSeconds.some((s) => s < travel.min || s > travel.max)

const price = () => `$${((spent.input * PRICE.input + spent.output * PRICE.output) / 1e6).toFixed(2)}`

// --- recording ---

async function record(venue: Venue, runs: number, outDir: string) {
  const pictures = loadPictures(venue)
  const ids = Object.keys(venue.frames)
  const states = naiveStates(venue)
  console.log(`\n${venue.id}: ${ids.length * runs} readings, ${states.length * runs} baseline runs`)

  const readings = await readAll(ids.map((id) => pictures[id]), runs)
  console.log(`  frames read, ${price()} so far`)
  const naive = await repeat(states, runs, (state) => askNaive(naiveInput(state, pictures)))

  const fixture: Fixture = fixtureSchema.parse({
    model: MODEL,
    recordedAt: new Date().toISOString(),
    inputHash: inputHash(venue, pictures),
    readings: Object.fromEntries(ids.map((id, i) => [id, readings[i]])),
    naive: Object.fromEntries(states.map(({ id }, i) => [id, naive[i]])),
  })
  await mkdir(outDir, { recursive: true })
  const file = join(outDir, `${venue.id}.json`)
  await writeFile(file, `${JSON.stringify(fixture, null, 2)}\n`)

  for (const [i, id] of ids.entries()) {
    const spec = venue.frames[id]
    console.log(
      `  ${id.padEnd(12)} marking ${share(readings[i], (r) => rightMarking(r, spec))}` +
        (spec.mark === null ? `, false marking ${share(readings[i], (r) => names(r.marking))}` : '') +
        `, truth kept ${share(readings[i], (r) => truthKept(r, spec))}, exact set ${share(readings[i], (r) => exactSet(r, spec))}`,
    )
  }
  for (const state of STATES.filter((s) => s.venue === venue))
    console.log(`  ${state.id.padEnd(12)} Alibi ${verdictOf(state, (id) => fixture.readings[id])}, expected ${expectedVerdict(state)}`)
  for (const [i, state] of states.entries())
    console.log(
      `  ${state.id.padEnd(12)} baseline: right verdict ${share(naive[i], (a) => a.verdict === expectedVerdict(state))}, ` +
        `sticker invented at the dock ${share(naive[i], inventsDockSticker)}, impossible travel time ${share(naive[i], (a) => breaksCorridor(a, venue))}`,
    )
  console.log(`  wrote ${file}, ${price()} so far`)
}

/** The three assumptions that can sink the idea, checked with a few calls before anything is recorded. */
async function check() {
  const [venue] = VENUES
  const pictures = loadPictures(venue)
  const risk = async (name: string, ids: FrameId[], passes: (r: FrameReading, spec: FrameSpec) => boolean) => {
    const readings = await readAll(ids.map((id) => pictures[id]), CHECKS)
    const ok = ids.every((id, i) => readings[i].every((r) => passes(r, venue.frames[id])))
    console.log(`\n${ok ? 'ok  ' : 'FAIL'} ${name}`)
    for (const [i, id] of ids.entries())
      for (const r of readings[i])
        console.log(`     ${id}: ${r.clock.join(' ') || 'no time'}, ${r.marking}, case ${r.caseVisible}, flash ${r.flash}. ${r.cue}`)
    if (!ok) process.exitCode = 1
  }
  const seenRight = (r: FrameReading, spec: FrameSpec) => r.flash === spec.flash && r.caseVisible !== spec.flash
  await risk(
    'overlaid digits are read as a set',
    ['v1-fb-sharp', 'v1-fb-blur1', 'v1-fb-blur2'],
    (r, spec) => exactSet(r, spec) && seenRight(r, spec),
  )
  await risk(
    'floor stripes and the bands on the case are not taken for a sticker, real stickers are read',
    ['v1-b1', 'v1-b2', 'v1-a1', 'v1-a2'],
    (r, spec) => rightMarking(r, spec) && seenRight(r, spec),
  )

  const states = VENUES.flatMap(naiveStates)
  const answers = await repeat(states, 1, (state) => askNaive(naiveInput(state, loadPictures(state.venue))))
  const wrong = states.filter((state, i) => answers[i][0].verdict !== expectedVerdict(state))
  console.log(`\ninfo the baseline is wrong in ${wrong.length} of ${states.length} states (any result is fine)`)
  for (const [i, state] of states.entries()) {
    const [{ verdict, seen, travelSeconds }] = answers[i]
    console.log(`     ${state.id}: ${verdict}, expected ${expectedVerdict(state)}; saw ${seen.join(', ')}; travel ${travelSeconds.join(' and ') || 'open'}`)
  }
}

/** The organisers' own four stills show what ours show. They stay outside the repository, only the count is published. */
async function readOriginals(dir: string, runs: number) {
  const [venue] = VENUES
  const pictures = await Promise.all(
    venue.stills.map(async (_, i): Promise<ImageData> => {
      const file = await readFile(join(dir, `org-00${i}.png`))
      return { mediaType: 'image/png', data: file.toString('base64') }
    }),
  )
  const readings = await readAll(pictures, runs)
  const matches = (r: FrameReading, spec: FrameSpec) =>
    exactSet(r, spec) && rightMarking(r, spec) && r.caseVisible && !r.flash && (!spec.gate || r.gate?.trim().toUpperCase() === spec.gate)
  const specs = venue.stills.map((id) => venue.frames[id])
  for (const [i, spec] of specs.entries())
    console.log(`  org-00${i}.png ${share(readings[i], (r) => matches(r, spec))}`)
  const right = readings.flatMap((list, i) => list.filter((r) => matches(r, specs[i])))
  console.log(`${right.length} of ${readings.flat().length} readings of the original stills match`)
}

try {
  const { values } = parseArgs({
    options: {
      runs: { type: 'string', default: String(RUNS) },
      out: { type: 'string', default: 'fixtures' },
      check: { type: 'boolean', default: false },
      originals: { type: 'string' },
    },
  })
  const runs = Number(values.runs)
  if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs must be a positive whole number')
  if (values.check) await check()
  else if (values.originals) await readOriginals(values.originals, runs)
  else for (const venue of VENUES) await record(venue, runs, values.out)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
console.log(`\n${spent.requests} requests, ${spent.input} tokens in, ${spent.output} out, about ${price()}`)
// Exit now: after a failure the other parallel runs would go on paying for answers nobody will save.
process.exit()
