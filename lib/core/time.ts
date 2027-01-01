import type { Seconds } from './types.ts'

/** 'HH:MM:SS' to seconds since midnight, or null. */
export function parseClock(text: string): Seconds | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/.exec(text.trim())
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

export const formatClock = (t: Seconds): string =>
  [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map((n) => String(n).padStart(2, '0')).join(':')
