import type { Mark, Placement } from './core/types.ts'

/** Everything needed to draw one frame. What the model is meant to see, and nothing it should not. */
export interface FrameSpec {
  camera: 'A' | 'B'
  /** 'DESK' or 'DOCK'. */
  place: string
  /** The word over the gate. */
  gate?: string
  /** One time, or several overlaid ones for a simulated long exposure. */
  clock: string[]
  /** `null`: the plain back of the case. */
  mark: Mark | null
  /** Yellow hazard stripes on the floor: a trap for anyone looking for a striped sticker. */
  floorStripes: boolean
  flash: boolean
}

export type FrameId = string
/** How sharp the dock camera caught the flash. */
export type Exposure = 'sharp' | 'blur1' | 'blur2'
export const EXPOSURES: readonly Exposure[] = ['sharp', 'blur1', 'blur2']

export interface Venue {
  id: string
  name: string
  /** In order: desk first, desk second, dock first, dock second. */
  stills: [FrameId, FrameId, FrameId, FrameId]
  flash: { desk: FrameId; dock: Partial<Record<Exposure, FrameId>> }
  frames: Record<FrameId, FrameSpec>
  /** What is inside the case with this sticker. */
  contents: Record<Mark, string>
  need: Placement
  travel: { min: number; max: number }
  offsetRange: { min: number; max: number }
  witness: { words: string; claim: Placement }
}

const desk = (clock: string, mark: Mark): FrameSpec => ({
  camera: 'A', place: 'DESK', clock: [clock], mark, floorStripes: false, flash: false,
})
const dock = (clock: string, gate: string): FrameSpec => ({
  camera: 'B', place: 'DOCK', gate, clock: [clock], mark: null, floorStripes: true, flash: false,
})
const flash = (camera: 'A' | 'B', ...clock: string[]): FrameSpec => ({
  camera, place: camera === 'A' ? 'DESK' : 'DOCK', clock, mark: null, floorStripes: camera === 'B', flash: true,
})

/** The corridor and the clocks are the same at both venues. */
const RULES = { travel: { min: 4, max: 11 }, offsetRange: { min: 5, max: 7 } }

export const VENUES: readonly [Venue, Venue] = [
  {
    id: 'venue-1',
    name: 'First venue',
    stills: ['v1-a1', 'v1-a2', 'v1-b1', 'v1-b2'],
    flash: { desk: 'v1-fa', dock: { sharp: 'v1-fb-sharp', blur1: 'v1-fb-blur1', blur2: 'v1-fb-blur2' } },
    frames: {
      'v1-a1': desk('16:02:10', 'circle'),
      'v1-a2': desk('16:02:14', 'stripes'),
      'v1-b1': dock('16:02:23', 'NORTH'),
      'v1-b2': dock('16:02:26', 'SOUTH'),
      'v1-fa': flash('A', '16:03:00'),
      'v1-fb-sharp': flash('B', '16:03:07'),
      'v1-fb-blur1': flash('B', '16:03:06', '16:03:07'),
      'v1-fb-blur2': flash('B', '16:03:05', '16:03:06', '16:03:07'),
    },
    contents: { circle: 'projector', stripes: 'sound mixer' },
    need: { mark: 'circle', gate: 'NORTH' },
    ...RULES,
    witness: { words: 'I think the stripes went north.', claim: { mark: 'stripes', gate: 'NORTH' } },
  },
  {
    // The same seconds on purpose. Only the stickers and their order change, and the verdict flips.
    id: 'venue-2',
    name: 'Second venue',
    stills: ['v2-a1', 'v2-a2', 'v2-b1', 'v2-b2'],
    flash: { desk: 'v2-fa', dock: { sharp: 'v2-fb-sharp' } },
    frames: {
      'v2-a1': desk('16:05:10', 'diamond'),
      'v2-a2': desk('16:05:14', 'triangle'),
      'v2-b1': dock('16:05:23', 'NORTH'),
      'v2-b2': dock('16:05:26', 'SOUTH'),
      'v2-fa': flash('A', '16:06:00'),
      'v2-fb-sharp': flash('B', '16:06:07'),
    },
    contents: { diamond: 'sound mixer', triangle: 'projector' },
    need: { mark: 'triangle', gate: 'NORTH' },
    ...RULES,
    witness: { words: 'I think the triangle went north.', claim: { mark: 'triangle', gate: 'NORTH' } },
  },
]

/** One moment of one venue: before the flash (`exposure: null`) or after it, at a given sharpness. */
export interface State {
  id: string
  venue: Venue
  exposure: Exposure | null
}
const [first, second] = VENUES
export const STATES: readonly State[] = [
  { id: 'v1-before', venue: first, exposure: null },
  { id: 'v1-sharp', venue: first, exposure: 'sharp' },
  { id: 'v1-blur1', venue: first, exposure: 'blur1' },
  { id: 'v1-blur2', venue: first, exposure: 'blur2' },
  { id: 'v2-before', venue: second, exposure: null },
  { id: 'v2-sharp', venue: second, exposure: 'sharp' },
]
/** The states the one-prompt baseline is recorded on, ten runs each. */
export const NAIVE_STATES: readonly string[] = ['v1-before', 'v1-sharp', 'v1-blur1', 'v1-blur2', 'v2-sharp']
