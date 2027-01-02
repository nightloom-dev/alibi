import type { Dispatch } from 'react'
import { possible, solve } from '../lib/core/solver.ts'
import type { Evidence } from '../lib/core/types.ts'
import { either, firmName, gateName, markName, storyName, VERDICT_NAMES } from '../lib/explain.ts'
import type { Recorded } from '../lib/recorded.ts'
import { EXPOSURES } from '../lib/scenarios.ts'
import type { Exposure, FrameId } from '../lib/scenarios.ts'
import { view as derive } from '../lib/state.ts'
import type { Action, State, View } from '../lib/state.ts'
import { EXPOSURE_NAMES } from './photos.tsx'
import { Sticker } from './ui.tsx'

interface FactsProps {
  state: State
  view: View
  recorded: Recorded
  dispatch: Dispatch<Action>
  picture: (id: FrameId) => string
}

/** The same venue before the flash and at every sharpness of it, each worked out by the same code. */
function Moments({ state, recorded, dispatch, picture }: Omit<FactsProps, 'view'>) {
  const here = derive(state, recorded)
  const moments: (Exposure | null)[] = [null, ...EXPOSURES.filter((e) => here.venue.flash.dock[e])]
  const range = here.venue.offsetRange
  const all = Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i)
  return (
    <table className="facts moments">
      <caption>What the flash changes</caption>
      <thead>
        <tr>
          <th scope="col">Moment</th>
          <th scope="col">Camera B in the flash</th>
          <th scope="col">Camera B may run ahead by</th>
          <th scope="col">Still possible</th>
          <th scope="col">Verdict</th>
        </tr>
      </thead>
      <tbody>
        {moments.map((exposure) => {
          const v = derive({ ...state, exposure: { ...state.exposure, [state.scene]: exposure } }, recorded)
          const alive = v.solution?.hypotheses.filter(possible) ?? []
          const routes = (['straight', 'overtake'] as const).filter((r) => alive.some((h) => h.route === r))
          return (
            <tr key={exposure} aria-current={exposure === here.exposure ? 'true' : undefined}>
              <th scope="row">
                <button type="button" onClick={() => dispatch({ do: 'go', scene: state.scene, exposure })}>
                  {exposure ? EXPOSURE_NAMES[exposure] : 'Before the flash'}
                </button>
              </th>
              <td>
                {exposure && !state.photos[here.venue.flash.dock[exposure]!] ? (
                  <span className="clock-crop">
                    <img src={picture(here.venue.flash.dock[exposure]!)} alt={`The clock of camera B, ${EXPOSURE_NAMES[exposure].toLowerCase()}`} />
                  </span>
                ) : (
                  <span className="clock-none">{exposure ? 'your photo' : 'no flash yet'}</span>
                )}
              </td>
              <td className="offsets">
                {all.map((d) => (v.evidence?.offsets.includes(d) ? <b key={d}>{d} s</b> : <s key={d}>{d} s</s>))}
              </td>
              <td>{v.evidence && routes.length > 0 ? routes.map((r) => storyName(v.evidence!, r)).join(', or ').replace('or The', 'or the') : 'Nothing'}</td>
              <td>
                <span className="says" data-says={v.verdict}>
                  {VERDICT_NAMES[v.verdict]}
                </span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Every clock offset with both stories: the whole proof in numbers. Offsets the flash ruled out stay, crossed out. */
function Offsets({ evidence, range }: { evidence: Evidence; range: { min: number; max: number } }) {
  const offsets = Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i)
  const { hypotheses } = solve({ ...evidence, offsets })
  const stories = (['straight', 'overtake'] as const).flatMap((route) => ([0, 1] as const).map((i) => ({ route, i })))
  const story = (offset: number, route: string) => hypotheses.find((h) => h.offset === offset && h.route === route)!
  return (
    <table className="facts">
      <caption>
        Seconds in the corridor, from {evidence.travel.min} to {evidence.travel.max} allowed
      </caption>
      <thead>
        <tr>
          <td />
          <th scope="colgroup" colSpan={2}>
            {storyName(evidence, 'straight')}
          </th>
          <th scope="colgroup" colSpan={2}>
            {storyName(evidence, 'overtake')}
          </th>
        </tr>
        <tr>
          <th scope="col">Camera B ahead by</th>
          {stories.map(({ route, i }) => {
            const { mark, gate } = story(range.min, route).trips[i]
            return (
              <th scope="col" key={`${route} ${i}`}>
                <Sticker mark={mark} /> {markName(mark)} to {gateName(gate)}
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {offsets.map((d) => {
          const out = !evidence.offsets.includes(d)
          return (
            <tr key={d} data-out={out || undefined}>
              <th scope="row">
                {out ? <s>{d} s</s> : `${d} s`}
                {out && <small>not after the flash</small>}
              </th>
              {stories.map(({ route, i }) => {
                const { trips, violations } = story(d, route)
                const bad = violations.find((v) => v.trip === i)
                return (
                  <td key={`${route} ${i}`} data-bad={bad ? '' : undefined}>
                    {trips[i].duration} s
                    {bad && <small>{bad.rule === 'too_fast' ? 'too fast' : bad.rule === 'too_slow' ? 'too slow' : 'not what was read at the van'}</small>}
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** What one more look could settle, for every answer it may bring. */
function NextLook({ view }: { view: View }) {
  const { advice, evidence } = view
  if (!advice || !evidence) return null
  const gate = gateName(evidence.need.gate)
  const firm = firmName(view.verdict)
  return (
    <div className="looks">
      <h3>{firm ? 'Nothing is left to check' : 'What one more look would settle'}</h3>
      {firm && <p>One more look could only repeat the verdict.</p>}
      <dl>
        {advice.checks.map(({ kind, outcomes, settles }) => (
          <div key={kind}>
            <dt>{kind === 'flash' ? 'One flash for both cameras' : `The ${gate} driver reads the sticker`}</dt>
            <dd>
              {outcomes.map(({ answer, verdict }) => (
                <span key={answer} className="outcome">
                  {typeof answer === 'number' ? `${answer} s` : <><Sticker mark={answer} /> {answer}</>}
                  <span className="says" data-says={verdict}>
                    {VERDICT_NAMES[verdict]}
                  </span>
                </span>
              ))}
              <small>
                {!firm &&
                  (settles === outcomes.length
                    ? 'Any answer settles it. '
                    : settles === 0
                      ? 'No answer settles it. '
                      : `Settles it at ${either(outcomes.filter((o) => o.verdict !== 'HOLD').map((o) => o.answer))}${kind === 'flash' ? ' s' : ''}. `)}
                {kind === 'flash' ? 'No van has to stop.' : 'The van has to stop.'}
              </small>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Facts({ view, ...rest }: FactsProps) {
  return (
    <section className="block" aria-labelledby="facts-title">
      <h2 id="facts-title">Before and after the flash</h2>
      <p className="lead">
        The flash never says which van has the case. It only sets the clocks, and the clocks can rule a story out. Only a sticker read at the
        van can prove one.
      </p>
      <div className="split">
        <Moments {...rest} />
        <NextLook view={view} />
      </div>
      {view.evidence && <Offsets evidence={view.evidence} range={view.venue.offsetRange} />}
    </section>
  )
}
