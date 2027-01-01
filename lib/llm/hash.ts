import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { ImageData } from '../contract.ts'
import { NAIVE_STATES, STATES } from '../scenarios.ts'
import type { FrameId, State, Venue } from '../scenarios.ts'
import { naiveInput } from './prompts.ts'
import { frameRequest, naiveRequest } from './tasks.ts'

export type Pictures = Record<FrameId, ImageData>

const FRAMES = new URL('../../public/frames/', import.meta.url)
export const loadPictures = (venue: Venue): Pictures =>
  Object.fromEntries(
    Object.keys(venue.frames).map((id) => {
      const data = readFileSync(new URL(`${id}.png`, FRAMES)).toString('base64')
      return [id, { mediaType: 'image/png', data }]
    }),
  )

/** The states of a venue on which the baseline is recorded. */
export const naiveStates = (venue: Venue): State[] =>
  STATES.filter((s) => s.venue === venue && NAIVE_STATES.includes(s.id))

export const fingerprint = (requests: unknown) => createHash('sha256').update(JSON.stringify(requests)).digest('hex')

/**
 * Fingerprint of everything a recorded run depends on. It hashes the finished requests, so a change to a
 * picture, a prompt, a schema, the effort or the model makes old fixtures stale.
 */
export const inputHash = (venue: Venue, pictures: Pictures): string =>
  fingerprint([
    Object.keys(venue.frames).map((id) => [id, frameRequest(pictures[id])]),
    naiveStates(venue).map((state) => [state.id, naiveRequest(naiveInput(state, pictures))]),
  ])
