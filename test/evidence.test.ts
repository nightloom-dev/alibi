import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { FrameReading } from '../lib/contract.ts'
import { assemble } from '../lib/core/evidence.ts'
import type { Readings, Setup } from '../lib/core/evidence.ts'
import { solve } from '../lib/core/solver.ts'
import { VENUES } from '../lib/scenarios.ts'
import type { Exposure, FrameId, Venue } from '../lib/scenarios.ts'

/** What a perfect reader would answer for a frame. */
const truth = ({ frames }: Venue, id: FrameId): FrameReading => ({
  camera: frames[id].camera,
  clock: frames[id].clock,
  gate: frames[id].gate ?? null,
  flash: frames[id].flash,
  caseVisible: !frames[id].flash,
  marking: (frames[id].mark as FrameReading['marking']) ?? 'none_visible',
  markingBox: null,
  cue: '',
})
const perfect = (venue: Venue, exposure?: Exposure): Readings => ({
  stills: venue.stills.map((id) => truth(venue, id)) as unknown as Readings['stills'],
  ...(exposure && { flash: { desk: [truth(venue, venue.flash.desk)], dock: [truth(venue, venue.flash.dock[exposure]!)] } }),
})
const [first] = VENUES
const setup: Setup = first
const edit = (still: number, change: Partial<FrameReading>, base = perfect(first)): Readings => ({
  ...base,
  stills: base.stills.map((r, i) => (i === still ? { ...r, ...change } : r)) as unknown as Readings['stills'],
})
const evidenceOf = (r: Readings) => {
  const a = assemble(r, setup)
  assert.ok(a.ok, JSON.stringify(a))
  return a
}

test('perfect readings give the expected offsets and verdicts', () => {
  const rows = VENUES.flatMap((v) =>
    ([undefined, 'sharp', 'blur1', 'blur2'] as const)
      .filter((x) => !x || v.flash.dock[x])
      .map((x) => {
        const a = assemble(perfect(v, x), v)
        assert.ok(a.ok)
        return [v.id, x, a.evidence.offsets.join(), a.calibrated, solve(a.evidence).verdict]
      }),
  )
  assert.deepEqual(rows, [
    ['venue-1', undefined, '5,6,7', false, 'HOLD'],
    ['venue-1', 'sharp', '7', true, 'DO_NOT_RECALL'],
    ['venue-1', 'blur1', '6,7', true, 'DO_NOT_RECALL'],
    ['venue-1', 'blur2', '5,6,7', true, 'HOLD'],
    ['venue-2', undefined, '5,6,7', false, 'HOLD'],
    ['venue-2', 'sharp', '7', true, 'RECALL'],
  ])
})

test('three looks at the flash are merged, so one overconfident look cannot narrow the clocks', () => {
  const r = perfect(first, 'blur1')
  const [look] = r.flash!.dock
  const looks = [{ ...look, clock: ['16:03:07'] }, { ...look, clock: ['16:03:06'] }, { ...look, clock: ['16:03:07'] }]
  assert.deepEqual(evidenceOf({ ...r, flash: { ...r.flash!, dock: looks } }).evidence.offsets, [6, 7])
})

test('a flash most looks do not confirm is not a calibration', () => {
  const r = perfect(first, 'sharp')
  const [look] = r.flash!.dock
  const a = evidenceOf({ ...r, flash: { ...r.flash!, dock: [look, { ...look, flash: false }, { ...look, flash: false }] } })
  assert.deepEqual([a.calibrated, a.evidence.offsets, a.warnings], [false, [5, 6, 7], [{ kind: 'no_flash' }]])
})

test('a flash outside the known clock range is a conflict, not a guess', () => {
  const r = perfect(first, 'sharp')
  const dock = [{ ...r.flash!.dock[0], clock: ['16:03:12'] }]
  assert.deepEqual(assemble({ ...r, flash: { ...r.flash!, dock } }, setup), {
    ok: false,
    problems: [{ kind: 'clock_range', seen: [12] }],
  })
})

test('unread and equal stickers become unknown', () => {
  assert.equal(evidenceOf(edit(0, { marking: 'unclear' })).evidence.desk[0].mark, null)
  const same = evidenceOf(edit(0, { marking: 'stripes' }))
  assert.deepEqual([same.evidence.desk.map((d) => d.mark), same.warnings], [[null, null], [{ kind: 'same_sticker' }]])
})

test('a sticker reported on a dock still is a warning and never a fact', () => {
  const a = evidenceOf(edit(2, { marking: 'stripes' }))
  assert.deepEqual(a.warnings, [{ kind: 'dock_sticker', still: 2, mark: 'stripes' }])
  assert.deepEqual(a.evidence, evidenceOf(perfect(first)).evidence)
})

test('a gap in a still stops the solver and names the still', () => {
  const problems = (r: Readings) => {
    const a = assemble(r, setup)
    return a.ok ? [] : a.problems
  }
  assert.deepEqual(problems(edit(1, { clock: ['16:02:14', '16:02:15'] })), [{ kind: 'clock', still: 1 }])
  assert.deepEqual(problems(edit(1, { clock: [] })), [{ kind: 'clock', still: 1 }])
  assert.deepEqual(problems(edit(2, { gate: null })), [{ kind: 'gate', still: 2 }])
  assert.deepEqual(problems(edit(3, { caseVisible: false })), [{ kind: 'case', still: 3 }])
  assert.deepEqual(problems(edit(3, { gate: 'north' })), [{ kind: 'same_gate' }])
  assert.deepEqual(problems(edit(1, { clock: ['16:02:09'] })), [{ kind: 'order' }])
})
