import { useState } from 'react'
import type { Dispatch, ReactNode } from 'react'
import { MARKS } from '../lib/contract.ts'
import type { Mark } from '../lib/core/types.ts'
import { draftErrors, draftOf } from '../lib/own.ts'
import type { Draft } from '../lib/own.ts'
import { VENUES } from '../lib/scenarios.ts'
import type { Action, State, View } from '../lib/state.ts'
import { PhotoInput } from './Frame.tsx'
import { Button, Photo, Pick, Sticker } from './ui.tsx'

const Time = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <label className="field">
    {label}
    <input className="mono" value={value} onChange={(e) => onChange(e.target.value)} maxLength={8} autoComplete="off" />
  </label>
)
const Seconds = ({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) => (
  <input
    type="number"
    min="0"
    max="600"
    aria-label={label}
    value={Number.isNaN(value) ? '' : value}
    onChange={(e) => onChange(e.target.valueAsNumber)}
  />
)

/** The fields of the case. Each column stands under the photo it changes. */
export function Own({ state, view, dispatch }: { state: State; view: View; dispatch: Dispatch<Action> }) {
  // A half-typed time stays here. Only a case that can be built reaches the page.
  const [draft, setDraft] = useState(state.draft)
  const errors = draftErrors(draft)
  const change = (part: Partial<Draft>) => {
    const next = { ...draft, ...part }
    setDraft(next)
    if (draftErrors(next).length === 0) dispatch({ do: 'draft', draft: next })
  }
  const swap = <T,>(pair: [T, T], i: number, value: T): [T, T] => (i === 0 ? [value, pair[1]] : [pair[0], value])
  const column = (i: number, drawn: ReactNode) => {
    const id = view.ids[i]
    return (
      <div key={id} className="own-photo">
        <p className="own-n">
          <Photo n={i + 1} />
        </p>
        {state.photos[id] ? <p>Your own photo. Open it to set its values by hand.</p> : drawn}
        <PhotoInput id={id} dispatch={dispatch}>
          {state.photos[id] ? 'Use another photo' : 'Use my own photo'}
        </PhotoInput>
        {state.photos[id] && (
          <Button icon="undo" onClick={() => dispatch({ do: 'photo', id, url: null })}>
            Back to the drawing
          </Button>
        )}
      </div>
    )
  }
  const which = (name: string, legend: string, value: 0 | 1, set: (value: 0 | 1) => void) => (
    <Pick
      name={name}
      legend={legend}
      options={([0, 1] as const).map((i) => ({ value: i, label: <><Sticker mark={draft.marks[i]} /> {draft.marks[i]}</> }))}
      value={value}
      onPick={set}
    />
  )
  return (
    <section className="own" aria-labelledby="own-title">
      <h2 id="own-title" className="sr">
        Build the case
      </h2>
      <div className="own-photos">
        {([0, 1] as const).map((i) =>
          column(
            i,
            <>
              <label className="field">
                Sticker
                <select value={draft.marks[i]} onChange={(e) => change({ marks: swap<Mark>(draft.marks, i, e.target.value) })}>
                  {MARKS.map((mark) => (
                    <option key={mark}>{mark}</option>
                  ))}
                </select>
              </label>
              <Time label="Left the desk at" value={draft.desk[i]} onChange={(t) => change({ desk: swap(draft.desk, i, t) })} />
            </>,
          ),
        )}
        {([0, 1] as const).map((i) =>
          column(
            i + 2,
            <Time
              label={i === 0 ? 'Was at the north gate at' : 'Was at the south gate at'}
              value={draft.dock[i]}
              onChange={(t) => change({ dock: swap(draft.dock, i, t) })}
            />,
          ),
        )}
        {view.exposure &&
          [4, 5].map((i) =>
            column(
              i,
              i === 4 ? (
                <p>The flash goes off 46 s after photo 2.</p>
              ) : (
                <label className="field">
                  Camera B really runs ahead by, s
                  <Seconds label="Camera B really runs ahead by, in seconds" value={draft.ahead} onChange={(ahead) => change({ ahead })} />
                </label>
              ),
            ),
          )}
      </div>
      <div className="own-rules">
        <p>
          A walk takes <Seconds label="Shortest walk, in seconds" value={draft.travel.min} onChange={(min) => change({ travel: { ...draft.travel, min } })} /> to{' '}
          <Seconds label="Longest walk, in seconds" value={draft.travel.max} onChange={(max) => change({ travel: { ...draft.travel, max } })} /> s.
        </p>
        <p>
          Before the flash, camera B is known to run ahead by{' '}
          <Seconds label="Smallest clock gap, in seconds" value={draft.offsetRange.min} onChange={(min) => change({ offsetRange: { ...draft.offsetRange, min } })} /> to{' '}
          <Seconds label="Largest clock gap, in seconds" value={draft.offsetRange.max} onChange={(max) => change({ offsetRange: { ...draft.offsetRange, max } })} /> s.
        </p>
        {which('needed', 'The north van needs the', draft.needed, (needed) => change({ needed }))}
        {which('claimed', 'The volunteer remembers there the', draft.claimed, (claimed) => change({ claimed }))}
      </div>
      <div className="own-foot">
        {errors.length > 0 ? (
          <p className="error" role="alert">
            {errors[0]} The page still shows the last case that works.
          </p>
        ) : (
          <p>
            Photos are sent to Anthropic for reading and may be kept there for up to 30 days. Do not upload pictures of people.
          </p>
        )}
        {VENUES.map((venue) => (
          <Button key={venue.id} onClick={() => change(draftOf(venue))}>
            Copy the {venue.name.toLowerCase()}
          </Button>
        ))}
      </div>
    </section>
  )
}
