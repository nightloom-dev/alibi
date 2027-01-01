import type { Dispatch } from 'react'
import { EXPOSURES } from '../lib/scenarios.ts'
import type { Exposure, FrameId } from '../lib/scenarios.ts'
import type { Action, State, View } from '../lib/state.ts'
import type { FrameReading } from '../lib/contract.ts'
import { DRAWN, PHOTO } from '../lib/live.ts'
import { Button, Pick, Photo, Sticker, Toggle } from './ui.tsx'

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

function Caption({ n, looks }: { n: number; looks: readonly FrameReading[] }) {
  const [r] = looks
  if (!r) return <p className="shot-says">Not read yet</p>
  const sticker = r.marking === 'none_visible' ? null : r.marking === 'unclear' ? 'sticker unclear' : r.marking
  return (
    <p className="shot-says">
      {r.flash ? (
        <span>flash</span>
      ) : sticker ? (
        <span>
          <Sticker mark={r.marking} /> {sticker}
        </span>
      ) : (
        <span className="shot-none">
          <span>no sticker</span>
        </span>
      )}
      {n > 2 && !r.flash && r.gate && <b>{r.gate}</b>}
      <time>{times(looks)}</time>
    </p>
  )
}

interface StripProps {
  state: State
  view: View
  dispatch: Dispatch<Action>
  picture: (id: FrameId) => string
  cues: boolean
  onCues: (on: boolean) => void
  /** The photo the films are showing right now. */
  now: number | null
  onOpen: (id: FrameId) => void
  onRun: () => void
}

export function Strip({ state, view, dispatch, picture, cues, onCues, now, onOpen, onRun }: StripProps) {
  const { ids, looks, venue, exposure } = view
  const waiting = state.run.at === 'running' ? state.run.waiting : []
  const expose = (to: Exposure | null) => dispatch({ do: 'go', scene: state.scene, exposure: to })
  const sharpness = EXPOSURES.filter((e) => venue.flash.dock[e])
  return (
    <section className="strip" aria-labelledby="strip-title">
      <h2 id="strip-title" className="sr">
        The photos
      </h2>
      <ol className="shots">
        {ids.map((id, i) => {
          const n = i + 1
          return (
            <li key={i < 4 ? id : `flash-${i}`} className="shot" data-now={now === n || undefined} data-flash={i > 3 || undefined}>
              <p className="shot-edge">
                <Photo n={n} />
                {i < 2 || i === 4 ? 'Camera A, desk' : 'Camera B, dock'}
                {state.hand[id] ? <em>set by hand</em> : state.live[id] ? <em>read live</em> : null}
              </p>
              <button type="button" className="shot-open" onClick={() => onOpen(id)} aria-label={`Open photo ${n}`}>
                {/* The pictures are local and already the right size; a data URL cannot go through next/image. */}
                <img src={picture(id)} {...DRAWN} alt={describe(n, looks[id])} />
                {cues && <Cues looks={looks[id]} photo={Boolean(state.photos[id])} />}
                {waiting.includes(id) && <span className="shot-wait">Reading this photo alone</span>}
              </button>
              <Caption n={n} looks={looks[id]} />
            </li>
          )
        })}
        {!exposure && (
          <li className="shot-gap">
            <div>
              <Button kind="main" icon="flash" onClick={() => expose('sharp')}>
                Add the flash check
              </Button>
              <p>One flash, seen by both cameras, sets their clocks against each other.</p>
            </div>
          </li>
        )}
      </ol>
      <div className="strip-foot">
        {state.run.at === 'failed' ? (
          <p className="error" role="alert">
            {state.run.why}
            <Button onClick={onRun}>Try again</Button>
          </p>
        ) : (
          <p role="status">
            {state.run.at === 'running'
              ? `Reading each photo in a request of its own. ${waiting.length} of ${ids.length} left.`
              : 'Each photo is read alone: camera B never sees camera A.'}
          </p>
        )}
        <Toggle on={cues} onChange={onCues}>
          Show what it pointed at
        </Toggle>
        {exposure && (
          <div className="strip-flash">
            {sharpness.length > 1 && (
              <Pick
                name="exposure"
                legend="Flash in photo 6"
                options={sharpness.map((value) => ({ value, label: EXPOSURE_NAMES[value] }))}
                value={exposure}
                onPick={expose}
              />
            )}
            <Button icon="undo" onClick={() => expose(null)}>
              Take the flash away
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
