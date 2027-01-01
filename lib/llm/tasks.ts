import { z } from 'zod'
import { frameReadingSchema, naiveAnswerSchema } from '../contract.ts'
import type { ImageData, InspectRequest, NaiveRequest } from '../contract.ts'
import { askJson, buildRequest } from './client.ts'
import { framePrompt, naivePrompt } from './prompts.ts'

/** Structured output has no tuples. `frameReadingSchema` checks that there are exactly four numbers. */
const frameWire = frameReadingSchema.extend({ markingBox: z.array(z.number()).nullable() })

export const frameRequest = (image: ImageData) => buildRequest(framePrompt(image), frameWire, 'low')
export const naiveRequest = (req: NaiveRequest) => buildRequest(naivePrompt(req), naiveAnswerSchema, 'medium')

// Both limits leave room under the routes' `maxDuration` of 60 seconds: 25 + 1 + 25, and 50.
export const inspectFrame = ({ image }: InspectRequest) =>
  askJson(frameRequest(image), frameReadingSchema, { timeoutMs: 25_000, attempts: 2 })

export const askNaive = (req: NaiveRequest) =>
  askJson(naiveRequest(req), naiveAnswerSchema, { timeoutMs: 50_000, attempts: 1 })
