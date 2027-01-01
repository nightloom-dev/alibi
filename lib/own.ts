import { parseClock, formatClock } from './core/time.ts'
import type { Mark } from './core/types.ts'
import type { FrameSpec, Venue } from './scenarios.ts'

/** What a visitor fills in to build a case. The pictures are drawn from it. */
export interface Draft {
  /** The sticker of the case that left the desk first, and of the second one. */
  marks: [Mark, Mark]
  /** Which of the two the van needs. */
  needed: 0 | 1
  /** Which of the two the volunteer remembers on that van. */
  claimed: 0 | 1
  desk: [string, string]
  dock: [string, string]
  /** How far camera B really runs ahead. Only the flash pictures show it. */
  ahead: number
  travel: { min: number; max: number }
  offsetRange: { min: number; max: number }
}

const GATES = ['NORTH', 'SOUTH'] as const

/** A copy of a venue to start from. */
export const draftOf = ({ frames, stills, need, witness, travel, offsetRange, flash }: Venue): Draft => {
  const [a1, a2, b1, b2] = stills.map((id) => frames[id])
  const marks: [Mark, Mark] = [a1.mark!, a2.mark!]
  return {
    marks,
    needed: marks[0] === need.mark ? 0 : 1,
    claimed: marks[0] === witness.claim.mark ? 0 : 1,
    desk: [a1.clock[0], a2.clock[0]],
    dock: [b1.clock[0], b2.clock[0]],
    ahead: parseClock(frames[flash.dock.sharp!].clock[0])! - parseClock(frames[flash.desk].clock[0])!,
    travel,
    offsetRange,
  }
}

/** What is wrong with the form, in the order of its fields. Empty: the case can be built. */
export function draftErrors({ marks, desk, dock, travel, offsetRange, ahead }: Draft): string[] {
  const [a1, a2, b1, b2] = [...desk, ...dock].map(parseClock)
  const late = (t: number | null) => t !== null && t > 23 * 3600
  const whole = [travel.min, travel.max, offsetRange.min, offsetRange.max, ahead].every((n) => Number.isInteger(n) && n >= 0 && n <= 600)
  if (!whole) return ['Write every number of seconds as a whole number from 0 to 600.']
  return [
    ...(marks[0] === marks[1] ? ['The two cases need different stickers.'] : []),
    ...([a1, a2, b1, b2].includes(null) ? ['Write every time as HH:MM:SS.'] : []),
    ...(a1 !== null && a2 !== null && a1 >= a2 ? ['The second case has to leave the desk after the first.'] : []),
    ...(b1 !== null && b2 !== null && b1 >= b2 ? ['The south photo has to come after the north photo.'] : []),
    ...([a1, a2, b1, b2].some(late) ? ['Keep the times before 23:00:00.'] : []),
    ...(travel.min > travel.max ? ['The shortest walk cannot be longer than the longest.'] : []),
    ...(offsetRange.min > offsetRange.max ? ['The smallest clock gap cannot be larger than the largest.'] : []),
    ...(offsetRange.max - offsetRange.min > 9 ? ['Keep the known clock gap within 9 s.'] : []),
    ...(ahead < offsetRange.min || ahead > offsetRange.max ? ['The true clock gap lies outside the known range.'] : []),
  ]
}

export function buildVenue(d: Draft): Venue {
  const still = (camera: 'A' | 'B', clock: string[], mark: Mark | null, gate?: string): FrameSpec => ({
    camera,
    place: camera === 'A' ? 'DESK' : 'DOCK',
    gate,
    clock,
    mark,
    floorStripes: camera === 'B',
    flash: false,
  })
  const at = parseClock(d.desk[1])! + 46
  const flash = (camera: 'A' | 'B', ...seconds: number[]): FrameSpec => ({
    ...still(camera, seconds.map(formatClock), null),
    flash: true,
  })
  const late = at + d.ahead
  const need = { mark: d.marks[d.needed], gate: GATES[0] }
  const claim = { mark: d.marks[d.claimed], gate: GATES[0] }
  return {
    id: 'own',
    name: 'Your own case',
    stills: ['own-a1', 'own-a2', 'own-b1', 'own-b2'],
    flash: { desk: 'own-fa', dock: { sharp: 'own-fb-sharp', blur1: 'own-fb-blur1', blur2: 'own-fb-blur2' } },
    frames: {
      'own-a1': still('A', [d.desk[0]], d.marks[0]),
      'own-a2': still('A', [d.desk[1]], d.marks[1]),
      'own-b1': still('B', [d.dock[0]], null, GATES[0]),
      'own-b2': still('B', [d.dock[1]], null, GATES[1]),
      'own-fa': flash('A', at),
      'own-fb-sharp': flash('B', late),
      'own-fb-blur1': flash('B', late - 1, late),
      'own-fb-blur2': flash('B', late - 2, late - 1, late),
    },
    contents: {},
    need,
    travel: d.travel,
    offsetRange: d.offsetRange,
    witness: { words: `I think the ${claim.mark} went north.`, claim },
  }
}
