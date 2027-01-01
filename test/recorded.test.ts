import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { digest, EXPECTED, stateVerdict } from '../lib/recorded.ts'
import { STATES } from '../lib/scenarios.ts'

const file = (id: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${id}.json`, import.meta.url), 'utf8'))
const recorded = digest([file('venue-1'), file('venue-2')])

test('the recorded readings lead to the right verdict in every state', () => {
  assert.deepEqual(EXPECTED, {
    'v1-before': 'HOLD',
    'v1-sharp': 'DO_NOT_RECALL',
    'v1-blur1': 'DO_NOT_RECALL',
    'v1-blur2': 'HOLD',
    'v2-before': 'HOLD',
    'v2-sharp': 'RECALL',
  })
  for (const state of STATES) assert.equal(stateVerdict(state, (id) => recorded.readings[id]), EXPECTED[state.id], state.id)
})

test('the page shows what was counted, not what was hoped for', () => {
  const { score, baseline } = recorded
  assert.equal(score.readings, 140)
  assert.equal(score.plain, 100)
  for (const runs of Object.values(baseline)) assert.equal(runs.verdicts.length, 10)
})
