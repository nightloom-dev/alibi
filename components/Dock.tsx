import type { Dispatch } from 'react'
import { possible } from '../lib/core/solver.ts'
import type { Switches } from '../lib/core/evidence.ts'
import { explainNext, firmName, gateName, markName, WITNESS } from '../lib/explain.ts'
import type { Action, State, View } from '../lib/state.ts'
import { Button, Pick, Sign, Sticker, Words } from './ui.tsx'

/* The dock is a rendered model seen straight on. These numbers are its camera: metres, x to the right, y up, z towards us. */
const HALF = 4.3
const TALL = 0.525
const MIDDLE = 1.79
const EYE = 1.62
const FAR = 9
const VAN = 2.66
const near = (z: number) => FAR / (FAR - z)
/** A spot in the dock, as a place on the picture. */
const at = (x: number, y: number, z: number) => ({
  left: `${((x * near(z) + HALF) / (2 * HALF)) * 100}%`,
  top: `${((MIDDLE + HALF * TALL - EYE - (y - EYE) * near(z)) / (2 * HALF * TALL)) * 100}%`,
})
const size = (w: number, h: number, z: number) => ({
  width: `${((w * near(z)) / (2 * HALF)) * 100}%`,
  height: `${((h * near(z)) / (2 * HALF * TALL)) * 100}%`,
})

const NOT_ASKED = ''
const SWITCHED: Record<keyof Switches, string> = {
  noStickers: 'The stickers are being ignored.',
  noClocks: 'The clocks are being ignored.',
  trustWitness: 'The volunteer is being believed.',
}

interface DockProps {
  state: State
  view: View
  dispatch: Dispatch<Action>
  flashes: number
  onFlash: () => void
}

/** The question, asked and answered in one picture: the doors stay shut until the evidence says what is behind them. */
export function Dock({ state, view, dispatch, flashes, onFlash }: DockProps) {
  const { venue, verdict, told, witness, advice, evidence, solution, exposure } = view
  const open = firmName(verdict)
  const need = venue.need
  const goods = venue.contents[need.mark]
  const gate = gateName(need.gate)
  const gates = venue.stills.slice(2).map((id) => venue.frames[id].gate!)
  const marks = venue.stills.slice(0, 2).map((id) => venue.frames[id].mark!)
  const story = solution?.hypotheses.find(possible)
  /** All stories that are left agree about the van in question, so any of them tells about the other one. */
  const cargo = (g: string) => (g === need.gate ? solution?.onGate[0] : story?.trips.find((t) => t.gate === g)?.mark) ?? null
  const off = (Object.keys(SWITCHED) as (keyof Switches)[]).filter((name) => state.switches[name])
  return (
    <section className="dock" data-doors={open ? 'open' : 'shut'} data-verdict={verdict} aria-labelledby="verdict-title">
      <div className="dock-words" aria-live="polite">
        <h1 id="verdict-title">{told.title}</h1>
        <p className="dock-why">
          {!open && `The ${gate} van needs the ${need.mark}${goods ? `, the ${goods}` : ''}. `}
          <Words>{told.reason.replace(/(\d) s\b/g, '$1\u00a0s')}</Words>
        </p>
        {off.length > 0 && (
          <p className="dock-off">
            {off.map((name) => SWITCHED[name]).join(' ')}
            <Button icon="undo" onClick={() => off.forEach((name) => dispatch({ do: 'switch', name, on: false }))}>
              Undo
            </Button>
          </p>
        )}
      </div>
      {/* On a phone this slides sideways, so it has to take the keyboard. */}
      <div className="dock-view" role="group" aria-label="The two vans" tabIndex={0}>
        <div className="dock-picture">
          <img src="/dock/shut.webp" width={1920} height={1008} alt="" fetchPriority="high" />
          <img className="dock-open" src="/dock/open.webp" width={1920} height={1008} alt="" />
          <div className="dock-swing" />
          {gates.map((g, i) => {
            const x = i === 0 ? -VAN : VAN
            const mark = cargo(g)
            return (
              <div key={i}>
                <p className="dock-sign" data-need={g === need.gate || undefined} style={{ ...at(x, 3.06, 0.725), ...size(1.245, 0.292, 0.725) }}>
                  {g}
                </p>
                {open ? (
                  <p key="in" className="dock-sticker" style={{ ...at(x, 1.105, -0.447), ...size(0.4, 0.4, -0.447) }}>
                    <svg viewBox="0 0 24 24" role="img" aria-label={`The ${gateName(g)} van carries the ${markName(mark)}`}>
                      <Sign mark={mark} />
                    </svg>
                  </p>
                ) : (
                  <p key="shut" className="dock-either" style={{ ...at(x, 1.77, 0.02), width: size(1.7, 0, 0.02).width }}>
                    <Sticker mark={marks[0]} label />
                    <b>or</b>
                    <Sticker mark={marks[1]} label />
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div className="dock-strobe" style={at(0, 1.33, 0.95)}>
        {exposure ? (
          <Button icon="undo" onClick={() => dispatch({ do: 'go', scene: state.scene, exposure: null })}>
            Take the flash away
          </Button>
        ) : (
          <Button kind="main" icon="flash" onClick={onFlash}>
            Add the flash check
          </Button>
        )}
        {advice?.next && evidence && <p>{explainNext(advice, evidence)}</p>}
      </div>
      <div className="dock-people">
        <Pick
          name="driver"
          legend={`Ask the ${gate} driver`}
          options={[
            { value: NOT_ASKED, label: 'not asked' },
            ...marks.map((mark) => ({ value: mark, label: <><Sticker mark={mark} /> {mark}</> })),
          ]}
          value={state.driver ?? NOT_ASKED}
          onPick={(mark) => dispatch({ do: 'driver', mark: mark === NOT_ASKED ? null : mark })}
        />
        <p className="dock-volunteer" data-status={witness ?? undefined}>
          Volunteer: <q>{venue.witness.words}</q> {witness && <strong>{WITNESS[witness]}</strong>}
        </p>
      </div>
      {flashes > 0 && <div key={flashes} className="dock-flash" />}
    </section>
  )
}
