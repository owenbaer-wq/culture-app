import { useMemo, useState } from 'react'
import { useContent } from '../app'
import { answer, getKV, setKV } from '../srs/store'
import { dayNumber, shuffle } from '../util'
import { Rating } from 'ts-fsrs'
import { shareText } from '../ui/share'

const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)']

export default function Connections() {
  const content = useContent()
  const puzzles = content.connections
  const solved = getKV<Record<string, number>>('connSolved', {})
  const dailyIdx = dayNumber() % Math.max(1, puzzles.length)
  const [pi, setPi] = useState(dailyIdx)
  const p = puzzles[pi]
  const tiles = useMemo(() => (p ? shuffle(p.groups.flatMap((g, gi) => g.items.map((t) => ({ t, gi })))) : []), [p])
  const [sel, setSel] = useState<string[]>([])
  const [found, setFound] = useState<number[]>([])
  const [mistakes, setMistakes] = useState(0)
  const [msg, setMsg] = useState('')
  const [guesses, setGuesses] = useState<number[][]>([])
  if (!p) return <div className="center-card">No puzzles found.</div>
  const over = found.length === 4 || mistakes >= 4

  const toggle = (t: string) => {
    if (over) return
    setMsg('')
    setSel((s) => (s.includes(t) ? s.filter((x) => x !== t) : s.length < 4 ? [...s, t] : s))
  }
  const finishGroup = (gi: number, rating: number) => {
    answer(`gen:conn:${p.id}:${gi}`, { correct: rating !== Rating.Again, selfGrade: rating as any }, 'game:connections')
  }
  const submit = () => {
    const gis = sel.map((t) => tiles.find((x) => x.t === t)!.gi)
    setGuesses((g) => [...g, gis])
    const gi = gis[0]
    if (gis.every((x) => x === gi)) {
      const nf = [...found, gi]
      setFound(nf)
      setSel([])
      finishGroup(gi, mistakes === 0 ? Rating.Good : Rating.Hard)
      if (nf.length === 4) setKV('connSolved', { ...solved, [p.id]: mistakes })
    } else {
      const counts = gis.reduce<Record<number, number>>((a, x) => ((a[x] = (a[x] || 0) + 1), a), {})
      setMsg(Math.max(...Object.values(counts)) === 3 ? 'One away…' : 'Not a group')
      const m = mistakes + 1
      setMistakes(m)
      if (m >= 4) {
        p.groups.forEach((_, g) => !found.includes(g) && finishGroup(g, Rating.Again))
        setFound([...found, ...[0, 1, 2, 3].filter((g) => !found.includes(g))])
      }
    }
  }
  const nextPuzzle = () => {
    const unsolved = puzzles.map((_, i) => i).filter((i) => solved[puzzles[i].id] === undefined && i !== pi)
    setPi(unsolved.length ? unsolved[Math.floor(Math.random() * unsolved.length)] : Math.floor(Math.random() * puzzles.length))
    setSel([])
    setFound([])
    setMistakes(0)
    setMsg('')
    setGuesses([])
  }
  const grid = guesses.map((g) => g.map((x) => ['🟨', '🟩', '🟦', '🟪'][p.groups[x].difficulty - 1] || '⬜').join('')).join('\n')

  const remaining = tiles.filter((x) => !found.includes(x.gi))
  return (
    <div className="conn pad">
      <div className="muted small">
        {pi === dailyIdx ? "Today's puzzle" : 'Puzzle'} · Mistakes left: {'●'.repeat(Math.max(0, 4 - mistakes))}
        {'○'.repeat(Math.min(4, mistakes))}
      </div>
      {found.map((gi) => (
        <div key={gi} className="conn-group" style={{ background: COLORS[(p.groups[gi].difficulty || 1) - 1] }}>
          <div className="conn-label">{p.groups[gi].label}</div>
          <div className="conn-items">{p.groups[gi].items.join(', ')}</div>
        </div>
      ))}
      <div className="conn-grid">
        {remaining.map((x) => (
          <button key={x.t} className={'conn-tile' + (sel.includes(x.t) ? ' sel' : '')} onClick={() => toggle(x.t)}>
            {x.t}
          </button>
        ))}
      </div>
      {msg && <div className="conn-msg">{msg}</div>}
      {!over ? (
        <div className="row">
          <button className="btn ghost" onClick={() => setSel([])} disabled={!sel.length}>
            Clear
          </button>
          <button className="btn" onClick={submit} disabled={sel.length !== 4}>
            Submit
          </button>
        </div>
      ) : (
        <div className="center-col">
          <h3>{mistakes >= 4 ? 'Out of guesses' : mistakes === 0 ? 'Perfect!' : 'Solved!'}</h3>
          <div className="row">
            <button className="btn ghost" onClick={() => shareText(`Culture Connections\n${grid}`)}>
              Share
            </button>
            <button className="btn" onClick={nextPuzzle}>
              Another puzzle
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
