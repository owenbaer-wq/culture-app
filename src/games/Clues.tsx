import { useMemo, useRef, useState } from 'react'
import { Rating } from 'ts-fsrs'
import { useContent } from '../app'
import { countryClues, isSovereign, quizPool } from '../data/gen'
import { pickIds } from './pick'
import { answer } from '../srs/store'
import { flagUrl } from '../data/load'
import { norm } from '../util'

const ROUNDS = 5

export default function Clues() {
  const content = useContent()
  const [game, setGame] = useState(0)
  const targets = useMemo(
    () => pickIds(quizPool(content).filter((c) => countryClues(c).length >= 5).map((c) => `gen:clues:${c.iso2}`), ROUNDS).map((x) => x.split(':')[2]),
    [content, game],
  )
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(1)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<string[]>([])
  const [done, setDone] = useState<null | boolean>(null)
  const [score, setScore] = useState(0)
  const start = useRef(Date.now())
  const names = useMemo(() => content.countries.filter(isSovereign).map((c) => c.name), [content])

  const c = content.byIso.get(targets[i])
  const clues = c ? countryClues(c) : []
  const sugg = useMemo(() => {
    const q = norm(typed)
    return q ? names.filter((n) => norm(n).startsWith(q)).slice(0, 4) : []
  }, [typed, names])

  const finish = (ok: boolean) => {
    setDone(ok)
    const grade = !ok ? Rating.Again : shown <= 1 ? Rating.Easy : shown <= 3 ? Rating.Good : Rating.Hard
    answer(`gen:clues:${c!.iso2}`, { correct: ok, selfGrade: grade, ms: Date.now() - start.current }, 'game:clues')
    if (ok) setScore((s) => s + Math.max(1, 8 - shown))
  }
  const guess = (g: string) => {
    if (!c || done !== null) return
    setTyped('')
    if (norm(g) === norm(c.name) || (c.alt_names || []).some((a) => norm(a) === norm(g))) finish(true)
    else {
      setWrong((w) => [...w, g])
      if (shown >= clues.length) finish(false)
      else setShown((s) => s + 1)
    }
  }
  const next = () => {
    setI((x) => x + 1)
    setShown(1)
    setWrong([])
    setDone(null)
    start.current = Date.now()
  }

  if (!c)
    return (
      <div className="center-card">
        <div className="big-emoji">🕵️</div>
        <h2>{score} points</h2>
        <p>Fewer clues, more points.</p>
        <button
          className="btn"
          onClick={() => {
            setI(0)
            setScore(0)
            setGame((g) => g + 1)
          }}
        >
          Play again
        </button>
      </div>
    )

  return (
    <div className="clues pad">
      <div className="muted small">
        Round {i + 1} / {targets.length} · {score} points
      </div>
      <h2>Which country?</h2>
      <ol className="clue-list">
        {clues.slice(0, done !== null ? clues.length : shown).map((cl, k) => (
          <li key={k} className={k >= shown ? 'late' : ''}>
            {cl}
          </li>
        ))}
      </ol>
      {wrong.length > 0 && <div className="muted small">Not: {wrong.join(', ')}</div>}
      {done === null ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (sugg[0]) guess(sugg[0])
              else if (typed.trim()) guess(typed)
            }}
          >
            <input className="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type a country" autoCorrect="off" spellCheck={false} />
          </form>
          <div className="sugg">
            {sugg.map((s) => (
              <button key={s} onClick={() => guess(s)}>
                {s}
              </button>
            ))}
          </div>
          <div className="row">
            <button className="btn ghost" onClick={() => (shown >= clues.length ? finish(false) : setShown((s) => s + 1))}>
              {shown >= clues.length ? 'Give up' : 'Next clue'}
            </button>
          </div>
        </>
      ) : (
        <div className={'qv-feedback ' + (done ? 'ok' : 'bad')}>
          <div className="fb-head">
            <img className="inline-flag" src={flagUrl(c)} alt="" /> {done ? `Yes, ${c.name}!` : `It was ${c.name}.`}
          </div>
          <button className="btn" onClick={next}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}
