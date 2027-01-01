import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { FrameReading } from '../lib/contract.ts'
import { ablate, assemble } from '../lib/core/evidence.ts'
import { advise, solve } from '../lib/core/solver.ts'
import type { Placement } from '../lib/core/types.ts'
import { explain, explainNext, explainProblem, fate } from '../lib/explain.ts'
import { STATES } from '../lib/scenarios.ts'
import type { FrameSpec } from '../lib/scenarios.ts'

const seen = (spec: FrameSpec): FrameReading => ({
  camera: spec.camera, clock: spec.clock, gate: spec.gate ?? null, flash: spec.flash, caseVisible: !spec.flash,
  marking: (spec.mark ?? 'none_visible') as FrameReading['marking'], markingBox: null, cue: '',
})
function evidence(id: string, check?: Placement) {
  const { venue, exposure } = STATES.find((s) => s.id === id)!
  const [a1, a2, b1, b2] = venue.stills.map((f) => seen(venue.frames[f]))
  const flash = exposure && { desk: [seen(venue.frames[venue.flash.desk])], dock: [seen(venue.frames[venue.flash.dock[exposure]!])] }
  const made = assemble({ stills: [a1, a2, b1, b2], ...(flash && { flash }) }, venue, check)
  assert.ok(made.ok)
  return { e: made.evidence, venue, calibrated: made.calibrated }
}
function told(id: string, check?: Placement) {
  const { e, venue, calibrated } = evidence(id, check)
  const s = solve(e)
  return { ...explain(e, s, venue.contents), next: explainNext(advise(e, calibrated), e) }
}

test('every state is told in words that match its verdict', () => {
  assert.deepEqual(told('v1-before'), {
    title: 'Hold. Do not recall the north van yet.',
    reason:
      'Two stories fit all four photos. If camera B runs 5 s ahead, the stripes could have overtaken and left on this van: ' +
      '4 s for a walk of 4 to 11. At 6 or 7 s that story falls apart.',
    next: 'Next: let both cameras see one flash. Nobody has to stop a van for that.',
  })
  assert.deepEqual(told('v1-sharp'), {
    title: 'Do not recall the north van.',
    reason:
      'It carries the circle, the projector it needs. Photo [2] has the stripes at the desk at 16:02:14. ' +
      'Photo [3] was taken at 16:02:16 on the desk clock. That is 2 s for a walk that takes at least 4.',
    next: 'Nothing more has to be checked.',
  })
  assert.equal(
    told('v1-blur1').reason,
    'It carries the circle, the projector it needs. Photo [2] has the stripes at the desk at 16:02:14. ' +
      'Photo [3] was taken at 16:02:16 or 16:02:17 on the desk clock. That is 2 to 3 s for a walk that takes at least 4. ' +
      'The exact second stays unknown, and this verdict does not need it.',
  )
  assert.equal(told('v1-blur2').title, 'Hold. Do not recall the north van yet.')
  assert.equal(told('v1-blur2').next, 'Next: ask the north driver which sticker is on the case.')
  assert.equal(told('v2-before').title, 'Hold. Do not recall the north van yet.')
  assert.deepEqual(told('v2-sharp'), {
    title: 'Recall the north van.',
    reason:
      'It carries the diamond, the sound mixer. It needs the triangle, the projector. Photo [2] has the triangle at the desk ' +
      'at 16:05:14. Photo [3] was taken at 16:05:16 on the desk clock. That is 2 s for a walk that takes at least 4.',
    next: 'Nothing more has to be checked.',
  })
})

test('a look at the sticker settles the verdict and can set the clocks', () => {
  assert.equal(
    told('v1-before', { mark: 'stripes', gate: 'NORTH' }).reason,
    'It carries the stripes, the sound mixer. It needs the circle, the projector. ' +
      'The sticker was read at the van, and that settles it. It also sets the clocks: camera B runs 5 s ahead.',
  )
  assert.equal(
    told('v1-sharp', { mark: 'stripes', gate: 'NORTH' }).reason,
    'No story has the stripes at the north gate and also fits the clocks. Check both again before a van turns around.',
  )
})

test('with the stickers ignored the page does not pretend to know the case', () => {
  const { e, venue } = evidence('v1-sharp')
  const blind = ablate(e, { noStickers: true }, venue.witness.claim)
  assert.equal(explain(blind, solve(blind), venue.contents).reason, 'The clocks can rule out an order, but no sticker says which case was which.')
})

test('each route knows where it works and what stops it elsewhere', () => {
  const s = solve(evidence('v1-before').e)
  assert.deepEqual(fate(s, 'straight'), { works: [5, 6, 7], fails: [] })
  assert.deepEqual(fate(s, 'overtake'), {
    works: [5],
    fails: [{ offset: 6, trip: 1, rule: 'too_fast', took: 3 }, { offset: 7, trip: 1, rule: 'too_fast', took: 2 }],
  })
})

test('unusable readings name the photo', () => {
  assert.equal(explainProblem({ kind: 'clock', still: 2 }, { min: 5, max: 7 }), 'Photo [3]: the clock does not give one exact second.')
  assert.equal(
    explainProblem({ kind: 'clock_range', seen: [9] }, { min: 5, max: 7 }),
    'The flash puts camera B 9 s ahead. The clocks are known to differ by 5 to 7 s.',
  )
})
