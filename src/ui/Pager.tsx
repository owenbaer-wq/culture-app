import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Full-screen vertical pager using CSS scroll-snap (native-feeling swipes on iOS).
 * Only slides near the current one are rendered.
 */
export default function Pager({
  count,
  render,
  onIndex,
  onNearEnd,
  keyFor,
}: {
  count: number
  render: (i: number, active: boolean) => ReactNode
  onIndex?: (i: number) => void
  onNearEnd?: () => void
  keyFor: (i: number) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [cur, setCur] = useState(0)
  const curRef = useRef(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const h = el.clientHeight || 1
        const i = Math.round(el.scrollTop / h)
        if (i !== curRef.current) {
          curRef.current = i
          setCur(i)
          onIndex?.(i)
        }
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [onIndex])

  useEffect(() => {
    if (count - cur < 5) onNearEnd?.()
  }, [cur, count, onNearEnd])

  return (
    <div className="pager" ref={ref}>
      {Array.from({ length: count }, (_, i) => (
        <section className="slide" key={keyFor(i)}>
          {Math.abs(i - cur) <= 2 ? render(i, i === cur) : null}
        </section>
      ))}
    </div>
  )
}

export function scrollPagerBy(el: HTMLElement | null, n = 1) {
  const p = el?.closest('.pager') as HTMLElement | null
  if (p) p.scrollBy({ top: p.clientHeight * n, behavior: 'smooth' })
}
