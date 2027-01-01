import assert from 'node:assert/strict'
import { test } from 'node:test'
import { judge, possible, solve } from '../lib/core/solver.ts'
import type { Evidence } from '../lib/core/types.ts'

/** mulberry32: small, seeded, good enough to spread cases. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

/** Plays a true story first, then shows the solver only what two cameras would have caught of it. */
function venue(int: (min: number, max: number) => number) {
  const min = int(0, 12)
  const travel = { min, max: min + int(0, 20) }
  const offset = int(0, 30)
  const leave = [36_000, 36_000 + int(0, 15)]
  const marks = ['circle', 'stripes']
  const gates = int(0, 1) ? ['NORTH', 'SOUTH'] : ['SOUTH', 'NORTH']
  const arrivals = leave
    .map((left, i) => ({ t: left + int(travel.min, travel.max) + offset, mark: marks[i], gate: gates[i] }))
    .sort((a, b) => a.t - b.t)
  const low = offset - int(0, 4)
  const evidence: Evidence = {
    desk: leave.map((t, i) => ({ t, mark: marks[i] })),
    dock: arrivals.map(({ t, gate }) => ({ t, gate })),
    offsets: Array.from({ length: offset - low + 1 + int(0, 4) }, (_, i) => low + i),
    travel,
    need: { mark: marks[int(0, 1)], gate: 'NORTH' },
  }
  return { evidence, offset, truth: arrivals }
}

test('20,000 random venues: a firm verdict is always true', () => {
  const next = random(20270102)
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  const count: Record<string, number> = {}
  for (let i = 0; i < 20_000; i++) {
    const { evidence, offset, truth } = venue(int)
    const north = truth.find((a) => a.gate === 'NORTH')!.mark
    const solution = solve(evidence)
    const { hypotheses, verdict } = solution
    const where = `venue ${i}: ${JSON.stringify({ evidence, offset, truth })}`
    count[verdict] = (count[verdict] ?? 0) + 1

    assert.notEqual(verdict, 'CONFLICT', where)
    if (verdict !== 'HOLD') assert.equal(verdict === 'DO_NOT_RECALL', north === evidence.need.mark, where)
    assert.ok(
      hypotheses.some((h) => possible(h) && h.offset === offset && h.trips.every((t) => truth.some((a) => a.gate === t.gate && a.mark === t.mark))),
      where,
    )
    // Clocks can rule an overtake out, but they can never prove one.
    for (const h of hypotheses)
      if (h.route === 'overtake' && possible(h))
        assert.ok(hypotheses.some((s) => s.route === 'straight' && s.offset === h.offset && possible(s)), where)
    assert.notEqual(judge(solution, { gate: 'NORTH', mark: north }), 'refuted', where)
    // The driver's look always ends the question, and ends it right.
    const checked = solve({ ...evidence, check: { gate: 'NORTH', mark: north } }).verdict
    assert.equal(checked, north === evidence.need.mark ? 'DO_NOT_RECALL' : 'RECALL', where)
  }
  for (const v of ['HOLD', 'RECALL', 'DO_NOT_RECALL']) assert.ok(count[v] > 1000, `${v} came up ${count[v]} times`)
})
