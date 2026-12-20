import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Content } from './data/types'
import type { GameOpts } from './games/scope'
import { getVersion, subscribe } from './srs/store'

export const ContentCtx = createContext<Content | null>(null)
export const useContent = () => useContext(ContentCtx)!

/** Re-render when progress changes. */
export const useProgress = () => useSyncExternalStore(subscribe, getVersion)

/** Re-render every minute and when the app comes back to the foreground (iOS shows a stale screenshot). */
export function useClock(ms = 60000) {
  const [t, setT] = useState(Date.now())
  useEffect(() => {
    const tick = () => setT(Date.now())
    const id = setInterval(tick, ms)
    const vis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [ms])
  return t
}

export type Tab = 'feed' | 'courses' | 'review' | 'games' | 'progress'
export type Route =
  | { name: 'course'; id: string }
  | { name: 'unit'; key: string }
  | { name: 'country'; iso: string }
  | { name: 'game'; id: string; region?: string; iso?: string; opts?: GameOpts }
  | { name: 'gamesetup'; id: string }
  | { name: 'reading'; key: string; then?: boolean }
  | { name: 'settings' }
  | { name: 'install' }

interface Nav {
  tab: Tab
  setTab: (t: Tab) => void
  stack: Route[]
  push: (r: Route) => void
  /** swap the top screen for another (no extra back step) */
  replace: (r: Route) => void
  pop: () => void
}
const NavCtx = createContext<Nav | null>(null)
export const useNav = () => useContext(NavCtx)!

export function NavProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('feed')
  const [stack, setStack] = useState<Route[]>([])

  useEffect(() => {
    // Let the iOS back-swipe / browser back close the top screen.
    if (!history.state || typeof history.state.d !== 'number') history.replaceState({ d: 0 }, '')
    const onPop = () => setStack((s) => s.slice(0, Math.max(0, history.state?.d ?? 0)))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const push = useCallback((r: Route) => {
    setStack((s) => {
      history.pushState({ d: s.length + 1 }, '')
      return [...s, r]
    })
  }, [])
  const replace = useCallback((r: Route) => {
    setStack((s) => [...s.slice(0, -1), r])
  }, [])
  const pop = useCallback(() => {
    history.back()
  }, [])
  const setTab = useCallback((t: Tab) => {
    setTabState(t)
    setStack((s) => {
      if (s.length) history.go(-s.length)
      return s
    })
  }, [])
  return <NavCtx.Provider value={{ tab, setTab, stack, push, replace, pop }}>{children}</NavCtx.Provider>
}
