'use client'

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { frameSvg } from '../lib/frames.ts'
import { runLive } from '../lib/live.ts'
import type { Recorded } from '../lib/recorded.ts'
import type { FrameId } from '../lib/scenarios.ts'
import { promptKey, reducer, START, view as derive } from '../lib/state.ts'
import type { Action, Scene, State, View } from '../lib/state.ts'

export const TABS: { label: string; scene: Scene; flash?: boolean }[] = [
  { label: 'Before the flash', scene: 'first', flash: false },
  { label: 'After the flash', scene: 'first', flash: true },
  { label: 'Second venue', scene: 'second' },
  { label: 'Your own case', scene: 'own' },
]

export const SOURCE = {
  recorded: 'Recorded run',
  live: 'Live run',
  hand: 'Set by hand',
  mixed: 'Partly live',
  drawn: 'Read as drawn',
}

export function flipTheme() {
  const root = document.documentElement
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  root.dataset.theme = dark ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', root.dataset.theme)
  } catch {} // the choice still holds until the page is closed
}

/** Whether a tab is the one on screen. */
export const tabHere = (state: State, view: View, { scene, flash }: (typeof TABS)[number]) =>
  state.scene === scene && (flash === undefined || flash === (view.exposure !== null))
export const tabGo = ({ scene, flash }: (typeof TABS)[number]): Action => ({
  do: 'go',
  scene,
  exposure: flash === undefined ? undefined : flash ? 'sharp' : null,
})

/** Everything a page of Alibi needs: the state, what follows from it, and the live run. */
export function useAlibi(recorded: Recorded) {
  const [state, send] = useReducer(reducer, START)
  const live = useRef<AbortController>(null)
  // A change to the pictures makes a run on the old ones pointless.
  const dispatch = useCallback((action: Action) => {
    if (action.do === 'draft' || action.do === 'photo') {
      if (live.current && !live.current.signal.aborted) send({ do: 'run', run: { at: 'rest' } })
      live.current?.abort()
    }
    send(action)
  }, [])
  const view = useMemo(() => derive(state, recorded), [state, recorded])
  const [cues, setCues] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const [open, setOpen] = useState<FrameId | null>(null)
  const { venue, exposure, offset } = view

  const picture = useCallback(
    (id: FrameId) =>
      state.photos[id] ??
      (state.scene === 'own' ? `data:image/svg+xml;utf8,${encodeURIComponent(frameSvg(venue.frames[id]))}` : `/frames/${id}.png`),
    [state.photos, state.scene, venue],
  )

  const stop = () => {
    live.current?.abort()
    send({ do: 'run', run: { at: 'rest' } })
  }
  const run = async () => {
    live.current?.abort()
    const control = (live.current = new AbortController())
    const key = promptKey(state.scene, exposure)
    send({ do: 'run', run: { at: 'running', waiting: view.ids } })
    try {
      await runLive({
        view,
        picture,
        signal: control.signal,
        onRead: (id, looks) => send({ do: 'read', id, looks }),
        onPrompt: (answer) => send({ do: 'onePrompt', key, answer }),
      })
      send({ do: 'run', run: { at: 'rest' } })
    } catch (error) {
      if (control.signal.aborted) return
      control.abort()
      send({ do: 'run', run: { at: 'failed', why: (error as Error).message } })
    }
  }

  // Far down the page the bar repeats the verdict, so a switch there shows its effect at once.
  const [far, setFar] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setFar(!entry.isIntersecting), { rootMargin: '-56px 0px 0px' })
    watch.observe(document.getElementById('verdict-title')!)
    return () => watch.disconnect()
  }, [])

  return { recorded, state, view, dispatch, picture, run, stop, cues, setCues, now, setNow, open, setOpen, far }
}
export type Alibi = ReturnType<typeof useAlibi>
