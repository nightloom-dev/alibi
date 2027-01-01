import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { MARKS } from '../lib/contract.ts'
import { frameSvg } from '../lib/frames.ts'
import { VENUES } from '../lib/scenarios.ts'
import type { FrameSpec } from '../lib/scenarios.ts'

const all = VENUES.flatMap((v) => Object.entries(v.frames))
const [venue] = VENUES
const plain = venue.frames['v1-b1']

test('every frame has its PNG, 1120 by 680, small enough for the route', () => {
  assert.equal(all.length, 14)
  for (const [id] of all) {
    const png = readFileSync(new URL(`../public/frames/${id}.png`, import.meta.url))
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1120, 680], id)
    // Six of them in base64 have to fit into 4 MB.
    assert.ok(png.length < 450_000, id)
  }
})

test('the drawing depends on nothing but its description', () => {
  for (const [id, spec] of all) {
    const svg = frameSvg(spec)
    assert.equal(svg, frameSvg(structuredClone(spec)), id)
    assert.doesNotMatch(svg, /NaN|undefined|null|<image|href|url\((?!#)/, id)
    for (const time of spec.clock) assert.ok(svg.includes(`>${time}<`), id)
  }
})

test('each sticker looks different, and an unknown one is not silently another', () => {
  const drawings = [...MARKS, 'hexagon', null].map((mark) => frameSvg({ ...plain, mark }))
  assert.equal(new Set(drawings).size, MARKS.length + 2)
  assert.notEqual(frameSvg({ ...plain, floorStripes: !plain.floorStripes }), frameSvg(plain))
})

test('names typed by a visitor cannot break out of the drawing', () => {
  const nasty = '</text><script>"&'
  const svg = frameSvg({ ...plain, gate: nasty, place: nasty, clock: [nasty] } as FrameSpec)
  assert.doesNotMatch(svg, /<script/)
})
