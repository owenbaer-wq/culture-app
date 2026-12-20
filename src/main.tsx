import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import './styles.css'
import { ContentCtx, NavProvider, useClock, useNav, useProgress, type Tab } from './app'
import { loadContent, errors } from './data/load'
import type { Content } from './data/types'
import { dueItems, getKV, getSettings, initStore, setKV } from './srs/store'
import Feed from './screens/Feed'
import { Courses, CourseScreen, UnitPlayer } from './screens/Courses'
import ReadingScreen from './screens/Reading'
import Review from './screens/Review'
import { Games, GameScreen, GameSetup } from './screens/Games'
import Progress from './screens/Progress'
import CountryScreen from './screens/Country'
import Settings, { InstallScreen, InstallSteps } from './screens/Settings'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'feed', label: 'Feed', icon: 'M4 5h16M4 12h16M4 19h10' },
  { id: 'courses', label: 'Courses', icon: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5' },
  { id: 'review', label: 'Review', icon: 'M12 3a9 9 0 1 0 9 9M12 7v5l3 3M21 3v6h-6' },
  { id: 'games', label: 'Games', icon: 'M6 9h4M8 7v4M15 10h.01M18 8h.01M7 4h10a5 5 0 0 1 5 5v3a4 4 0 0 1-7 2.6L14 13h-4l-1 1.6A4 4 0 0 1 2 12V9a5 5 0 0 1 5-5z' },
  { id: 'progress', label: 'Progress', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z' },
]

function Shell() {
  const nav = useNav()
  useProgress()
  const now = useClock()
  const due = dueItems(now).length
  const top = nav.stack[nav.stack.length - 1]

  useEffect(() => {
    const t = getSettings().theme
    document.documentElement.dataset.theme = t === 'system' ? '' : t
  })

  let screen
  if (top) {
    if (top.name === 'course') screen = <CourseScreen id={top.id} />
    else if (top.name === 'unit') screen = <UnitPlayer unitKey={top.key} />
    else if (top.name === 'country') screen = <CountryScreen iso={top.iso} />
    else if (top.name === 'game') screen = <GameScreen id={top.id} region={top.region} iso={top.iso} opts={top.opts} />
    else if (top.name === 'gamesetup') screen = <GameSetup id={top.id} />
    else if (top.name === 'reading') screen = <ReadingScreen unitKey={top.key} then={top.then} />
    else if (top.name === 'settings') screen = <Settings />
    else if (top.name === 'install') screen = <InstallScreen />
  }
  return (
    <div className="shell">
      <main className="main">
        {/* keep the feed mounted so its position survives tab switches */}
        <div className={"tabpane" + (top || nav.tab !== "feed" ? " off" : "")}>
          <Feed />
        </div>
        {!top && nav.tab === 'courses' && <Courses />}
        {!top && nav.tab === 'review' && <Review />}
        {!top && nav.tab === 'games' && <Games />}
        {!top && nav.tab === 'progress' && <Progress />}
        {top && (
          <div className="stack-screen" key={nav.stack.length}>
            {screen}
          </div>
        )}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={nav.tab === t.id && !top ? 'on' : ''} onClick={() => nav.setTab(t.id)} aria-label={t.label}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={t.icon} />
            </svg>
            <span>{t.label}</span>
            {t.id === 'review' && due > 0 && <b className="badge">{due > 99 ? '99+' : due}</b>}
          </button>
        ))}
      </nav>
      <BackupNag />
    </div>
  )
}

function BackupNag() {
  useProgress()
  const last = getKV<number>('lastBackup', 0)
  const firstUse = getKV<number>('firstUse', 0)
  const snoozed = getKV<number>('backupSnooze', 0)
  const ref = Math.max(last, firstUse, snoozed)
  const nav = useNav()
  if (!firstUse || Date.now() - ref < 7 * 86400000) return null
  return (
    <div className="nag">
      <span>{last ? `Last backup ${Math.floor((Date.now() - last) / 86400000)} days ago.` : 'You have not backed up your progress yet.'}</span>
      <button className="btn small" onClick={() => nav.push({ name: 'settings' })}>
        Back up
      </button>
      <button className="icon-btn" aria-label="Later" onClick={() => setKV('backupSnooze', Date.now())}>
        ✕
      </button>
    </div>
  )
}

function Toasts() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: any
    const on = (e: Event) => {
      setMsg((e as CustomEvent).detail)
      clearTimeout(t)
      t = setTimeout(() => setMsg(null), 2500)
    }
    window.addEventListener('toast', on)
    return () => window.removeEventListener('toast', on)
  }, [])
  return msg ? <div className="toast">{msg}</div> : null
}

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = (navigator as any).standalone === true || matchMedia('(display-mode: standalone)').matches

function Root() {
  const [content, setContent] = useState<Content | null>(null)
  const [progress, setProgress] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [skipInstall, setSkipInstall] = useState(() => !isIOS || standalone || sessionStorage.getItem('skipInstall') === '1')
  const [update, setUpdate] = useState<null | (() => void)>(null)

  useEffect(() => {
    Promise.all([loadContent(setProgress), initStore()])
      .then(([c]) => {
        setContent(c)
        if (!getKV('firstUse', 0)) setKV('firstUse', Date.now())
        if (errors.length) console.warn('Some data files failed to load', errors)
      })
      .catch((e) => setErr(String(e)))
    const upd = registerSW({
      onNeedRefresh: () => setUpdate(() => () => upd(true)),
    })
  }, [])

  if (err)
    return (
      <div className="splash">
        <h2>Couldn't load</h2>
        <p className="muted">{err}</p>
        <button className="btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    )
  if (!content)
    return (
      <div className="splash">
        <div className="logo">◐</div>
        <div className="bar">
          <div style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
    )
  if (!skipInstall)
    return (
      <div className="splash install-gate">
        <InstallSteps />
        <button
          className="btn ghost"
          onClick={() => {
            sessionStorage.setItem('skipInstall', '1')
            setSkipInstall(true)
          }}
        >
          Continue in Safari for now
        </button>
      </div>
    )
  return (
    <ContentCtx.Provider value={content}>
      <NavProvider>
        <Shell />
        <Toasts />
        {update && (
          <div className="update-banner">
            A new version is ready.
            <button className="btn small" onClick={update}>
              Update
            </button>
          </div>
        )}
      </NavProvider>
    </ContentCtx.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
