import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ablate } from '../lib/core/evidence.ts'
import { advise, judge, possible, solve } from '../lib/core/solver.ts'
import { formatClock, parseClock } from '../lib/core/time.ts'
import type { Evidence, Mark } from '../lib/core/types.ts'
import { VENUES } from '../lib/scenarios.ts'

const t = (text: string) => parseClock(text)!
const evidence = (venue: 0 | 1, offsets: number[]): Evidence => {
  const { frames, stills, need, travel } = VENUES[venue]
  const [a1, a2, b1, b2] = stills.map((id) => frames[id])
  return {
    desk: [a1, a2].map((f) => ({ t: t(f.clock[0]), mark: f.mark })),
    dock: [b1, b2].map((f) => ({ t: t(f.clock[0]), gate: f.gate! })),
    offsets,
    travel,
    need,
  }
}
const verdict = (e: Evidence, mark?: Mark) => solve(mark ? { ...e, check: { gate: 'NORTH', mark } } : e).verdict

test('clock text and seconds convert both ways', () => {
  for (const text of ['00:00:00', '16:02:10', '23:59:59']) assert.equal(formatClock(t(text)), text)
  for (const text of ['24:00:00', '16:60:00', '16:2:10', '', '16:02']) assert.equal(parseClock(text), null)
})

test('first venue, second by second', () => {
  const rows = solve(evidence(0, [5, 6, 7])).hypotheses.map((h) => {
    const north = h.trips.find((x) => x.gate === 'NORTH')!
    const south = h.trips.find((x) => x.gate === 'SOUTH')!
    return [h.offset, h.route, north.mark, north.duration, formatClock(north.arrival), south.mark, south.duration, formatClock(south.arrival), possible(h)]
  })
  assert.deepEqual(rows, [
    [5, 'straight', 'circle', 8, '16:02:18', 'stripes', 7, '16:02:21', true],
    [5, 'overtake', 'stripes', 4, '16:02:18', 'circle', 11, '16:02:21', true],
    [6, 'straight', 'circle', 7, '16:02:17', 'stripes', 6, '16:02:20', true],
    [6, 'overtake', 'stripes', 3, '16:02:17', 'circle', 10, '16:02:20', false],
    [7, 'straight', 'circle', 6, '16:02:16', 'stripes', 5, '16:02:19', true],
    [7, 'overtake', 'stripes', 2, '16:02:16', 'circle', 9, '16:02:19', false],
  ])
})

test('every state of both venues, with and without the driver', () => {
  const rows = (
    [
      [0, [5, 6, 7], undefined],
      [0, [5, 6, 7], 'circle'],
      [0, [5, 6, 7], 'stripes'],
      [0, [7], undefined],
      [0, [7], 'stripes'],
      [0, [6, 7], undefined],
      [1, [5, 6, 7], undefined],
      [1, [7], undefined],
    ] as const
  ).map(([venue, offsets, mark]) => {
    const e = evidence(venue, [...offsets])
    const solution = solve(mark ? { ...e, check: { gate: 'NORTH', mark } } : e)
    return [solution.verdict, judge(solution, VENUES[venue].witness.claim)]
  })
  assert.deepEqual(rows, [
    ['HOLD', 'possible'],
    ['DO_NOT_RECALL', 'refuted'],
    ['RECALL', 'confirmed'],
    ['DO_NOT_RECALL', 'refuted'],
    ['CONFLICT', null],
    ['DO_NOT_RECALL', 'refuted'],
    ['HOLD', 'possible'],
    ['RECALL', 'refuted'],
  ])
})

test('the driver who finds stripes also settles the clocks', () => {
  const alive = solve({ ...evidence(0, [5, 6, 7]), check: { gate: 'NORTH', mark: 'stripes' } }).hypotheses.filter(possible)
  assert.deepEqual(alive.map((h) => [h.offset, h.route]), [[5, 'overtake']])
})

test('the switches feed the same solver', () => {
  const table = VENUES.map(({ witness }, i) =>
    [{}, { noStickers: true }, { noClocks: true }, { trustWitness: true }].map((s) =>
      [[5, 6, 7], [7]].map((d) => verdict(ablate(evidence(i as 0 | 1, d), s, witness.claim))),
    ),
  )
  const blind = ['HOLD', 'HOLD']
  assert.deepEqual(table, [
    [['HOLD', 'DO_NOT_RECALL'], blind, blind, ['RECALL', 'CONFLICT']],
    [['HOLD', 'RECALL'], blind, blind, ['DO_NOT_RECALL', 'CONFLICT']],
  ])
})

test('what the next look would settle', () => {
  const before = advise(evidence(0, [5, 6, 7]), false)
  assert.deepEqual(before.checks.map((c) => [c.kind, c.settles, c.outcomes.length]), [['flash', 2, 3], ['driver', 2, 2]])
  assert.equal(before.next, 'flash')
  assert.equal(advise(evidence(0, [5, 6, 7]), true).next, 'driver')
  assert.equal(advise(evidence(0, [7]), true).next, null)
  assert.equal(advise({ ...evidence(0, [7]), check: { gate: 'NORTH', mark: 'stripes' } }, true).next, 'recheck')
  // Nobody read the stickers: the driver still settles it, the clocks cannot.
  const blind = advise(ablate(evidence(0, [5, 6, 7]), { noStickers: true }, VENUES[0].witness.claim), false)
  assert.deepEqual(blind.checks.map((c) => c.settles), [0, 2])
  assert.equal(blind.next, 'driver')
})

test('one unread sticker', () => {
  const e = evidence(0, [7])
  e.desk[0].mark = null
  assert.equal(verdict(e), 'HOLD')
  assert.equal(verdict(e, 'circle'), 'DO_NOT_RECALL')
  // The stripes are known to be on the other case, and the clocks sent that one south.
  assert.equal(verdict(e, 'stripes'), 'CONFLICT')
})
