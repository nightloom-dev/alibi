import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, Dispatch, FormEvent } from 'react'
import { MARKS } from '../lib/contract.ts'
import type { Marking } from '../lib/contract.ts'
import { loadPhoto } from '../lib/live.ts'
import type { FrameId } from '../lib/scenarios.ts'
import type { Action, State, View } from '../lib/state.ts'
import { Cues, describe } from './photos.tsx'
import { Button, Photo } from './ui.tsx'

const TIME = '([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d'

/** A file button that looks like the other buttons. */
export function PhotoInput({ id, dispatch, children }: { id: FrameId; dispatch: Dispatch<Action>; children: string }) {
  const [why, setWhy] = useState('')
  const choose = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const [file] = target.files ?? []
    target.value = ''
    if (!file) return
    setWhy('')
    try {
      dispatch({ do: 'photo', id, url: await loadPhoto(file) })
    } catch (error) {
      setWhy((error as Error).message)
    }
  }
  return (
    <>
      <label className="btn file">
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} />
        {children}
      </label>
      {why && (
        <span className="error" role="alert">
          {why}
        </span>
      )}
    </>
  )
}

interface FrameProps {
  id: FrameId
  state: State
  view: View
  dispatch: Dispatch<Action>
  picture: (id: FrameId) => string
  onOpen: (id: FrameId | null) => void
}

/** One photo, large, with what was read from it and the fields to correct it. */
export function Frame({ id, state, view, dispatch, picture, onOpen }: FrameProps) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal()
  }, [])
  const { ids, venue, looks } = view
  const at = ids.indexOf(id)
  const spec = venue.frames[id]
  const read = looks[id]
  const [first] = read
  const gates = venue.stills.slice(2).map((still) => venue.frames[still].gate!)
  const byHand = Boolean(state.hand[id])
  const changed = byHand || Boolean(state.live[id])

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    dispatch({
      do: 'hand',
      id,
      reading: {
        camera: spec.camera,
        clock: String(form.get('clock')).split(/[\s,]+/).filter(Boolean),
        gate: form.get('gate') ? String(form.get('gate')) : null,
        flash: spec.flash,
        caseVisible: !spec.flash,
        marking: (form.get('marking') ?? 'none_visible') as Marking,
        markingBox: null,
        cue: '',
      },
    })
    onOpen(null)
  }

  return (
    <dialog
      ref={box}
      className="frame"
      aria-labelledby="frame-title"
      onClose={() => onOpen(null)}
      onClick={(e) => e.target === box.current && box.current.close()}
    >
      <header>
        <h2 id="frame-title">
          <Photo n={at + 1} /> {spec.camera === 'A' ? 'Camera A, desk' : 'Camera B, dock'}
        </h2>
        <Button kind="icon" icon="back" disabled={at === 0} onClick={() => onOpen(ids[at - 1])}>
          Previous photo
        </Button>
        <Button kind="icon" icon="arrow" disabled={at === ids.length - 1} onClick={() => onOpen(ids[at + 1])}>
          Next photo
        </Button>
        <Button kind="icon" icon="close" onClick={() => box.current?.close()}>
          Close
        </Button>
      </header>
      <div className="frame-picture">
        <img src={picture(id)} alt={describe(at + 1, read)} />
        <Cues looks={read} photo={Boolean(state.photos[id])} />
      </div>
      <form key={`${id} ${read.length} ${changed}`} onSubmit={save}>
        {first?.cue && (
          <p>
            <strong>What the model looked at.</strong> {first.cue}
          </p>
        )}
        {read.length > 1 && (
          <p>
            <strong>{read.length} separate looks:</strong> {read.map((r) => r.clock.map((t) => t.slice(3)).join(' or ') || 'no time').join('; ')}. Every second
            any of them allows is kept.
          </p>
        )}
        <label className="field">
          {spec.flash ? 'Every second the clock may show' : 'Time on the photo'}
          <input
            name="clock"
            className="mono"
            defaultValue={first ? [...new Set(read.flatMap((r) => r.clock))].sort().join(' ') : ''}
            pattern={spec.flash ? `${TIME}([ ,]+${TIME}){0,4}` : TIME}
            title={spec.flash ? 'HH:MM:SS, several with a space between them' : 'HH:MM:SS'}
            autoComplete="off"
            required
          />
        </label>
        {!spec.flash && (
          <label className="field">
            Sticker
            <select name="marking" defaultValue={first?.marking ?? 'none_visible'}>
              <option value="none_visible">none visible</option>
              <option value="unclear">cannot be made out</option>
              {MARKS.map((mark) => (
                <option key={mark}>{mark}</option>
              ))}
            </select>
          </label>
        )}
        {at > 1 && !spec.flash && (
          <label className="field">
            Gate
            <select name="gate" defaultValue={first?.gate ?? spec.gate}>
              {[...new Set([...gates, ...(first?.gate ? [first.gate] : [])])].map((gate) => (
                <option key={gate}>{gate}</option>
              ))}
            </select>
          </label>
        )}
        <div className="frame-actions">
          <Button kind="main" type="submit">
            Use these values
          </Button>
          {changed && (
            <Button icon="undo" onClick={() => dispatch({ do: 'recorded', ids: [id] })}>
              {state.scene === 'own' ? 'Forget this reading' : 'Back to the recorded reading'}
            </Button>
          )}
          {state.scene === 'own' && (
            <PhotoInput id={id} dispatch={dispatch}>
              Use my own photo
            </PhotoInput>
          )}
        </div>
      </form>
    </dialog>
  )
}
