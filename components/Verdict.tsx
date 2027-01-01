import type { Dispatch } from 'react'
import { explainNext, gateName, WITNESS } from '../lib/explain.ts'
import type { Switches } from '../lib/core/evidence.ts'
import type { Verdict as Name } from '../lib/core/types.ts'
import type { Action, State, View } from '../lib/state.ts'
import { Button, Pick, Sticker, Words } from './ui.tsx'

/** A road sign for the driver: drive on, turn back, wait, or stop because the papers disagree. */
export function RoadSign({ verdict }: { verdict: Name }) {
  return (
    <svg className="road-sign" viewBox="0 0 96 96" aria-hidden>
      {verdict === 'HOLD' ? (
        <path className="plate" d="M48 3.5 92.5 48 48 92.5 3.5 48z" strokeLinejoin="round" />
      ) : verdict === 'RECALL' ? (
        <circle className="plate" cx="48" cy="48" r="44" />
      ) : (
        <rect className="plate" x="5" y="5" width="86" height="86" rx="14" />
      )}
      {verdict === 'DO_NOT_RECALL' && <path d="M48 76V24M28 43l20-20 20 20" />}
      {verdict === 'RECALL' && <path d="M33 74V42a15 15 0 0 1 30 0v19M49 50l14 14 14-14" />}
      {verdict === 'HOLD' && <path d="M39 32v32M57 32v32" />}
      {verdict === 'CONFLICT' && <path d="M26 38h44M26 58h44M60 24 36 72" />}
    </svg>
  )
}

const NOT_ASKED = ''
const SWITCHED: Record<keyof Switches, string> = {
  noStickers: 'The stickers are being ignored.',
  noClocks: 'The clocks are being ignored.',
  trustWitness: 'The volunteer is being believed.',
}

export function Verdict({ state, view, dispatch }: { state: State; view: View; dispatch: Dispatch<Action> }) {
  const { venue, verdict, told, witness, advice, evidence } = view
  const gate = gateName(venue.need.gate)
  const off = (Object.keys(SWITCHED) as (keyof Switches)[]).filter((name) => state.switches[name])
  const [a, b] = venue.stills.slice(0, 2).map((id) => venue.frames[id].mark!)
  return (
    <section className="verdict" data-verdict={verdict} aria-labelledby="verdict-title">
      <RoadSign verdict={verdict} />
      <div className="verdict-words" aria-live="polite">
        <p className="verdict-brief">
          Two look-alike cases, two clocks that disagree. The {gate} van needs the{' '}
          <Sticker mark={venue.need.mark} /> {venue.need.mark}
          {venue.contents[venue.need.mark] && `, the ${venue.contents[venue.need.mark]}`}.
        </p>
        {off.length > 0 && (
          <p className="verdict-off">
            {off.map((name) => SWITCHED[name]).join(' ')}
            <Button icon="undo" onClick={() => off.forEach((name) => dispatch({ do: 'switch', name, on: false }))}>
              Undo
            </Button>
          </p>
        )}
        <h1 id="verdict-title">{told.title}</h1>
        <p className="verdict-why">
          <Words>{told.reason}</Words>
        </p>
        {advice?.next && evidence && <p className="verdict-next">{explainNext(advice, evidence)}</p>}
      </div>
      <div className="people">
        <figure data-status={witness ?? undefined}>
          <figcaption>Volunteer, from memory</figcaption>
          <blockquote>{venue.witness.words}</blockquote>
          <p>
            {witness && <strong>{WITNESS[witness]}</strong>}{' '}
            {state.switches.trustWitness ? 'Taken as a fact right now.' : 'Never used in the verdict.'}
          </p>
        </figure>
        <Pick
          name="driver"
          legend={`Driver of the ${gate} van, looking at the sticker`}
          options={[
            { value: NOT_ASKED, label: 'Not asked' },
            ...[a, b].map((mark) => ({ value: mark, label: <><Sticker mark={mark} /> {mark}</> })),
          ]}
          value={state.driver ?? NOT_ASKED}
          onPick={(mark) => dispatch({ do: 'driver', mark: mark === NOT_ASKED ? null : mark })}
        />
      </div>
    </section>
  )
}
