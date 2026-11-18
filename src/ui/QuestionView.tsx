import { useEffect, useMemo, useRef, useState } from 'react'
import { Rating, type Grade } from 'ts-fsrs'
import type { Card } from '../data/types'
import { useContent } from '../app'
import { answer, items, undoAnswer, type UndoToken } from '../srs/store'
import { flagUrl } from '../data/load'
import { norm, shuffle } from '../util'
import MiniMap from '../map/MiniMap'
import { isSovereign } from '../data/gen'

export type QMode = 'mcq' | 'typed' | 'reveal'

export function modeFor(card: Card): QMode {
  const it = items.get(card.id)
  const stab = it && it.card.reps > 0 ? it.card.stability : 0
  if (card.type !== 'question') return 'reveal'
  if (stab > 7 && card.typedPool) return 'typed'
  if (stab > 7 && !card.id.startsWith('gen:')) return 'reveal'
  return 'mcq'
}

interface Props {
  card: Card
  source: string
  mode?: QMode
  onAnswered?: (correct: boolean, rating: Grade) => void
  onUndo?: () => void
  onNext?: () => void
  nextLabel?: string
  /** Don't write to the scheduler (e.g. preview). */
  dryRun?: boolean
  compact?: boolean
}

export default function QuestionView({ card, source, mode: forced, onAnswered, onUndo, onNext, nextLabel = 'Next', dryRun, compact }: Props) {
  const content = useContent()
  const [mode, setMode] = useState<QMode>(() => forced || modeFor(card))
  const [picked, setPicked] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [typed, setTyped] = useState('')
  const [hint, setHint] = useState(false)
  const [undo, setUndo] = useState<UndoToken | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const start = useRef(Date.now())
  const options = useMemo(() => (card.optionImages ? card.options : shuffle(card.options)), [card])
  const answered = picked !== null

  useEffect(() => {
    start.current = Date.now()
  }, [card.id])

  const accepted = useMemo(() => new Set([card.answer, ...(card.accept || [])].map(norm)), [card])

  const commit = async (correct: boolean, selfGrade?: Grade) => {
    const ms = Date.now() - start.current
    if (dryRun) {
      onAnswered?.(correct, correct ? Rating.Good : Rating.Again)
      return
    }
    const r = await answer(card.id, { correct, ms, hint, selfGrade, lowWeight: card.lowWeight }, source)
    setUndo(r.undo)
    if (!correct) {
      setCanUndo(true)
      setTimeout(() => setCanUndo(false), 3000)
    }
    onAnswered?.(correct, r.rating)
  }

  const pick = (o: string) => {
    if (answered) return
    setPicked(o)
    commit(accepted.has(norm(o)))
  }

  const submitTyped = () => {
    if (answered || !typed.trim()) return
    const ok = accepted.has(norm(typed))
    setPicked(typed)
    commit(ok)
  }

  const selfGrade = (g: Grade) => {
    setPicked(g === Rating.Again ? '__forgot' : card.answer)
    commit(g !== Rating.Again, g)
  }

  const doUndo = async () => {
    if (!undo) return
    await undoAnswer(undo)
    setUndo(null)
    setCanUndo(false)
    setPicked(null)
    setRevealed(false)
    setTyped('')
    start.current = Date.now()
    onUndo?.()
  }

  const correct = answered && (mode === 'reveal' ? picked !== '__forgot' : accepted.has(norm(picked!)))

  // Typed-answer suggestions over a fixed list (research.md §1.5)
  const pool = useMemo(() => {
    if (card.typedPool === 'capitals') return [...new Set(content.countries.flatMap((c) => c.capitals || []))]
    if (card.typedPool === 'countries') return content.countries.filter(isSovereign).map((c) => c.name)
    return []
  }, [card.typedPool, content])
  const suggestions = useMemo(() => {
    const q = norm(typed)
    if (!q || answered) return []
    return pool.filter((p) => norm(p).startsWith(q)).slice(0, 4)
  }, [typed, pool, answered])

  // Wrong flag pick: show a side-by-side comparison (confusion pairs are gold, research.md §1.6)
  const confusion = useMemo(() => {
    if (!answered || correct || mode === 'reveal') return null
    if (!card.id.startsWith('gen:flag') && !card.id.startsWith('gen:map')) return null
    const a = content.byIso.get(content.nameToIso.get(card.answer.toLowerCase()) || '')
    const b = content.byIso.get(content.nameToIso.get(String(picked).toLowerCase()) || '')
    return a && b && a !== b ? [a, b] : null
  }, [answered, correct, card, picked, content, mode])

  const isFact = card.type !== 'question'
  const prompt = isFact ? card.title : card.question
  const [qMain, ...qRest] = prompt.split('\n\n')

  return (
    <div className={'qv' + (compact ? ' compact' : '')}>
      <div className="qv-kicker">
        {isFact ? 'Recall' : card.title && card.title !== 'Recall: ' + card.unit_title ? card.title : 'Recall'}
        {card.unit_title ? ` · ${card.unit_title}` : ''}
      </div>
      {card.image?.startsWith('map:') ? (
        <div className="qv-map">
          <MiniMap iso={card.image.slice(4)} size={190} />
        </div>
      ) : card.image ? (
        <img className="qv-flag" src={card.image} alt="Flag" />
      ) : null}
      <h2 className="qv-q">{isFact ? (card.unit_title ? `${card.unit_title}: ${qMain}` : qMain) : qMain}</h2>
      {isFact && !answered && <div className="muted">What's the fact? Say it in your head, then reveal.</div>}
      {qRest.length > 0 && <div className="qv-sub">{qRest.join('\n\n')}</div>}

      {mode === 'mcq' && (
        <div className={card.optionImages ? 'qv-opts img' : 'qv-opts'}>
          {options.map((o) => {
            const idx = card.options.indexOf(o)
            const isAns = accepted.has(norm(o))
            const cls = answered ? (isAns ? 'right' : o === picked ? 'wrong' : 'dim') : ''
            return (
              <button key={o} className={'opt ' + cls} onClick={() => pick(o)} disabled={answered}>
                {card.optionImages ? <img src={card.optionImages[idx]} alt={answered ? o : 'Flag option'} /> : o}
                {card.optionImages && answered && <span className="opt-cap">{o}</span>}
              </button>
            )
          })}
        </div>
      )}

      {mode === 'typed' && (
        <div className="qv-typed">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitTyped()
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type your answer"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              disabled={answered}
              enterKeyHint="done"
            />
          </form>
          {suggestions.length > 0 && (
            <div className="sugg">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setTyped(s)
                    setPicked(s)
                    commit(accepted.has(norm(s)))
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {!answered && (
            <div className="row">
              <button className="btn ghost" onClick={() => (setHint(true), setMode('mcq'))}>
                Show options
              </button>
              <button className="btn" onClick={submitTyped} disabled={!typed.trim()}>
                Check
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'reveal' && !revealed && (
        <button className="btn big" onClick={() => setRevealed(true)}>
          Think of it, then tap to reveal
        </button>
      )}
      {mode === 'reveal' && revealed && (
        <div className="qv-reveal">
          <div className="answer-box">{isFact ? card.body : card.answer}</div>
          {!answered ? (
            <div className="grade">
              <button className="g-again" onClick={() => selfGrade(Rating.Again)}>
                Forgot
              </button>
              <button className="g-hard" onClick={() => selfGrade(Rating.Hard)}>
                Hazy
              </button>
              <button className="g-good" onClick={() => selfGrade(Rating.Good)}>
                Knew it
              </button>
            </div>
          ) : null}
        </div>
      )}

      {answered && (
        <div className={'qv-feedback ' + (correct ? 'ok' : 'bad')}>
          <div className="fb-head">
            {mode === 'reveal' ? (correct ? 'Nice.' : 'It will come back sooner.') : correct ? 'Correct' : `Answer: ${card.answer}`}
          </div>
          {confusion && (
            <div className="confuse">
              {confusion.map((c) => (
                <figure key={c.iso2}>
                  <img src={flagUrl(c)} alt="" />
                  <figcaption>{c.name}</figcaption>
                </figure>
              ))}
            </div>
          )}
          {card.explanation && mode !== 'reveal' && <p>{card.explanation}</p>}
          {mode === 'reveal' && !isFact && card.explanation && <p>{card.explanation}</p>}
          {card.as_of && <p className="asof">As of {card.as_of}</p>}
          <div className="row">
            {canUndo && (
              <button className="btn ghost" onClick={doUndo}>
                I mis-tapped
              </button>
            )}
            {onNext && (
              <button className="btn" onClick={onNext}>
                {nextLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
