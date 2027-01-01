import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Mark } from '../lib/core/types.ts'

/** The black sign on a sticker, on a 24 by 24 grid. */
const SIGNS: Record<string, ReactNode> = {
  circle: <circle cx="12" cy="12" r="7.6" />,
  stripes: <path d="M4.5 4.5h2.7v15H4.5zM8.6 4.5h2.7v15H8.6zM12.7 4.5h2.7v15h-2.7zM16.8 4.5h2.7v15h-2.7z" />,
  triangle: <path d="M12 3.8 20.6 19H3.4z" />,
  diamond: <path d="M12 2.8 21.2 12 12 21.2 2.8 12z" />,
  square: <path d="M5 5h14v14H5z" />,
  cross: <path d="M9.3 4h5.4v5.3H20v5.4h-5.3V20H9.3v-5.3H4V9.3h5.3z" />,
  star: <path d="m12 2.8 2.8 6 6.6.8-4.9 4.5 1.3 6.5L12 17.4l-5.8 3.2 1.3-6.5-4.9-4.5 6.6-.8z" />,
}
const UNKNOWN = <path d="M9.2 9.3a2.9 2.9 0 1 1 4.3 2.5c-1 .6-1.5 1.2-1.5 2.4M12 17.6v.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />

/** The sign alone, for drawings that already have a sticker under it. */
export const Sign = ({ mark }: { mark: Mark | null }) => <>{(mark && SIGNS[mark]) ?? UNKNOWN}</>

/** A sticker as it is glued to the case. It always stands next to its name or carries a label. */
export const Sticker = ({ mark, label }: { mark: Mark | null; label?: boolean }) => (
  <svg
    className="sticker"
    viewBox="0 0 24 24"
    {...(label ? { role: 'img', 'aria-label': mark ?? 'sticker not read' } : { 'aria-hidden': true })}
  >
    <Sign mark={mark} />
  </svg>
)

/** The yellow number of a photo. The same number stands on the strip, on the time scale and in the corridor. */
export const Photo = ({ n }: { n: number }) => (
  <span className="photo-n">
    <span className="sr">photo </span>
    {n}
  </span>
)

/** Replaces `[2]` with the yellow number 2. */
export const Words = ({ children }: { children: string }) => (
  <>
    {children.split(/(?:P|p)hoto \[(\d)\]/).map((part, i) =>
      i % 2 === 0 ? part : <span key={i} className="photo-ref">Photo <span className="photo-n">{part}</span></span>,
    )}
  </>
)

const ICONS = {
  play: <path d="M5 3.2v9.6L12.8 8z" fill="currentColor" stroke="none" />,
  pause: <path d="M5.2 3.5v9M10.8 3.5v9" />,
  arrow: <path d="M3 8h10M9 4l4 4-4 4" />,
  back: <path d="M13 8H3M7 4 3 8l4 4" />,
  flash: <path d="M9 1.8 3.6 9H8l-1 5.2L12.4 7H8z" />,
  sun: <path d="M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM8 1.2v1.3M8 13.5v1.3M1.2 8h1.3M13.5 8h1.3M3.2 3.2l.9.9M11.9 11.9l.9.9M3.2 12.8l.9-.9M11.9 4.1l.9-.9" />,
  moon: <path d="M13.4 9.6A5.8 5.8 0 0 1 6.4 2.6a5.8 5.8 0 1 0 7 7z" />,
  eye: <path d="M1.5 8s2.3-4.3 6.5-4.3S14.5 8 14.5 8 12.2 12.3 8 12.3 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z" />,
  live: <path d="M8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM4.3 4.3a5.2 5.2 0 0 0 0 7.4M11.7 4.3a5.2 5.2 0 0 1 0 7.4" />,
  close: <path d="m3.5 3.5 9 9M12.5 3.5l-9 9" />,
  undo: <path d="M3 6.5h6.2a3.6 3.6 0 1 1 0 7.2H6M5.8 3.5 2.8 6.5l3 3" />,
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: keyof typeof ICONS
  /** 'icon' hides the words on screen but keeps them for screen readers. */
  kind?: 'main' | 'icon' | 'plain'
  after?: boolean
  children: ReactNode
}
export const Button = ({ icon, kind, after, children, ...rest }: ButtonProps) => {
  const picture = icon && (
    <svg viewBox="0 0 16 16" aria-hidden>
      {ICONS[icon]}
    </svg>
  )
  return (
    <button type="button" className="btn" data-kind={kind} {...rest}>
      {!after && picture}
      <span className={kind === 'icon' ? 'sr' : undefined}>{children}</span>
      {after && picture}
    </button>
  )
}

/** One choice out of a few. Real radio buttons, so the arrow keys work. */
export function Pick<T extends string | number>({
  name, legend, options, value, onPick, hideLegend,
}: {
  name: string
  legend: string
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]
  value: T | null
  onPick: (value: T) => void
  hideLegend?: boolean
}) {
  return (
    <fieldset className="pick">
      <legend className={hideLegend ? 'sr' : undefined}>{legend}</legend>
      <div>
        {options.map((o) => (
          <label key={o.value} title={o.title}>
            <input type="radio" name={name} checked={o.value === value} disabled={o.disabled} onChange={() => onPick(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const Toggle = ({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) => (
  <label className="toggle">
    <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    <span>{children}</span>
  </label>
)
