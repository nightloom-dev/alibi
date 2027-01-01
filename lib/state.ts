import type { FrameReading, NaiveAnswer } from './contract.ts'
import { ablate, assemble } from './core/evidence.ts'
import type { Assembled, Switches } from './core/evidence.ts'
import { advise, judge, possible, solve } from './core/solver.ts'
import type { Advice, Evidence, Mark, Solution, Verdict, WitnessStatus } from './core/types.ts'
import { explain, explainProblem } from './explain.ts'
import type { Told } from './explain.ts'
import { buildVenue, draftOf } from './own.ts'
import type { Draft } from './own.ts'
import { asDrawn, stateReadings } from './recorded.ts'
import type { Recorded } from './recorded.ts'
import { EXPOSURES, VENUES } from './scenarios.ts'
import type { Exposure, FrameId, Venue } from './scenarios.ts'

export type Scene = 'first' | 'second' | 'own'
export type Run =
  | { at: 'rest' }
  | { at: 'running'; waiting: FrameId[] }
  | { at: 'failed'; why: string }

export interface State {
  scene: Scene
  /** `null`: nobody has looked at the flash yet. */
  exposure: Record<Scene, Exposure | null>
  /** The sticker the driver read at the van. */
  driver: Mark | null
  /** The clock offset the films are shown at. `null`: the one that leaves most stories alive. */
  offset: number | null
  switches: Switches
  live: Record<FrameId, FrameReading[]>
  hand: Record<FrameId, FrameReading>
  /** What one prompt with all the pictures answered in the last live run, by scene and exposure. */
  onePrompt: Record<string, NaiveAnswer>
  draft: Draft
  /** The visitor's own photos, as data URLs. */
  photos: Record<FrameId, string>
  run: Run
}

export type Action =
  | { do: 'go'; scene: Scene; exposure?: Exposure | null }
  | { do: 'driver'; mark: Mark | null }
  | { do: 'offset'; offset: number }
  | { do: 'switch'; name: keyof Switches; on: boolean }
  | { do: 'hand'; id: FrameId; reading: FrameReading }
  | { do: 'read'; id: FrameId; looks: FrameReading[] }
  | { do: 'onePrompt'; key: string; answer: NaiveAnswer }
  | { do: 'run'; run: Run }
  /** Forget what was read live or set by hand for these pictures. */
  | { do: 'recorded'; ids: FrameId[] }
  | { do: 'draft'; draft: Draft }
  | { do: 'photo'; id: FrameId; url: string | null }

export const START: State = {
  scene: 'first',
  exposure: { first: 'sharp', second: 'sharp', own: null },
  driver: null,
  offset: null,
  switches: {},
  live: {},
  hand: {},
  onePrompt: {},
  draft: draftOf(VENUES[0]),
  photos: {},
  run: { at: 'rest' },
}

const without = <T>(all: Record<string, T>, ids: string[]): Record<string, T> =>
  Object.fromEntries(Object.entries(all).filter(([id]) => !ids.includes(id)))

/** Where the answer of one prompt to this scene is kept. */
export const promptKey = (scene: Scene, exposure: Exposure | null) => `${scene} ${exposure}`
const OWN_PROMPTS = [null, ...EXPOSURES].map((e) => promptKey('own', e))

export function reducer(s: State, a: Action): State {
  switch (a.do) {
    case 'go': {
      const exposure = a.exposure === undefined ? s.exposure : { ...s.exposure, [a.scene]: a.exposure }
      // The driver answers about one van and the offset belongs to one set of clocks.
      return { ...s, scene: a.scene, exposure, driver: null, offset: null, run: s.run.at === 'failed' ? { at: 'rest' } : s.run }
    }
    case 'driver':
      return { ...s, driver: a.mark, offset: null }
    case 'offset':
      return { ...s, offset: a.offset }
    case 'switch':
      return { ...s, switches: { ...s.switches, [a.name]: a.on }, offset: null }
    case 'hand':
      return { ...s, hand: { ...s.hand, [a.id]: a.reading }, offset: null }
    case 'read':
      return {
        ...s,
        live: { ...s.live, [a.id]: a.looks },
        hand: without(s.hand, [a.id]),
        offset: null,
        run: s.run.at === 'running' ? { at: 'running', waiting: s.run.waiting.filter((id) => id !== a.id) } : s.run,
      }
    case 'onePrompt':
      return { ...s, onePrompt: { ...s.onePrompt, [a.key]: a.answer } }
    case 'run':
      return { ...s, run: a.run }
    case 'recorded':
      return { ...s, live: without(s.live, a.ids), hand: without(s.hand, a.ids), offset: null, run: { at: 'rest' } }
    case 'draft': {
      // New pictures: what was read from the old ones says nothing about them. Photos stay, they are not drawn.
      const drawn = Object.keys(buildVenue(a.draft).frames).filter((id) => !s.photos[id])
      return {
        ...s,
        draft: a.draft,
        live: without(s.live, drawn),
        hand: without(s.hand, drawn),
        onePrompt: without(s.onePrompt, OWN_PROMPTS),
        driver: null,
        offset: null,
      }
    }
    case 'photo':
      return {
        ...s,
        photos: a.url === null ? without(s.photos, [a.id]) : { ...s.photos, [a.id]: a.url },
        live: without(s.live, [a.id]),
        hand: without(s.hand, [a.id]),
        onePrompt: without(s.onePrompt, OWN_PROMPTS),
        driver: null,
        offset: null,
      }
  }
}

export type Source = 'recorded' | 'live' | 'hand' | 'mixed' | 'drawn'

export interface View {
  venue: Venue
  exposure: Exposure | null
  /** The pictures on the strip, in order. */
  ids: FrameId[]
  looks: Record<FrameId, readonly FrameReading[]>
  source: Source
  /** Own photos that nobody has read yet. */
  unread: FrameId[]
  made: Assembled | null
  evidence: Evidence | null
  solution: Solution | null
  verdict: Verdict
  told: Told
  witness: WitnessStatus
  advice: Advice | null
  calibrated: boolean
  /** The offset the films are shown at. */
  offset: number | null
}

/** Everything on the page that follows from the state. There is no second place where a verdict is made. */
export function view(s: State, recorded: Recorded): View {
  const venue = s.scene === 'own' ? buildVenue(s.draft) : VENUES[s.scene === 'first' ? 0 : 1]
  const exposure = s.exposure[s.scene]
  const ids = [...venue.stills, ...(exposure ? [venue.flash.desk, venue.flash.dock[exposure]!] : [])]
  const base = (id: FrameId): readonly FrameReading[] =>
    s.scene !== 'own' ? recorded.readings[id] : s.photos[id] ? [] : [asDrawn(venue.frames[id])]
  const look = (id: FrameId) => (s.hand[id] ? [s.hand[id]] : (s.live[id] ?? base(id)))
  const looks = Object.fromEntries(ids.map((id) => [id, look(id)]))
  const unread = ids.filter((id) => looks[id].length === 0)
  const kinds = new Set(ids.map((id) => (s.hand[id] ? 'hand' : s.live[id] ? 'live' : 'base')))
  const source: Source = kinds.has('hand')
    ? 'hand'
    : kinds.size > 1
      ? 'mixed'
      : kinds.has('live')
        ? 'live'
        : s.scene === 'own'
          ? 'drawn'
          : 'recorded'
  const common = { venue, exposure, ids, looks, source, unread }
  const nothing = { evidence: null, solution: null, witness: null, advice: null, calibrated: false, offset: null }
  if (unread.length > 0)
    return {
      ...common,
      ...nothing,
      made: null,
      verdict: 'HOLD',
      told: {
        title: 'Nothing has been read yet.',
        reason: 'Run the live model on your photos, or open each photo and set by hand what it shows.',
      },
    }

  const check = s.driver ? { mark: s.driver, gate: venue.need.gate } : undefined
  const made = assemble(stateReadings({ venue, exposure }, (id) => looks[id]), venue, check)
  if (!made.ok)
    return {
      ...common,
      ...nothing,
      made,
      verdict: 'CONFLICT',
      told: {
        title: 'Stop. The readings cannot be right.',
        reason: made.problems.map((p) => explainProblem(p, venue.offsetRange)).join(' '),
      },
    }

  const evidence = ablate(made.evidence, s.switches, venue.witness.claim)
  const solution = solve(evidence)
  const alive = (d: number) => solution.hypotheses.filter((h) => h.offset === d && possible(h)).length
  const offset =
    s.offset !== null && evidence.offsets.includes(s.offset)
      ? s.offset
      : evidence.offsets.reduce((best, d) => (alive(d) >= alive(best) ? d : best))
  return {
    ...common,
    made,
    evidence,
    solution,
    verdict: solution.verdict,
    told: explain(evidence, solution, venue.contents, s.switches.trustWitness),
    witness: judge(solution, venue.witness.claim),
    advice: advise(evidence, made.calibrated),
    calibrated: made.calibrated,
    offset,
  }
}
