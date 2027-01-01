import { possible, solve } from '../lib/core/solver.ts'
import { firmName, gateName, markName, storyName, VERDICT_NAMES } from '../lib/explain.ts'
import type { Recorded } from '../lib/recorded.ts'
import type { FrameId } from '../lib/scenarios.ts'
import type { View } from '../lib/state.ts'
import { times } from './Strip.tsx'
import { Photo, Sticker } from './ui.tsx'
import { RoadSign } from './Verdict.tsx'

const REPO = 'https://github.com/nightloom-dev/alibi'

/** Which case the van in question carries in every story there is. What is ruled out is crossed out. */
function Stories({ view: { evidence, venue } }: { view: View }) {
  if (!evidence) return <p className="flow-none">No stories: these readings cannot be used together.</p>
  const { min, max } = venue.offsetRange
  const offsets = Array.from({ length: max - min + 1 }, (_, i) => min + i)
  const { hypotheses } = solve({ ...evidence, offsets })
  const routes = ['straight', 'overtake'] as const
  return (
    <table className="flow-stories">
      <caption>On the {gateName(evidence.need.gate)} van, in each story</caption>
      <thead>
        <tr>
          <td />
          {routes.map((route) => (
            <th scope="col" key={route}>
              {storyName(evidence, route)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {offsets.map((offset) => (
          <tr key={offset}>
            <th scope="row">{offset} s ahead</th>
            {routes.map((route) => {
              const h = hypotheses.find((x) => x.offset === offset && x.route === route)!
              const { mark } = h.trips.find((t) => t.gate === evidence.need.gate)!
              const out = !possible(h) || !evidence.offsets.includes(offset)
              return (
                <td key={route} data-out={out || undefined}>
                  <Sticker mark={mark} />
                  <span className="sr">
                    {markName(mark)}
                    {out && ', ruled out'}
                  </span>
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const Arrow = () => (
  <svg className="flow-arrow" viewBox="0 0 40 24" aria-hidden>
    <path d="M2 12h34M27 4l9 8-9 8" />
  </svg>
)

export function About({ recorded, view, picture }: { recorded: Recorded; view: View; picture: (id: FrameId) => string }) {
  const day = new Date(recorded.recordedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const firm = firmName(view.verdict)
  return (
    <>
      <section className="block about" aria-labelledby="about-title">
        <h2 id="about-title">Claude reads, arithmetic decides</h2>
        <div className="flow">
          <div>
            <h3>Claude reads each photo alone</h3>
            <p>One request, one picture. It never learns about the other photos, the volunteer or the question.</p>
            <ol className="flow-reads">
              {view.ids.map((id, i) => {
                const [first] = view.looks[id]
                return (
                  <li key={id}>
                    <img src={picture(id)} alt="" />
                    <Photo n={i + 1} />
                    <span className="mono">{first ? times(view.looks[id]) : 'not read'}</span>
                    {first && !first.flash && (first.marking === 'none_visible' ? first.gate : <Sticker mark={first.marking} />)}
                  </li>
                )
              })}
            </ol>
          </div>
          <Arrow />
          <div>
            <h3>Code tries every story</h3>
            <p>Each second camera B may run ahead, with both orders of the cases. A walk outside the limits cannot have happened.</p>
            <Stories view={view} />
          </div>
          <Arrow />
          <div>
            <h3>Only agreement is a verdict</h3>
            <p>Every story left must put the same case on the van. If they differ, the answer is hold and one more look.</p>
            <p className="flow-end" data-verdict={view.verdict}>
              <RoadSign verdict={view.verdict} />
              <strong>{VERDICT_NAMES[view.verdict]}</strong>
              <span>{firm ? 'The stories that are left agree.' : view.verdict === 'HOLD' ? 'The stories that are left disagree.' : 'No story is left.'}</span>
            </p>
          </div>
        </div>
        <h3>What it cannot do</h3>
        <ul className="limits">
          <li>It is right only if the readings and the given limits are right. A misread second can turn the verdict.</li>
          <li>The clocks can rule an overtaking out. That it did happen is proved only by a sticker read at the van.</li>
          <li>What the driver reads is taken for a fact. What the volunteer remembers never is.</li>
          <li>The two venues are drawn, not photographed. Real photos are harder to read.</li>
          <li>Two cases, two cameras, one flash. Clocks that drift between photos are not covered.</li>
        </ul>
      </section>
      <footer className="foot">
        <p>
          Photos read by {recorded.model}, recorded on {day}.
        </p>
        <p>
          <a href={REPO}>Code, tests and recordings on GitHub</a>, MIT licence.
        </p>
      </footer>
    </>
  )
}
