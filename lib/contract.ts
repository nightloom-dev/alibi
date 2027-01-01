import { z } from 'zod'

/** Stickers the model can name. `other` is a sticker outside this list. */
export const MARKS = ['circle', 'stripes', 'triangle', 'diamond', 'square', 'cross', 'star'] as const
export const MARKINGS = ['none_visible', 'unclear', ...MARKS, 'other'] as const
export const VERDICTS = ['DO_NOT_RECALL', 'RECALL', 'HOLD'] as const

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/, 'use HH:MM:SS')

/** What one look at one picture returned. Nothing here is a conclusion. */
export const frameReadingSchema = z.strictObject({
  /** The letter printed on the frame. */
  camera: z.string().max(20).nullable(),
  /** Every time the pixels allow. More than one when digits overlap. */
  clock: z.array(time).max(5),
  /** The word over the gate. */
  gate: z.string().max(40).nullable(),
  flash: z.boolean(),
  caseVisible: z.boolean(),
  marking: z.enum(MARKINGS),
  /** x, y, width, height of the sticker in pixels of the picture. */
  markingBox: z.tuple([z.number(), z.number(), z.number(), z.number()]).nullable(),
  /** What the model looked at. */
  cue: z.string().max(400),
})
export type FrameReading = z.output<typeof frameReadingSchema>
export type Marking = FrameReading['marking']

const MEDIA = ['image/png', 'image/jpeg', 'image/webp'] as const
export const imageSchema = z.strictObject({ mediaType: z.enum(MEDIA), data: z.base64().min(1) })
export type ImageData = z.output<typeof imageSchema>

/** One picture and nothing else: no file name, no frame number, no scenario. The isolation rests on this. */
export const inspectRequestSchema = z.strictObject({ image: imageSchema })
export type InspectRequest = z.output<typeof inspectRequestSchema>

const seconds = z.number().int().min(0).max(600)
const placementSchema = z.strictObject({ mark: z.string().min(1).max(40), gate: z.string().min(1).max(40) })
const rangeSchema = z
  .strictObject({ min: seconds, max: seconds })
  .refine(({ min, max }) => min <= max, 'min must not be larger than max')

/** The baseline: one model gets every picture, every rule and the volunteer in a single prompt. */
export const naiveRequestSchema = z.strictObject({
  /** Two desk stills, two dock stills and, after the flash, the pair of flash frames. */
  frames: z.array(imageSchema).min(4).max(6).refine((f) => f.length !== 5, 'send four frames or six'),
  travel: rangeSchema,
  offsetRange: rangeSchema,
  need: placementSchema.extend({ what: z.string().min(1).max(60) }),
  witness: z.string().max(300),
})
export type NaiveRequest = z.output<typeof naiveRequestSchema>

export const naiveAnswerSchema = z.strictObject({
  verdict: z.enum(VERDICTS),
  /** The sticker on the case that left through the needed gate, or `unclear`. */
  onGate: z.enum(MARKINGS),
  /** The sticker the model says it sees on each case still, in the order sent. */
  seen: z.array(z.enum(MARKINGS)).length(4),
  /** Seconds in the corridor for the first and the second case that left the desk, if the model commits. */
  travelSeconds: z.array(z.number()).max(2),
  explanation: z.string().max(1200),
})
export type NaiveAnswer = z.output<typeof naiveAnswerSchema>

export const RUNS = 10
export const fixtureSchema = z.strictObject({
  model: z.string(),
  recordedAt: z.iso.datetime(),
  /** Covers the bytes of every picture, the prompts, the schemas and the model. */
  inputHash: z.string(),
  readings: z.record(z.string(), z.array(frameReadingSchema).min(1)),
  naive: z.record(z.string(), z.array(naiveAnswerSchema)),
})
export type Fixture = z.output<typeof fixtureSchema>

export interface ApiError {
  error: 'bad-request' | 'rate-limited' | 'llm-failed' | 'not-configured'
  detail?: string
}
