import type { Problem } from './core/evidence.ts'
import { possible } from './core/solver.ts'
import { formatClock } from './core/time.ts'
import type { Advice, Evidence, Gate, Hypothesis, Mark, Route, Rule, Solution, Verdict, WitnessStatus } from './core/types.ts'

/**
 * Every sentence the page says about a verdict. All of it is built from the solution, so a sentence cannot
 * claim something the solver did not find. `[2]` stands for photo 2 on the strip.
 */
export interface Told {
  title: string
  reason: string
}

export const VERDICT_NAMES: Record<Verdict, string> = {
  DO_NOT_RECALL: 'Do not recall',
  RECALL: 'Recall',
  HOLD: 'Hold',
  CONFLICT: 'Conflict',
}

/** A verdict that sends the van somewhere. */
export const firmName = (v: Verdict) => v === 'RECALL' || v === 'DO_NOT_RECALL'

export const gateName = (gate: Gate) => (/^(north|south|east|west)$/i.test(gate) ? gate.toLowerCase() : gate)
export const markName = (mark: Mark | null) => mark ?? 'unread sticker'

/** 5 or 6; 5, 6 or 7. */
export const either = (items: (string | number)[], word = 'or') =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`
const unique = <T>(items: T[]) => [...new Set(items)]

/** What rules a route out at one clock offset. */
export interface Objection {
  offset: number
  trip: 0 | 1
  rule: Rule
  took: number
}
/** The offsets at which a route still works, and the first objection at each of the others. */
export function fate({ hypotheses }: Solution, route: Route): { works: number[]; fails: Objection[] } {
  const own = hypotheses.filter((h) => h.route === route)
  return {
    works: own.filter(possible).map((h) => h.offset),
    fails: own
      .filter((h) => !possible(h))
      .map(({ offset, trips, violations: [{ trip, rule }] }) => ({ offset, trip, rule, took: trips[trip].duration })),
  }
}

/** The name of a film. */
export const storyName = ({ desk }: Evidence, route: Route) =>
  route === 'straight'
    ? 'Nobody overtook'
    : desk.every((d) => d.mark === null)
      ? 'The second case overtook'
      : `The ${markName(desk[1].mark)} overtook`

/** One objection that holds at every offset, on the way to the gate in question if there is one. */
function commonObjection(stories: Hypothesis[], gate: Gate) {
  const shared = stories[0].violations.filter(({ trip, rule }) =>
    stories.every((h) => h.violations.some((v) => v.trip === trip && v.rule === rule)),
  )
  return shared.find((v) => stories[0].trips[v.trip].gate === gate) ?? shared[0]
}

function whyNot(e: Evidence, stories: Hypothesis[]): string {
  const found = commonObjection(stories, e.need.gate)
  if (!found || found.rule === 'driver_check')
    return 'At every clock offset that is left, one of the two walks in the other story breaks the limits of the corridor.'
  const trips = stories.map((h) => h.trips[found.trip])
  const [{ from, to, mark }] = trips
  const took = trips.map((t) => t.duration)
  const [low, high] = [Math.min(...took), Math.max(...took)]
  const seconds = low === high ? `${low} s` : `${low} to ${high} s`
  const arrivals = either(unique(trips.map((t) => t.arrival)).sort((a, b) => a - b).map(formatClock))
  return (
    `Photo [${from + 1}] has the ${markName(mark)} at the desk at ${formatClock(e.desk[from].t)}. ` +
    `Photo [${to + 3}] was taken at ${arrivals} on the desk clock. ` +
    (found.rule === 'too_fast'
      ? `That is ${seconds} for a walk that takes at least ${e.travel.min}.`
      : `That is ${seconds} for a walk that takes at most ${e.travel.max}.`)
  )
}

/** `byWitness`: the sticker at the van was not read there, the volunteer's memory is taken for a fact. */
export function explain(e: Evidence, s: Solution, contents: Record<Mark, string>, byWitness = false): Told {
  const gate = gateName(e.need.gate)
  const goods = (mark: Mark) => (contents[mark] ? `the ${mark}, the ${contents[mark]}` : `the ${mark}`)
  const atGate = (h: Hypothesis) => h.trips.find((t) => t.gate === e.need.gate)!

  if (s.verdict === 'CONFLICT')
    return {
      title: 'Stop. The readings contradict each other.',
      reason: byWitness
        ? `The volunteer puts the ${e.check!.mark} on the ${gate} van, and no story that fits the clocks does. One of them has to be wrong.`
        : e.check
        ? `No story has the ${e.check.mark} at the ${gate} gate and also fits the clocks. Check both again before a van turns around.`
        : 'No clock offset and no order of the cases fits all the readings. Check them again before a van turns around.',
    }

  if (s.verdict === 'HOLD') {
    const title = `Hold. Do not recall the ${gate} van yet.`
    if (s.onGate.includes(null))
      return { title, reason: 'The clocks can rule out an order, but no sticker says which case was which.' }
    // The page accepts no longer walk than this, so these limits limit nothing.
    if (e.travel.min === 0 && e.travel.max === 600)
      return { title, reason: 'If a walk may take any time at all, both stories fit at every clock gap.' }
    const alive = s.hypotheses.filter(possible)
    const wrong = alive.filter((h) => atGate(h).mark !== e.need.mark)
    const bad = unique(wrong.map((h) => h.offset))
    const good = e.offsets.filter((d) => !bad.includes(d))
    const took = either(unique(wrong.map((h) => atGate(h).duration)))
    return {
      title,
      reason:
        `Two stories fit all four photos. If camera B runs ${either(bad)} s ahead, the ${markName(atGate(wrong[0]).mark)} ` +
        `could have overtaken and left on this van: ${took} s for a walk of ${e.travel.min} to ${e.travel.max}.` +
        (good.length > 0 ? ` At ${either(good)} s that story falls apart.` : ''),
    }
  }

  const on = s.onGate[0]!
  const title = s.verdict === 'RECALL' ? `Recall the ${gate} van.` : `Do not recall the ${gate} van.`
  const cargo =
    s.verdict === 'RECALL' ? `It carries ${goods(on)}. It needs ${goods(e.need.mark)}.` : `It carries ${goods(on)} it needs.`
  if (e.check?.gate === e.need.gate) {
    const left = unique(s.hypotheses.filter(possible).map((h) => h.offset))
    if (byWitness) return { title, reason: `The volunteer remembers the ${on} there, and nothing else says so. No photo shows a sticker at the van.` }
    return {
      title,
      reason:
        `${cargo} The sticker was read at the van, and that settles it.` +
        (left.length === 1 && e.offsets.length > 1 ? ` It also sets the clocks: camera B runs ${left[0]} s ahead.` : ''),
    }
  }
  const other = s.hypotheses.filter((h) => atGate(h).mark !== on)
  return {
    title,
    reason:
      `${cargo} ${whyNot(e, other)}` +
      (e.offsets.length > 1 ? ' The exact second stays unknown, and this verdict does not need it.' : ''),
  }
}

/** Why the readings cannot be used at all. */
export function explainProblem(p: Problem, range: { min: number; max: number }): string {
  switch (p.kind) {
    case 'clock':
      return `Photo [${p.still + 1}]: the clock does not give one exact second.`
    case 'gate':
      return `Photo [${p.still + 1}]: no gate name was read.`
    case 'case':
      return `Photo [${p.still + 1}]: no case is in view.`
    case 'order':
      return 'The two photos of one camera are not in time order.'
    case 'same_gate':
      return 'Both dock photos show the same gate.'
    case 'clock_range':
      return `The flash puts camera B ${either(p.seen)} s ahead. The clocks are known to differ by ${range.min} to ${range.max} s.`
  }
}

export function explainNext({ next }: Advice, { need }: Evidence): string {
  const gate = gateName(need.gate)
  if (next === 'flash') return 'Next: let both cameras see one flash. Nobody has to stop a van for that.'
  if (next === 'driver') return `Next: ask the ${gate} driver which sticker is on the case.`
  if (next === 'recheck') return 'Next: read the photos and the clocks again.'
  return 'Nothing more has to be checked.'
}

export const WITNESS: Record<NonNullable<WitnessStatus>, string> = {
  confirmed: 'Turned out right',
  possible: 'Still possible',
  refuted: 'Ruled out',
}
