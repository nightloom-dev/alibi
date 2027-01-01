import { fixtureSchema } from './contract.ts'
import type { Fixture, FrameReading, NaiveAnswer } from './contract.ts'
import { assemble } from './core/evidence.ts'
import { solve } from './core/solver.ts'
import type { Verdict } from './core/types.ts'
import { STATES, VENUES } from './scenarios.ts'
import type { FrameId, FrameSpec, State, Venue } from './scenarios.ts'

/** What the page needs from the recordings. The full files stay on the server. */
export interface Recorded {
  model: string
  /** ISO date of the last recording. */
  recordedAt: string
  readings: Record<FrameId, FrameReading[]>
  /** Keyed by state. Only states on which the baseline was recorded. */
  baseline: Record<string, { verdicts: NaiveAnswer['verdict'][]; first: NaiveAnswer }>
  score: Score
}
export interface Score {
  readings: number
  /** Readings that name the sticker that was drawn, or say that none can be seen. */
  marking: number
  /** Readings of a plain case that name a sticker anyway. */
  invented: number
  plain: number
  /** Readings whose set of times holds the true one. */
  truth: number
  /** Readings whose set of times is exactly the one that was drawn. */
  exact: number
}

/** The first reading of a still, the first three of a flash frame: what the page decides on. */
export const LOOKS = 3
export const stateReadings = ({ venue, exposure }: Pick<State, 'venue' | 'exposure'>, of: (id: FrameId) => readonly FrameReading[]) => {
  const [a1, a2, b1, b2] = venue.stills.map((id) => of(id)[0])
  return {
    stills: [a1, a2, b1, b2] as const,
    ...(exposure && {
      flash: { desk: of(venue.flash.desk).slice(0, LOOKS), dock: of(venue.flash.dock[exposure]!).slice(0, LOOKS) },
    }),
  }
}
export function stateVerdict(state: State, of: (id: FrameId) => readonly FrameReading[]): Verdict {
  const made = assemble(stateReadings(state, of), state.venue)
  return made.ok ? solve(made.evidence).verdict : 'CONFLICT'
}

function score(pairs: [Venue, Fixture][]): Score {
  const out: Score = { readings: 0, marking: 0, invented: 0, plain: 0, truth: 0, exact: 0 }
  for (const [venue, { readings }] of pairs)
    for (const [id, list] of Object.entries(readings)) {
      const { mark, clock } = venue.frames[id]
      for (const r of list) {
        out.readings++
        if (r.marking === (mark ?? 'none_visible')) out.marking++
        if (mark === null) {
          out.plain++
          if (r.marking !== 'none_visible' && r.marking !== 'unclear') out.invented++
        }
        // The last layer of a long exposure is the moment the picture is about.
        if (r.clock.includes(clock.at(-1)!)) out.truth++
        if (new Set(r.clock).size === clock.length && clock.every((t) => r.clock.includes(t))) out.exact++
      }
    }
  return out
}

export function digest(files: unknown[]): Recorded {
  const fixtures = files.map((f) => fixtureSchema.parse(f))
  const pairs = VENUES.map((venue, i): [Venue, Fixture] => [venue, fixtures[i]])
  return {
    model: fixtures[0].model,
    recordedAt: fixtures.map((f) => f.recordedAt).sort().at(-1)!,
    readings: Object.fromEntries(
      pairs.flatMap(([venue, f]) =>
        Object.entries(f.readings).map(([id, list]) => [id, list.slice(0, venue.frames[id].flash ? LOOKS : 1)]),
      ),
    ),
    baseline: Object.fromEntries(
      fixtures.flatMap((f) =>
        Object.entries(f.naive).map(([id, runs]) => [id, { verdicts: runs.map((r) => r.verdict), first: runs[0] }]),
      ),
    ),
    score: score(pairs),
  }
}

/** A reading of a picture exactly as it was drawn. */
export const asDrawn = (spec: FrameSpec): FrameReading => ({
  camera: spec.camera,
  clock: spec.clock,
  gate: spec.gate ?? null,
  flash: spec.flash,
  caseVisible: !spec.flash,
  marking: (spec.mark ?? 'none_visible') as FrameReading['marking'],
  markingBox: null,
  cue: '',
})

/** The verdict each state must lead to, if every picture is read the way it was drawn. */
export const EXPECTED: Record<string, Verdict> = Object.fromEntries(
  STATES.map((state) => [state.id, stateVerdict(state, (id) => [asDrawn(state.venue.frames[id])])]),
)
