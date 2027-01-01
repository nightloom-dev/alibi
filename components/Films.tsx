import { useEffect, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { formatClock } from '../lib/core/time.ts'
import type { Evidence, Hypothesis, Mark, Route, Solution, Trip } from '../lib/core/types.ts'
import { either, fate, gateName, storyName } from '../lib/explain.ts'
import type { Action, View } from '../lib/state.ts'
import { Button, Photo, Pick, Sign, Sticker } from './ui.tsx'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const ease = (k: number) => k * k * (3 - 2 * k)
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/* The corridor is a rendered model. These numbers belong to its camera: 100 units of the drawing per metre,
   x along the corridor, z across it, h up. */
type Spot = { x: number; z: number; h: number }
const point = ({ x, z, h }: Spot): [number, number] => [x * 100, (3.25 - z * 0.766 - h * 0.643) * 100]
const EXIT_X = 3.1
const GATE_X = 16.2
const VAN_X = 19.15
const LANE = 1.45
const WAITING: [Spot, Spot] = [
  { x: 1.75, z: 0, h: 0 },
  { x: 1.75, z: -1.4, h: 0 },
]
const LOADED_X = VAN_X - 0.8
const LOADED_H = 0.45
/** Seconds to roll from the desk to the exit before the walk, and from the gate into the van after it. */
const LEAD = 0.9

/** A point of the walk, from the exit (0) to the gate (1). The first gate in time is the far lane. */
const walk = (f: number, to: 0 | 1): Spot => ({
  x: mix(EXIT_X, GATE_X, f),
  z: (to === 0 ? LANE : -LANE) * ease(clamp(f / 0.45, 0, 1)),
  h: 0,
})

/** Where a case is. A walk cannot be shorter than the corridor allows, so a story that asks for it gets stuck. */
function place({ from, to, duration, arrival }: Trip, { desk, travel }: Evidence, t: number): Spot {
  const left = desk[from].t
  if (t < left) {
    const k = ease(clamp(1 - (left - t) / LEAD, 0, 1))
    return { x: mix(WAITING[from].x, EXIT_X, k), z: WAITING[from].z * (1 - k), h: 0 }
  }
  const pace = clamp(duration, travel.min, travel.max)
  const f = clamp(Math.min(t - left, duration) / pace, 0, 1)
  if (f < 1 || t < arrival) return walk(f, to)
  const gate = walk(1, to)
  const k = ease(clamp((t - arrival) / LEAD, 0, 1))
  return { x: mix(gate.x, LOADED_X, k), z: gate.z, h: LOADED_H * clamp(k * 2.5, 0, 1) }
}

const Sprite = ({ name, at, size: [w, h], anchor: [ax, ay] }: { name: string; at: Spot; size: [number, number]; anchor: [number, number] }) => {
  const [x, y] = point(at)
  return <image href={`/model/${name}.webp`} x={x - ax} y={y - ay} width={w} height={h} />
}
const VAN: { size: [number, number]; anchor: [number, number] } = { size: [600, 400], anchor: [300, 240] }

function Tag({ mark, at }: { mark: Mark | null; at: Spot }) {
  const [x, y] = point(at)
  return (
    <g className="tag" transform={`translate(${x} ${y - 112})`}>
      <path d="M-44-92h88a10 10 0 0 1 10 10v68a10 10 0 0 1-10 10H13L0 12-13-4h-31a10 10 0 0 1-10-10v-68a10 10 0 0 1 10-10z" />
      <g transform="translate(-36 -84) scale(3)">
        <Sign mark={mark} />
      </g>
    </g>
  )
}

/** One mark on the floor for every second of the walk, in the shape of the sticker. */
function Steps({ trip, evidence: { desk, travel }, time }: { trip: Trip; evidence: Evidence; time: number }) {
  const pace = clamp(trip.duration, travel.min, travel.max)
  const seconds = Array.from({ length: clamp(Math.floor(pace), 0, trip.duration) }, (_, i) => i + 1)
  return (
    <g className="steps">
      {seconds
        .filter((second) => time >= desk[trip.from].t + second)
        .map((second) => {
          const [x, y] = point(walk(second / pace, trip.to))
          return (
            <g key={second} transform={`translate(${x - 26} ${y - 20}) scale(2.2 1.7)`}>
              <Sign mark={trip.mark} />
            </g>
          )
        })}
    </g>
  )
}

/** The part of the corridor a case had no time for. */
function Missing({ trip, travel }: { trip: Trip; travel: Evidence['travel'] }) {
  if (trip.duration >= travel.min) return null
  const path = Array.from({ length: 25 }, (_, i) => point(walk(mix(Math.max(0, trip.duration) / travel.min, 1, i / 24), trip.to)))
  return <polyline className="missing" points={path.slice(3).map((p) => p.join()).join(' ')} />
}

const TENTS: Spot[] = [
  { x: 3.85, z: -1.55, h: 0 },
  { x: 4.95, z: -1.55, h: 0 },
  { x: 15.1, z: 2.55, h: 0 },
  { x: 15.1, z: -0.25, h: 0 },
]
function Tent({ n }: { n: number }) {
  const at = TENTS[n - 1]
  const [x, y] = point(at)
  return (
    <g className="tent">
      <Sprite name="tent" at={at} size={[160, 160]} anchor={[80, 110]} />
      <text x={x} y={y + 12}>
        {n}
      </text>
    </g>
  )
}

function Corridor({ story, evidence, time }: { story: Hypothesis; evidence: Evidence; time: number }) {
  const spots = story.trips.map((trip) => place(trip, evidence, time))
  const loaded = spots.map((s) => s.h > 0)
  /** Far things first. */
  const order = [0, 1].sort((a, b) => spots[b].z - spots[a].z)
  const box = (i: number) => <Sprite key={i} name="case" at={spots[i]} size={[240, 240]} anchor={[120, 150]} />
  return (
    <svg className="corridor" viewBox="0 0 2200 600" aria-hidden>
      <image href="/model/board.webp" width="2200" height="600" />
      {[1, 2, 3, 4].map((n) => (
        <Tent key={n} n={n} />
      ))}
      {story.trips.map((trip) => (
        <Steps key={trip.from} trip={trip} evidence={evidence} time={time} />
      ))}
      {([0, 1] as const).map((gate) => {
        const at = { x: VAN_X, z: gate === 0 ? LANE : -LANE, h: 0 }
        const [x, y] = point(at)
        const inside = story.trips.findIndex((trip, i) => trip.to === gate && loaded[i])
        return (
          <g key={gate}>
            <Sprite name="van" at={at} {...VAN} />
            {inside >= 0 && box(inside)}
            <Sprite name="van-side" at={at} {...VAN} />
            <text className="van-name" x={x + 46} y={y + 23}>
              {evidence.dock[gate].gate}
            </text>
          </g>
        )
      })}
      {order.filter((i) => !loaded[i]).map(box)}
      <image href="/model/over.webp" width="2200" height="600" />
      {time === Infinity && story.trips.map((trip) => <Missing key={trip.from} trip={trip} travel={evidence.travel} />)}
      {order.map((i) => (
        <Tag key={i} mark={story.trips[i].mark} at={spots[i]} />
      ))}
    </svg>
  )
}

/** The same two walks against the clock. The pale band is where an arrival is allowed. */
function Scale({ story, evidence, from, to, time }: { story: Hypothesis; evidence: Evidence; from: number; to: number; time: number }) {
  const { desk, travel } = evidence
  const at = (t: number) => `${(clamp((t - from) / (to - from), 0, 1) * 100).toFixed(2)}%`
  const span = (a: number, b: number) => ({ left: at(a), right: `calc(100% - ${at(b)})` })
  return (
    <ol className="scale">
      {story.trips.map((trip, i) => {
        const left = desk[trip.from].t
        const bad = story.violations.find((v) => v.trip === i)
        return (
          <li key={i} data-bad={bad ? '' : undefined}>
            <Sticker mark={trip.mark} label />
            <div className="scale-track">
              <span className="scale-window" style={span(left + travel.min, left + travel.max)} />
              <span className="scale-bar" style={span(left, clamp(trip.arrival, left, Math.max(left, time)))} />
              <span className="scale-photo" style={{ left: at(left) }}>
                <Photo n={trip.from + 1} />
              </span>
              <span className="scale-photo" style={{ left: at(trip.arrival) }}>
                <Photo n={trip.to + 3} />
              </span>
            </div>
            <p>
              <strong>{trip.duration} s</strong>{' '}
              {bad?.rule === 'too_fast'
                ? `of at least ${travel.min}`
                : bad?.rule === 'too_slow'
                  ? `of at most ${travel.max}`
                  : bad
                    ? 'against the driver'
                    : 'fits'}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function Film({ route, view, time }: { route: Route; view: View & { evidence: Evidence; solution: Solution; offset: number }; time: number | null }) {
  const { evidence, solution, offset, venue } = view
  const story = solution.hypotheses.find((h) => h.offset === offset && h.route === route)!
  const { works } = fate(solution, route)
  const rest = time === null
  const ruledOut = story.violations.length > 0
  const status = works.length === 0 ? 'Ruled out' : works.length === evidence.offsets.length ? 'Possible' : `Possible only at ${either(works)} s`
  return (
    <article className="film" data-out={(rest && ruledOut) || undefined}>
      <header>
        <h3>{storyName(evidence, route)}</h3>
        <p>
          {story.trips.map((trip, i) => (
            <span key={i}>
              <Sticker mark={trip.mark} /> {trip.mark ?? 'unread'} to {gateName(trip.gate)}
            </span>
          ))}
        </p>
        <p className="fate" data-fate={works.length === 0 ? 'out' : works.length < evidence.offsets.length ? 'some' : 'in'}>
          {rest ? status : 'Playing'}
        </p>
      </header>
      <div className="film-stage">
        <Corridor story={story} evidence={evidence} time={time ?? Infinity} />
        {rest && ruledOut && (
          <svg className="crayon" viewBox="0 0 2200 600" aria-hidden>
            <filter id={`wax-${route}`} x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="2" seed="4" />
              <feDisplacementMap in="SourceGraphic" scale="15" />
            </filter>
            <g filter={`url(#wax-${route})`}>
              <path d="M560 96c220 84 470 196 690 262 120 40 230 96 372 156" pathLength="1" />
              <path d="M1640 78c-190 108-420 182-640 288-130 62-270 92-420 166" pathLength="1" />
            </g>
          </svg>
        )}
      </div>
      <Scale story={story} evidence={evidence} from={filmStart(evidence)} to={filmEnd(evidence, venue.offsetRange.min)} time={time ?? Infinity} />
    </article>
  )
}

const filmStart = ({ desk }: Evidence) => desk[0].t - 1.3
/** The same end for every clock offset, so the films do not change their scale. */
const filmEnd = ({ dock }: Evidence, smallest: number) => dock[1].t - smallest + 1.3
/** How long a film plays. */
const PLAY_SECONDS = 7.5

export function Films({ view, dispatch, onNow }: { view: View; dispatch: Dispatch<Action>; onNow: (photo: number | null) => void }) {
  const { evidence, solution, offset, venue } = view
  const from = evidence ? filmStart(evidence) : 0
  const to = evidence ? filmEnd(evidence, venue.offsetRange.min) : 1
  /** On the desk clock. `null`: at rest, with the end of the story on screen. */
  const [time, setTime] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const clock = useRef(from)
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const step = (now: number) => {
      clock.current += ((now - last) / 1000) * ((to - from) / PLAY_SECONDS)
      last = now
      if (clock.current >= to) {
        setTime(null)
        setPlaying(false)
        return
      }
      setTime(clock.current)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, from, to])

  const taken = evidence && offset !== null ? [...evidence.desk.map((d) => d.t), ...evidence.dock.map((d) => d.t - offset)] : []
  const now = time === null ? null : 1 + taken.findLastIndex((t) => time >= t && time < t + 1.1)
  useEffect(() => onNow(now || null), [now, onNow])

  if (!evidence || !solution || offset === null)
    return (
      <section className="films films-none">
        <p>The films need four photos that can be read and do not contradict each other.</p>
      </section>
    )
  const seek = (t: number) => {
    clock.current = t
    setPlaying(false)
    setTime(t >= to - 0.05 ? null : t)
  }
  const all = Array.from({ length: venue.offsetRange.max - venue.offsetRange.min + 1 }, (_, i) => venue.offsetRange.min + i)
  return (
    <section className="films" aria-labelledby="films-title">
      <h2 id="films-title" className="sr">
        Two stories for the same photos
      </h2>
      <div className="deck">
        <Button
          kind="main"
          icon={playing ? 'pause' : 'play'}
          onClick={() => {
            if (time === null) clock.current = from
            setPlaying(!playing)
          }}
        >
          {playing ? 'Pause' : 'Play both films'}
        </Button>
        <Pick
          name="offset"
          legend="Camera B’s clock runs ahead by"
          options={all.map((d) => ({
            value: d,
            label: evidence.offsets.includes(d) ? `${d} s` : <s>{d} s</s>,
            disabled: !evidence.offsets.includes(d),
            title: evidence.offsets.includes(d) ? undefined : 'Ruled out by the flash',
          }))}
          value={offset}
          onPick={(d) => dispatch({ do: 'offset', offset: d })}
        />
        <label className="scrub">
          <span>Desk clock</span>
          <input type="range" min={from} max={to} step="0.05" value={time ?? to} onChange={(e) => seek(Number(e.target.value))} aria-valuetext={formatClock(Math.floor(time ?? to))} />
          <output>{formatClock(Math.floor(time ?? to))}</output>
        </label>
      </div>
      <div className="film-pair">
        {(['straight', 'overtake'] as const).map((route) => (
          <Film key={route} route={route} view={{ ...view, evidence, solution, offset }} time={time} />
        ))}
      </div>
      <p className="films-note">
        <span className="films-key" aria-hidden /> where an arrival fits a walk of {evidence.travel.min} to {evidence.travel.max} s. One
        mark on the floor is one second.
      </p>
    </section>
  )
}
