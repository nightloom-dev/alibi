import type { Dispatch } from 'react'
import { ablate, assemble } from '../lib/core/evidence.ts'
import type { Switches } from '../lib/core/evidence.ts'
import { solve } from '../lib/core/solver.ts'
import type { Verdict } from '../lib/core/types.ts'
import { VERDICT_NAMES } from '../lib/explain.ts'
import { EXPECTED, stateReadings, stateVerdict } from '../lib/recorded.ts'
import type { Recorded } from '../lib/recorded.ts'
import { STATES } from '../lib/scenarios.ts'
import type { State as Moment } from '../lib/scenarios.ts'
import { promptKey } from '../lib/state.ts'
import type { Action, State } from '../lib/state.ts'
import { EXPOSURE_NAMES } from './photos.tsx'
import { Toggle } from './ui.tsx'

const Says = ({ verdict, right }: { verdict: Verdict; right: boolean }) => (
  <span className="says" data-says={verdict} data-wrong={right ? undefined : ''}>
    {VERDICT_NAMES[verdict]}
  </span>
)

const momentName = ({ venue, exposure }: Moment) =>
  `${venue.name}, ${exposure === null ? 'before the flash' : exposure === 'sharp' ? 'after it' : EXPOSURE_NAMES[exposure].toLowerCase()}`

/** The same solver with one thing switched off or taken for a fact. */
function without(moment: Moment, recorded: Recorded, switches: Switches): Verdict {
  const made = assemble(stateReadings(moment, (id) => recorded.readings[id]), moment.venue)
  return made.ok ? solve(ablate(made.evidence, switches, moment.venue.witness.claim)).verdict : 'CONFLICT'
}

const SWITCHES: { name: keyof Switches; label: string; why: string }[] = [
  { name: 'noStickers', label: 'Ignore the stickers', why: 'The clocks still rule an order out, but nobody knows which case was which.' },
  { name: 'noClocks', label: 'Ignore the clocks', why: 'Both stories survive for good, and nothing can be decided.' },
  { name: 'trustWitness', label: 'Believe the volunteer', why: 'One wrong memory decides before the flash, and contradicts the clocks after it.' },
]

export function Compare({ state, recorded, dispatch }: { state: State; recorded: Recorded; dispatch: Dispatch<Action> }) {
  const { score, baseline } = recorded
  const [before, after] = STATES
  const said = state.onePrompt[promptKey(state.scene, state.exposure[state.scene])]
  return (
    <section className="block" aria-labelledby="compare-title">
      <h2 id="compare-title">Who else could have decided</h2>
      <p className="lead">
        The same photos, given to one prompt with every rule in it, and to the volunteer’s memory. One prompt is good at this, until the
        flash is smeared: then it leaves out one of the overlaid digits and sounds just as sure.
      </p>
      <table className="facts compare">
        <thead>
          <tr>
            <th scope="col">Moment</th>
            <th scope="col">The evidence allows</th>
            <th scope="col">Alibi</th>
            <th scope="col">One prompt, 10 runs</th>
            <th scope="col">Volunteer believed</th>
          </tr>
        </thead>
        <tbody>
          {STATES.map((moment) => {
            const truth = EXPECTED[moment.id]
            const runs = baseline[moment.id]?.verdicts
            const right = runs?.filter((v) => v === truth).length
            const wrong = runs?.find((v) => v !== truth)
            const alibi = stateVerdict(moment, (id) => recorded.readings[id])
            const volunteer = without(moment, recorded, { trustWitness: true })
            return (
              <tr key={moment.id}>
                <th scope="row">{momentName(moment)}</th>
                <td>{VERDICT_NAMES[truth]}</td>
                <td>
                  <Says verdict={alibi} right={alibi === truth} />
                </td>
                <td>
                  {runs ? (
                    <>
                      <span className="tally" aria-hidden>
                        {runs.map((v, i) => (
                          <i key={i} data-wrong={v === truth ? undefined : ''} />
                        ))}
                      </span>
                      {right} right{wrong && `, ${runs.length - right!} said “${VERDICT_NAMES[wrong].toLowerCase()}”`}
                    </>
                  ) : (
                    'Not recorded'
                  )}
                </td>
                <td>
                  <Says verdict={volunteer} right={volunteer === truth} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {said && (
        <p className="said">
          <strong>In your live run</strong> one prompt with the same photos said{' '}
          <Says verdict={said.verdict} right /> <q>{said.explanation}</q>
        </p>
      )}
      <div className="split">
        <div>
          <h3>Take a piece of evidence away</h3>
          <p>The switches change the whole page. Next to each: first venue, before and after the flash.</p>
          <ul className="switches">
            {SWITCHES.map(({ name, label, why }) => (
              <li key={name}>
                <Toggle on={state.switches[name] ?? false} onChange={(on) => dispatch({ do: 'switch', name, on })}>
                  {label}
                </Toggle>
                <p className="switch-says">
                  <Says verdict={without(before, recorded, { [name]: true })} right />
                  <Says verdict={without(after, recorded, { [name]: true })} right />
                </p>
                <p>{why}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>How well it reads</h3>
          <p>
            {score.readings} readings of 14 pictures by {recorded.model}, counted against what was drawn.
          </p>
          <ul className="score">
            <li>
              <b>
                {score.marking} of {score.readings}
              </b>
              the sticker, or that there is none to see
            </li>
            <li>
              <b>
                {score.exact} of {score.readings}
              </b>
              every second the picture allows, and no other
            </li>
            <li>
              <b>
                {score.invented} of {score.plain}
              </b>
              plain pictures where it named a sticker anyway
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}
