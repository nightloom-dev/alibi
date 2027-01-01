'use client'

import { VERDICT_NAMES } from '../lib/explain.ts'
import type { Recorded } from '../lib/recorded.ts'
import { About } from './About.tsx'
import { Compare } from './Compare.tsx'
import { Facts } from './Facts.tsx'
import { Films } from './Films.tsx'
import { Frame } from './Frame.tsx'
import { Own } from './Own.tsx'
import { Strip } from './Strip.tsx'
import { Button } from './ui.tsx'
import { flipTheme, SOURCE, tabGo, tabHere, TABS, useAlibi } from './use-alibi.ts'
import { Verdict } from './Verdict.tsx'

export function App({ recorded }: { recorded: Recorded }) {
  const { state, view, dispatch, picture, run, stop, cues, setCues, now, setNow, open, setOpen, far } = useAlibi(recorded)
  const { exposure, offset } = view
  return (
    <>
      <header className="top">
        <a className="logo" href="/" aria-label="Alibi, start again">
          <svg viewBox="0 0 34 34" aria-hidden>
            <path d="M7.5 3.5h19l5 27h-29z" />
            <text x="17" y="26">
              A
            </text>
          </svg>
          Alibi
        </a>
        <nav aria-label="Cases">
          {TABS.map((tab) => (
            <button key={tab.label} type="button" aria-current={tabHere(state, view, tab) ? 'page' : undefined} onClick={() => dispatch(tabGo(tab))}>
              {tab.label}
            </button>
          ))}
        </nav>
        <p className="says top-verdict" data-says={view.verdict} data-on={far || undefined} aria-hidden>
          {VERDICT_NAMES[view.verdict]}
        </p>
        <p className="source" data-source={view.source}>
          {SOURCE[view.source]}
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
        <button type="button" className="theme" onClick={flipTheme}>
          <span className="sr">Switch between light and dark</span>
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d="M8 1.5a6.5 6.5 0 1 0 0 13z" />
            <circle cx="8" cy="8" r="6.5" />
          </svg>
        </button>
      </header>
      <main>
        <Verdict state={state} view={view} dispatch={dispatch} />
        <Strip state={state} view={view} dispatch={dispatch} picture={picture} cues={cues} onCues={setCues} now={now} onOpen={setOpen} onRun={run} />
        {state.scene === 'own' && <Own state={state} view={view} dispatch={dispatch} />}
        <Films key={`${state.scene} ${exposure} ${offset} ${state.driver}`} view={view} dispatch={dispatch} onNow={setNow} />
        <Facts state={state} view={view} recorded={recorded} dispatch={dispatch} picture={picture} />
        <Compare state={state} recorded={recorded} dispatch={dispatch} />
      </main>
      <About recorded={recorded} view={view} picture={picture} />
      {open && view.ids.includes(open) && (
        <Frame id={open} state={state} view={view} dispatch={dispatch} picture={picture} onOpen={setOpen} />
      )}
    </>
  )
}
