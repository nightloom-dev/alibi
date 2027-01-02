import { possible } from '../lib/core/solver.ts'
import { formatClock } from '../lib/core/time.ts'
import type { Evidence, Hypothesis } from '../lib/core/types.ts'
import { either, gateName, markName } from '../lib/explain.ts'
import { DRAWN } from '../lib/live.ts'
import { EXPOSURES } from '../lib/scenarios.ts'
import type { Exposure } from '../lib/scenarios.ts'
import { Own } from './Own.tsx'
import { Cues, describe, EXPOSURE_NAMES, times } from './photos.tsx'
import { Button, Photo, Pick, Sticker, Toggle } from './ui.tsx'
import type { Alibi } from './use-alibi.ts'

/** The walk that decides a story: the one it breaks on, or the one that ends at the van in question. */
function decisive({ trips, violations }: Hypothesis, gate: string) {
  const broken = violations.find((v) => trips[v.trip].gate === gate) ?? violations[0]
  return { trip: broken ? trips[broken.trip] : trips.find((t) => t.gate === gate)!, rule: broken?.rule }
}

/** One story as one walk, drawn to scale against what the corridor allows. */
function Walk({ story, evidence }: { story: Hypothesis; evidence: Evidence }) {
  const { travel, desk, need } = evidence
  const { trip, rule } = decisive(story, need.gate)
  const on = story.trips.find((t) => t.gate === need.gate)!.mark
  const scale = Math.max(travel.max, trip.duration) + 1
  const share = (s: number) => `${(Math.max(0, s) / scale) * 100}%`
  return (
    <li className="walk" data-out={rule ? '' : undefined}>
      <h3>
        <Sticker mark={on} /> If the {markName(on)} went {gateName(need.gate)}
      </h3>
      <p className="walk-took">
        {trip.duration}
        <small> s</small>
      </p>
      <div className="walk-track" aria-hidden>
        <span className="walk-allowed" style={{ left: share(travel.min), width: share(travel.max - travel.min) }}>
          a walk takes {travel.min} to {travel.max} s
        </span>
        {Array.from({ length: scale > 24 ? 0 : scale - 1 }, (_, i) => (
          <i key={i} style={{ left: share(i + 1) }} />
        ))}
        <span className="walk-bar" style={{ width: share(trip.duration) }} />
      </div>
      <p className="walk-says">
        <span>
          <Photo n={trip.from + 1} /> the {markName(trip.mark)} at the desk <time>{formatClock(desk[trip.from].t)}</time>
        </span>
        <span>
          <Photo n={trip.to + 3} /> at the {gateName(trip.gate)} gate <time>{formatClock(trip.arrival)}</time>, desk clock
        </span>
        <strong>
          {rule === 'too_fast'
            ? `Too fast: the walk takes at least ${travel.min} s`
            : rule === 'too_slow'
              ? `Too slow: the walk takes at most ${travel.max} s`
              : rule
                ? 'The driver read another sticker'
                : 'Fits'}
        </strong>
      </p>
    </li>
  )
}

export function Proof({ alibi, onFlash }: { alibi: Alibi; onFlash: () => void }) {
  const { state, view, dispatch, picture, run, cues, setCues, now, setOpen } = alibi
  const { ids, looks, venue, exposure, evidence, solution, offset } = view
  const waiting = state.run.at === 'running' ? state.run.waiting : []
  const sharpness = EXPOSURES.filter((e) => venue.flash.dock[e])
  const { min, max } = venue.offsetRange
  const all = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  return (
    <section className="proof" aria-labelledby="proof-title">
      <header className="proof-head">
        <h2 id="proof-title">How it knows</h2>
        {state.run.at === 'failed' ? (
          <p className="error" role="alert">
            {state.run.why} <Button onClick={run}>Try again</Button>
          </p>
        ) : (
          <p role="status">
            {state.run.at === 'running'
              ? `Reading each photo in a request of its own. ${waiting.length} of ${ids.length} left.`
              : 'Claude reads each photo alone: camera B never sees camera A.'}
          </p>
        )}
        <Toggle on={cues} onChange={setCues}>
          Show what it pointed at
        </Toggle>
      </header>
      <ol className="shots">
        {ids.map((id, i) => {
          const n = i + 1
          const [read] = looks[id]
          return (
            <li key={i < 4 ? id : `flash-${i}`} className="shot" data-now={now === n || undefined}>
              <button type="button" className="shot-open" onClick={() => setOpen(id)} aria-label={`Open photo ${n}`}>
                <img src={picture(id)} {...DRAWN} alt={describe(n, looks[id])} />
                {cues && <Cues looks={looks[id]} photo={Boolean(state.photos[id])} />}
                {waiting.includes(id) && <span className="shot-wait">Reading…</span>}
              </button>
              <p className="shot-says">
                <Photo n={n} />
                <time>{read ? times(looks[id]) : 'not read'}</time>
                <span>
                  {!read ? null : read.flash ? 'flash' : n < 3 ? <><Sticker mark={read.marking === 'none_visible' || read.marking === 'unclear' ? null : read.marking} /> {read.marking === 'none_visible' ? 'no sticker' : read.marking}</> : read.gate}
                  {state.hand[id] ? <em> by hand</em> : state.live[id] ? <em> live</em> : null}
                </span>
              </p>
            </li>
          )
        })}
        {!exposure && (
          <li className="shot-gap">
            <p>No flash yet. Both cameras would see it in the same second, and their clocks could be compared.</p>
            <Button kind="main" icon="flash" onClick={onFlash}>
              Add the flash check
            </Button>
          </li>
        )}
      </ol>
      {state.scene === 'own' && <Own state={state} view={view} dispatch={dispatch} />}
      <div className="proof-clock">
        <p>
          {!exposure
            ? `Camera B is known to run ${min} to ${max} s ahead. Nobody has compared the clocks yet.`
            : evidence && evidence.offsets.length < all.length
              ? `Photos 5 and 6 caught one flash, so camera B runs ${either(evidence.offsets)} s ahead.`
              : 'The flash in photo 6 is too blurred to set the clocks.'}
        </p>
        {exposure && sharpness.length > 1 && (
          <Pick
            name="exposure"
            legend="Flash in photo 6"
            options={sharpness.map((value) => ({ value, label: EXPOSURE_NAMES[value] }))}
            value={exposure}
            onPick={(to: Exposure) => dispatch({ do: 'go', scene: state.scene, exposure: to })}
          />
        )}
        {evidence && offset !== null && (
          <Pick
            name="ahead"
            legend="Camera B ahead by"
            options={all.map((d) => ({
              value: d,
              label: evidence.offsets.includes(d) ? `${d} s` : <s>{d} s</s>,
              disabled: !evidence.offsets.includes(d),
              title: evidence.offsets.includes(d) ? undefined : 'Ruled out by the flash',
            }))}
            value={offset}
            onPick={(d) => dispatch({ do: 'offset', offset: d })}
          />
        )}
      </div>
      {evidence && solution && offset !== null ? (
        <ol className="walks" data-left={solution.hypotheses.filter((h) => h.offset === offset && possible(h)).length}>
          {(['straight', 'overtake'] as const).map((route) => (
            <Walk key={route} evidence={evidence} story={solution.hypotheses.find((h) => h.offset === offset && h.route === route)!} />
          ))}
        </ol>
      ) : (
        <p className="walks-none">There is nothing to count: these readings cannot be used together.</p>
      )}
    </section>
  )
}
