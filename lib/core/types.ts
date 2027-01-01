/** What a sticker shows: 'circle', 'stripes', ... */
export type Mark = string
/** The name painted over a dock gate: 'NORTH', 'SOUTH', ... */
export type Gate = string
/** Whole seconds since midnight. */
export type Seconds = number

/** One sticker on one gate. The volunteer's words and the driver's answer both have this shape. */
export interface Placement {
  mark: Mark
  gate: Gate
}

/** Everything the solver may use. The volunteer's words have no place here, so they cannot move a verdict. */
export interface Evidence {
  /** Exactly two, in time order, on the desk clock. `null`: the sticker could not be read. */
  desk: { t: Seconds; mark: Mark | null }[]
  /** Exactly two, in time order, on the dock clock. */
  dock: { t: Seconds; gate: Gate }[]
  /** How many seconds the dock clock may run ahead: desk time = dock time - offset. */
  offsets: number[]
  /** Seconds in the corridor, both ends included, the same for both cases. */
  travel: { min: number; max: number }
  /** What had to leave, and through which gate. */
  need: Placement
  /** The driver looked at the sticker. A hard fact. */
  check?: Placement
}

export interface Trip {
  /** Index in `Evidence.desk` and in `Evidence.dock`. */
  from: 0 | 1
  to: 0 | 1
  mark: Mark | null
  gate: Gate
  duration: number
  /** On the desk clock. */
  arrival: Seconds
}

export type Rule = 'too_fast' | 'too_slow' | 'driver_check'
/** `straight`: first out, first in. `overtake`: the second case passed the first. */
export type Route = 'straight' | 'overtake'

export interface Hypothesis {
  offset: number
  route: Route
  /** In the order the cases left the desk. */
  trips: [Trip, Trip]
  /** `trip` is an index in `trips`. Empty: the story is possible. */
  violations: { trip: 0 | 1; rule: Rule }[]
}

export type Verdict = 'DO_NOT_RECALL' | 'RECALL' | 'HOLD' | 'CONFLICT'
/** How the volunteer's words fare in the stories that survive. `null`: nothing survives, so no conclusion. */
export type WitnessStatus = 'confirmed' | 'possible' | 'refuted' | null

export interface Solution {
  /** Every offset with every route, impossible ones included: the page shows what ruled them out. */
  hypotheses: Hypothesis[]
  verdict: Verdict
  /** Stickers that reach the needed gate in the surviving stories, without repeats. */
  onGate: (Mark | null)[]
}

export interface NextCheck {
  kind: 'flash' | 'driver'
  /** One entry per possible answer, with the verdict it would give. */
  outcomes: { answer: number | Mark; verdict: Verdict }[]
  /** How many of those verdicts are firm. */
  settles: number
}

export interface Advice {
  checks: NextCheck[]
  /** What to do next. `null`: the verdict is firm. `recheck`: the readings contradict each other. */
  next: 'flash' | 'driver' | 'recheck' | null
}
