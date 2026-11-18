import type { ReactNode } from 'react'
import { useNav } from '../app'

export default function Header({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const nav = useNav()
  return (
    <header className="hdr">
      <div className="hdr-l">
        {back && (
          <button className="back" onClick={nav.pop} aria-label="Back">
            ‹ Back
          </button>
        )}
      </div>
      <h1 className="hdr-t">{title}</h1>
      <div className="hdr-r">{right}</div>
    </header>
  )
}
