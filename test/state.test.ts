import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildVenue, draftErrors, draftOf } from '../lib/own.ts'
import { asDrawn, digest } from '../lib/recorded.ts'
import { VENUES } from '../lib/scenarios.ts'
import { reducer, START, view } from '../lib/state.ts'
import type { Action, State } from '../lib/state.ts'

const file = (id: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${id}.json`, import.meta.url), 'utf8'))
const recorded = digest([file('venue-1'), file('venue-2')])
const after = (...actions: Action[]): State => actions.reduce(reducer, START)
const verdict = (...actions: Action[]) => view(after(...actions), recorded).verdict

test('the page opens on a firm verdict from the recorded readings', () => {
  const v = view(START, recorded)
  assert.equal(v.verdict, 'DO_NOT_RECALL')
  assert.equal(v.source, 'recorded')
  assert.equal(v.offset, 7)
})

test('the driver settles what the clocks cannot, and only for the van that was asked', () => {
  const before: Action = { do: 'go', scene: 'first', exposure: null }
  assert.equal(verdict(before), 'HOLD')
  assert.equal(verdict(before, { do: 'driver', mark: 'circle' }), 'DO_NOT_RECALL')
  assert.equal(verdict(before, { do: 'driver', mark: 'stripes' }), 'RECALL')
  assert.equal(after(before, { do: 'driver', mark: 'stripes' }, { do: 'go', scene: 'second' }).driver, null)
})

test('before the flash the films open at the offset that keeps both stories alive', () => {
  assert.equal(view(after({ do: 'go', scene: 'first', exposure: null }), recorded).offset, 5)
})

test('switching evidence off goes through the same solver', () => {
  assert.equal(verdict({ do: 'switch', name: 'noStickers', on: true }), 'HOLD')
  assert.equal(verdict({ do: 'switch', name: 'noClocks', on: true }), 'HOLD')
  assert.equal(verdict({ do: 'switch', name: 'trustWitness', on: true }), 'CONFLICT')
  assert.equal(verdict({ do: 'go', scene: 'first', exposure: null }, { do: 'switch', name: 'trustWitness', on: true }), 'RECALL')
})

test('a reading set by hand changes the verdict and can be taken back', () => {
  const id = 'v1-fb-sharp'
  const set: Action = { do: 'hand', id, reading: { ...recorded.readings[id][0], clock: ['16:03:05'] } }
  assert.equal(verdict(set), 'HOLD')
  assert.equal(view(after(set), recorded).source, 'hand')
  assert.equal(verdict(set, { do: 'recorded', ids: [id] }), 'DO_NOT_RECALL')
})

test('a case of your own starts as a copy, keeps its draft between tabs and waits for unread photos', () => {
  for (const venue of VENUES) {
    const copy = buildVenue(draftOf(venue))
    assert.deepEqual(copy.stills.map((id) => asDrawn(copy.frames[id])), venue.stills.map((id) => asDrawn(venue.frames[id])))
    assert.deepEqual(copy.need, venue.need)
    assert.deepEqual(copy.witness, venue.witness)
  }
  const own: Action = { do: 'go', scene: 'own' }
  assert.equal(verdict(own), 'HOLD')
  assert.equal(verdict(own, { do: 'go', scene: 'own', exposure: 'sharp' }), 'DO_NOT_RECALL')
  const draft = { ...START.draft, needed: 1 as const }
  const changed = after(own, { do: 'draft', draft }, { do: 'go', scene: 'first' }, { do: 'go', scene: 'own', exposure: 'sharp' })
  assert.equal(view(changed, recorded).verdict, 'RECALL')
  const photo = view(after(own, { do: 'photo', id: 'own-a1', url: 'data:,' }), recorded)
  assert.deepEqual(photo.unread, ['own-a1'])
  assert.equal(photo.solution, null)
})

test('a form that cannot be drawn says why', () => {
  assert.deepEqual(draftErrors(START.draft), [])
  assert.equal(draftErrors({ ...START.draft, marks: ['circle', 'circle'] }).length, 1)
  assert.equal(draftErrors({ ...START.draft, desk: ['16:02:14', '16:02:10'] }).length, 1)
  assert.equal(draftErrors({ ...START.draft, desk: ['nine', '16:02:10'] }).length, 1)
})
