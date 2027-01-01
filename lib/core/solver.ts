import type {
  Advice,
  Evidence,
  Hypothesis,
  Mark,
  NextCheck,
  Placement,
  Route,
  Solution,
  Trip,
  Verdict,
  WitnessStatus,
} from './types.ts'

const ROUTES: readonly Route[] = ['straight', 'overtake']

export const possible = (h: Hypothesis): boolean => h.violations.length === 0
export const firm = (v: Verdict): boolean => v === 'RECALL' || v === 'DO_NOT_RECALL'

/** An unread sticker contradicts the driver only when the sticker the driver saw is known to be on the other case. */
const denies = (seen: Mark, here: Mark | null, other: Mark | null) => (here === null ? other === seen : here !== seen)

/** One story: this clock offset and this order at the gates, with everything that speaks against it. */
function tell({ desk, dock, travel, check }: Evidence, offset: number, route: Route): Hypothesis {
  const trips = ([0, 1] as const).map((from): Trip => {
    const to = (route === 'straight' ? from : 1 - from) as 0 | 1
    const arrival = dock[to].t - offset
    return { from, to, mark: desk[from].mark, gate: dock[to].gate, duration: arrival - desk[from].t, arrival }
  }) as [Trip, Trip]
  const violations = trips.flatMap(({ mark, gate, duration }, i): Hypothesis['violations'] => {
    const trip = i as 0 | 1
    return [
      ...(duration < travel.min ? [{ trip, rule: 'too_fast' } as const] : []),
      ...(duration > travel.max ? [{ trip, rule: 'too_slow' } as const] : []),
      ...(check?.gate === gate && denies(check.mark, mark, trips[1 - i].mark) ? [{ trip, rule: 'driver_check' } as const] : []),
    ]
  })
  return { offset, route, trips, violations }
}

/** Tries every clock offset with every route and keeps what the evidence allows. */
export function solve(e: Evidence): Solution {
  const hypotheses = e.offsets.flatMap((offset) => ROUTES.map((route) => tell(e, offset, route)))
  const alive = hypotheses.filter(possible)
  const onGate = [
    // The driver's answer names the sticker even when the desk camera could not.
    ...new Set(alive.map((h) => (e.check?.gate === e.need.gate ? e.check.mark : h.trips.find((t) => t.gate === e.need.gate)!.mark))),
  ]
  const verdict: Verdict =
    onGate.length === 0
      ? 'CONFLICT'
      : onGate.length > 1 || onGate[0] === null
        ? 'HOLD'
        : onGate[0] === e.need.mark
          ? 'DO_NOT_RECALL'
          : 'RECALL'
  return { hypotheses, verdict, onGate }
}

/** How a claim fares in the surviving stories. It never changes them. */
export function judge({ hypotheses }: Solution, claim: Placement): WitnessStatus {
  const alive = hypotheses.filter(possible)
  if (alive.length === 0) return null
  const says = alive.map((h) => h.trips.find((t) => t.gate === claim.gate)?.mark)
  // With an unread sticker the claim can be neither proven nor refuted.
  if (says.some((m) => m === null)) return 'possible'
  const agree = says.filter((m) => m === claim.mark).length
  return agree === alive.length ? 'confirmed' : agree > 0 ? 'possible' : 'refuted'
}

/** What each possible next look would settle. `flashSeen`: the clocks have already been compared. */
export function advise(e: Evidence, flashSeen: boolean): Advice {
  const { hypotheses, verdict } = solve(e)
  const alive = hypotheses.filter(possible)
  const check = (kind: NextCheck['kind'], outcomes: NextCheck['outcomes']): NextCheck => ({
    kind,
    outcomes,
    settles: outcomes.filter((o) => firm(o.verdict)).length,
  })
  const flash = check(
    'flash',
    [...new Set(alive.map((h) => h.offset))].map((d) => ({ answer: d, verdict: solve({ ...e, offsets: [d] }).verdict })),
  )
  const marks = new Set(
    // Nobody read this sticker, so the driver may find the needed one or any other.
    alive.flatMap((h) => h.trips.find((t) => t.gate === e.need.gate)!.mark ?? [e.need.mark, 'other']),
  )
  const driver = check(
    'driver',
    [...marks]
      .map((mark) => ({ answer: mark, verdict: solve({ ...e, check: { gate: e.need.gate, mark } }).verdict }))
      .filter((o) => o.verdict !== 'CONFLICT'),
  )
  const next = firm(verdict)
    ? null
    : verdict === 'CONFLICT'
      ? 'recheck'
      : // The flash comes first: nobody has to stop a van for it.
        !flashSeen && flash.settles > 0
        ? 'flash'
        : 'driver'
  return { checks: flashSeen ? [driver] : [flash, driver], next }
}
