'use client'

import { useState } from 'react'
import { VERDICT_NAMES } from '../lib/explain.ts'
import type { Recorded } from '../lib/recorded.ts'
import { About } from './About.tsx'
import { Compare } from './Compare.tsx'
import { Facts } from './Facts.tsx'
import { Films } from './Films.tsx'
import { Frame } from './Frame.tsx'
import { Button } from './ui.tsx'
import { SOURCE, tabGo, tabHere, TABS, useAlibi } from './use-alibi.ts'
import { Dock } from './Dock.tsx'
import { Proof } from './Proof.tsx'

export function App({ recorded }: { recorded: Recorded }) {
  const alibi = useAlibi(recorded)
  const { state, view, dispatch, picture, run, stop, setNow, open, setOpen, far } = alibi
  const { exposure, offset } = view
  /** How many times the strobe went off. Every flash is a new white frame. */
  const [flashes, setFlashes] = useState(0)
  const flash = () => {
    setFlashes(flashes + 1)
    dispatch({ do: 'go', scene: state.scene, exposure: 'sharp' })
  }
  return (
    <>
      <header className="top" data-far={far || undefined}>
        <a className="logo" href="/" aria-label="Alibi, start again">
          Alibi
        </a>
        <nav aria-label="Cases">
          {TABS.map((tab) => (
            <button
              key={tab.label}
              type="button"
              aria-current={tabHere(state, view, tab) ? 'page' : undefined}
              onClick={() => {
                if (tab.flash && state.scene === tab.scene && !exposure) flash()
                else dispatch(tabGo(tab))
                // A case of your own is typed in under its photos.
                if (tab.scene === 'own') document.getElementById('proof-title')?.scrollIntoView()
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <p className="says top-verdict" data-says={view.verdict} data-on={far || undefined} aria-hidden>
          {VERDICT_NAMES[view.verdict]}
        </p>
        <p className="source" data-source={view.source}>
          {state.run.at === 'running' ? `Reading, ${state.run.waiting.length} of ${view.ids.length} photos left` : SOURCE[view.source]}
        </p>
        {view.source !== 'recorded' && view.source !== 'drawn' && state.run.at !== 'running' && (
          <Button icon="undo" onClick={() => dispatch({ do: 'recorded', ids: view.ids })}>
            {state.scene === 'own' ? 'Forget readings' : 'Back to recorded'}
          </Button>
        )}
        {state.run.at === 'running' ? (
          <Button icon="pause" onClick={stop}>
            Stop
          </Button>
        ) : (
          <Button icon="live" onClick={run}>
            Run live
          </Button>
        )}
      </header>
      <main>
        <Dock state={state} view={view} dispatch={dispatch} flashes={flashes} onFlash={flash} />
        <Proof alibi={alibi} onFlash={flash} />
        <Films key={`${state.scene} ${exposure} ${offset} ${state.driver}`} view={view} onNow={setNow} />
        <Facts state={state} view={view} recorded={recorded} dispatch={dispatch} picture={picture} />
        <Compare state={state} recorded={recorded} dispatch={dispatch} />
      </main>
      <About recorded={recorded} view={view} picture={picture} />
      {open && view.ids.includes(open) && <Frame id={open} state={state} view={view} dispatch={dispatch} picture={picture} onOpen={setOpen} />}
    </>
  )
}
