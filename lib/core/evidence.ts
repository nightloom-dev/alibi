import type { FrameReading } from '../contract.ts'
import { parseClock } from './time.ts'
import type { Evidence, Mark, Placement } from './types.ts'

/** What is known before anyone looks at a picture. */
export interface Setup {
  need: Placement
  travel: Evidence['travel']
  offsetRange: { min: number; max: number }
}

/** Answers of the model (or a person) for one venue. Flash frames are read several times on purpose. */
export interface Readings {
  /** Desk first, desk second, dock first, dock second. */
  stills: readonly [FrameReading, FrameReading, FrameReading, FrameReading]
  flash?: { desk: readonly FrameReading[]; dock: readonly FrameReading[] }
}

export type Still = 0 | 1 | 2 | 3
export type Problem =
  | { kind: 'clock' | 'gate' | 'case'; still: Still }
  | { kind: 'order' | 'same_gate' }
  /** Every offset the flash allows lies outside the known range of the clocks. */
  | { kind: 'clock_range'; seen: number[] }
export type Warning =
  /** A sticker reported on a dock still. It never becomes a fact on its own. */
  | { kind: 'dock_sticker'; still: 2 | 3; mark: string }
  | { kind: 'no_flash' | 'same_sticker' }

export type Assembled =
  | { ok: true; evidence: Evidence; calibrated: boolean; warnings: Warning[] }
  | { ok: false; problems: Problem[] }

const span = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i)
const sticker = ({ marking }: FrameReading): Mark | null =>
  marking === 'none_visible' || marking === 'unclear' ? null : marking

/** Every second any of the looks allows. More looks only widen it, so one overconfident answer cannot narrow it. */
const times = (looks: readonly FrameReading[]) =>
  [...new Set(looks.flatMap((r) => r.clock.map(parseClock)).filter((t) => t !== null))].sort((a, b) => a - b)
const mostlyFlash = (looks: readonly FrameReading[]) => looks.filter((r) => r.flash).length * 2 > looks.length

/** Turns readings into what the solver may use. Nothing is guessed: a gap is a problem to fix by hand. */
export function assemble({ stills, flash }: Readings, { need, travel, offsetRange }: Setup, check?: Placement): Assembled {
  const problems: Problem[] = stills.flatMap((r, i): Problem[] => {
    const still = i as Still
    return [
      ...(times([r]).length === 1 ? [] : [{ kind: 'clock', still } as const]),
      ...(still < 2 || r.gate?.trim() ? [] : [{ kind: 'gate', still } as const]),
      ...(r.caseVisible ? [] : [{ kind: 'case', still } as const]),
    ]
  })
  if (problems.length > 0) return { ok: false, problems }

  const [a1, a2, b1, b2] = stills.map((r) => times([r])[0])
  const gates = [stills[2], stills[3]].map((r) => r.gate!.trim().toUpperCase())
  if (a1 > a2 || b1 > b2) problems.push({ kind: 'order' })
  if (gates[0] === gates[1]) problems.push({ kind: 'same_gate' })

  const warnings: Warning[] = ([2, 3] as const).flatMap((still) => {
    const mark = sticker(stills[still])
    return mark === null ? [] : [{ kind: 'dock_sticker', still, mark } as const]
  })
  let marks = [sticker(stills[0]), sticker(stills[1])]
  if (marks[0] !== null && marks[0] === marks[1]) {
    // Two equal stickers cannot tell the cases apart.
    marks = [null, null]
    warnings.push({ kind: 'same_sticker' })
  }

  let offsets = span(offsetRange.min, offsetRange.max)
  let calibrated = false
  if (flash) {
    const [desk, dock] = [times(flash.desk), times(flash.dock)]
    if (mostlyFlash(flash.desk) && mostlyFlash(flash.dock) && desk.length > 0 && dock.length > 0) {
      const seen = [...new Set(dock.flatMap((b) => desk.map((a) => b - a)))].sort((x, y) => x - y)
      offsets = offsets.filter((d) => seen.includes(d))
      calibrated = true
      if (offsets.length === 0) problems.push({ kind: 'clock_range', seen })
    } else warnings.push({ kind: 'no_flash' })
  }
  if (problems.length > 0) return { ok: false, problems }
  return {
    ok: true,
    calibrated,
    warnings,
    evidence: {
      desk: [{ t: a1, mark: marks[0] }, { t: a2, mark: marks[1] }],
      dock: [{ t: b1, gate: gates[0] }, { t: b2, gate: gates[1] }],
      offsets,
      travel,
      need,
      ...(check && { check }),
    },
  }
}

export interface Switches {
  /** Stickers on the desk stills are not read. */
  noStickers?: boolean
  /** The limits of the corridor are dropped. */
  noClocks?: boolean
  /** The volunteer's words are taken for a fact. */
  trustWitness?: boolean
}

/** The same solver on damaged input. There are no canned answers behind the switches. */
export const ablate = (e: Evidence, { noStickers, noClocks, trustWitness }: Switches, claim: Placement): Evidence => ({
  ...e,
  ...(noStickers && { desk: e.desk.map((d) => ({ ...d, mark: null })) }),
  // 600 is the longest walk the page accepts; a negative one would mean arriving before leaving.
  ...(noClocks && { travel: { min: 0, max: 600 } }),
  ...(trustWitness && { check: claim }),
})
