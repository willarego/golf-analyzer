import YourBag from "./YourBag"
import Scores from "./Scores"
import PracticeLog from "./PracticeLog"
import Weather from "./Weather"
import SeasonStats from "./SeasonStats"
import Notes from "./Notes"
import { useStored } from "../lib/store"

export default function Dashboard({ onOpen }) {
  const [scores] = useStored("golf.scores", [])
  const [practice] = useStored("golf.practice", [])

  return (
    <main className="dash">
      <div className="entry-card card--span8" style={{ gridColumn: "span 8" }}>
        <h3>Swing Analyzer</h3>
        <p>
          Upload a swing and see hips, shoulders, spine, hands, and a smooth
          clubhead tracer that stops at impact — plus an overhead view of the
          club path through the ball. Compare two swings side by side, or study
          the best players in the world.
        </p>
        <button onClick={() => onOpen("analyzer")}>Enter analyzer</button>
      </div>

      <div className="entry-card entry-card--coach" style={{ gridColumn: "span 4" }}>
        <h3>Swing Coach</h3>
        <p>
          Reads your most recent swing, flags what to work on, and points you
          at drills for the parts of your game giving you trouble.
        </p>
        <button onClick={() => onOpen("coach")}>Get coached</button>
      </div>

      <section className="card card--span4">
        <h2 className="card__title">Your Bag</h2>
        <YourBag />
      </section>

      <section className="card card--span4">
        <h2 className="card__title">Recent Scores</h2>
        <Scores />
      </section>

      <section className="card card--span4">
        <h2 className="card__title">Conditions</h2>
        <Weather />
      </section>

      <section className="card card--span4">
        <h2 className="card__title">Practice &amp; Play</h2>
        <PracticeLog />
      </section>

      <section className="card card--span4">
        <h2 className="card__title">Season at a Glance</h2>
        <SeasonStats scores={scores} practice={practice} />
      </section>

      <section className="card card--span4">
        <h2 className="card__title">Notes to Self</h2>
        <Notes />
      </section>
    </main>
  )
}
