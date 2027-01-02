import type { FrameReading } from '../lib/contract.ts'
import { DRAWN, PHOTO } from '../lib/live.ts'
import type { Exposure } from '../lib/scenarios.ts'

export const EXPOSURE_NAMES: Record<Exposure, string> = { sharp: 'Sharp', blur1: 'Blurred', blur2: 'Heavy blur' }

/** '16:03:06 or 07': the seconds a picture allows, without repeating what they share. */
export const times = (looks: readonly FrameReading[]) => {
  const all = [...new Set(looks.flatMap((r) => r.clock))].sort()
  if (all.length < 2) return all[0] ?? 'no time read'
  const same = all.every((t) => t.slice(0, 6) === all[0].slice(0, 6))
  return same ? `${all[0]} or ${all.slice(1).map((t) => t.slice(6)).join(' or ')}` : all.join(' or ')
}

/** What the picture shows, in words. Built from the reading, so it says what the model saw. */
export function describe(n: number, [r]: readonly FrameReading[]) {
  if (!r) return `Photo ${n}. Not read yet.`
  const where = n < 3 || n === 5 ? 'desk' : 'dock'
  if (r.flash) return `Photo ${n}, ${where} camera: a flash at ${r.clock.join(' or ')}.`
  const sticker =
    r.marking === 'none_visible' ? 'no sticker visible' : r.marking === 'unclear' ? 'a sticker that cannot be made out' : `a ${r.marking} sticker`
  return `Photo ${n}, ${where} camera: a case with ${sticker} at ${r.clock.join(' or ')}${r.gate ? `, ${r.gate} gate` : ''}.`
}

/** What the model pointed at, in the picture's own pixels. */
export function Cues({ looks, photo }: { looks: readonly FrameReading[]; photo: boolean }) {
  const box = looks[0]?.markingBox
  if (!box) return null
  const [x, y, w, h] = box
  const { width, height } = photo ? PHOTO : DRAWN
  return (
    <svg className="cues" viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} rx="10" />
    </svg>
  )
}
