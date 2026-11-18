import { useRef, useState } from 'react'
import { useContent, useNav, useProgress } from '../app'
import Header from '../ui/Header'
import { exportProgress, getKV, getSettings, importProgress, items, resetProgress, saveSettings } from '../srs/store'
import { toast } from '../ui/share'
import { todayKey } from '../util'

export default function Settings() {
  const content = useContent()
  const nav = useNav()
  useProgress()
  const s = getSettings()
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const lastBackup = getKV<number>('lastBackup', 0)
  const checkCount = [...content.cards.values()].filter((c) => c.confidence === 'check').length

  const backup = async () => {
    const blob = await exportProgress()
    const name = `culture-backup-${todayKey()}.json`
    const file = new File([blob], name, { type: 'application/json' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Culture backup' })
        toast('Backup ready')
        return
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    toast('Backup downloaded')
  }

  const restore = async (f: File) => {
    try {
      await importProgress(await f.text())
      toast('Progress restored')
    } catch (e) {
      toast((e as Error).message || 'Could not read that file')
    }
  }

  return (
    <div className="screen">
      <Header title="Settings" />
      <div className="screen-body pad">
        <div className="list-head">Backup</div>
        <div className="card-box">
          <p className="small">
            Your progress lives only on this phone. Save a backup to Files (iCloud Drive) now and then.
            {lastBackup ? ` Last backup: ${new Date(lastBackup).toLocaleDateString()}.` : ' No backup yet.'}
          </p>
          <div className="row wrap">
            <button className="btn" onClick={backup}>
              Back up progress
            </button>
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>
              Restore from file
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) restore(f)
              e.target.value = ''
            }}
          />
        </div>

        <div className="list-head">Learning</div>
        <div className="card-box">
          <label className="set-row">
            <span>
              New cards per day
              <small>A gentle daily goal; the feed never stops.</small>
            </span>
            <select value={s.newPerDay} onChange={(e) => saveSettings({ newPerDay: Number(e.target.value) })}>
              {[10, 20, 30, 50, 100, 0].map((n) => (
                <option key={n} value={n}>
                  {n || 'No goal'}
                </option>
              ))}
            </select>
          </label>
          <label className="set-row">
            <span>
              Show cards marked “check”
              <small>{checkCount} cards the research flagged as less certain.</small>
            </span>
            <input type="checkbox" className="toggle" checked={s.showCheck} onChange={(e) => saveSettings({ showCheck: e.target.checked })} />
          </label>
          <label className="set-row">
            <span>Appearance</span>
            <select value={s.theme} onChange={(e) => saveSettings({ theme: e.target.value as any })}>
              <option value="system">Match iPhone</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </label>
        </div>

        <div className="list-head">App</div>
        <div className="card-box">
          <button className="list-row" onClick={() => nav.push({ name: 'install' })}>
            How to install on iPhone
          </button>
          <div className="small muted">
            {items.size} cards in your progress · content version {content.version} · {content.cards.size} lesson cards, {content.countries.length} countries,{' '}
            {content.cities.length} cities, {content.timeline.length} events, {content.connections.length} puzzles
          </div>
        </div>

        <div className="list-head">Danger zone</div>
        <div className="card-box">
          {!confirmReset ? (
            <button className="btn danger" onClick={() => setConfirmReset(true)}>
              Reset all progress
            </button>
          ) : (
            <div>
              <p className="small">This deletes every review, your streak and stats on this phone. Back up first if you might want them.</p>
              <div className="row">
                <button
                  className="btn danger"
                  onClick={async () => {
                    await resetProgress()
                    setConfirmReset(false)
                    toast('Progress reset')
                  }}
                >
                  Yes, delete everything
                </button>
                <button className="btn ghost" onClick={() => setConfirmReset(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function InstallScreen() {
  return (
    <div className="screen">
      <Header title="Install" />
      <div className="screen-body pad">
        <InstallSteps />
      </div>
    </div>
  )
}

export function InstallSteps() {
  return (
    <div className="install">
      <h2>Add Culture to your Home Screen</h2>
      <p>It then opens full-screen like a normal app, works offline, and keeps your progress safely.</p>
      <ol>
        <li>
          Open this page in <b>Safari</b>.
        </li>
        <li>
          Tap the <b>Share</b> button (the square with an arrow pointing up) at the bottom of the screen.
        </li>
        <li>
          Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.
        </li>
        <li>Open Culture from the new icon on your Home Screen.</li>
      </ol>
      <p className="muted small">
        Progress made here in Safari does not carry over to the Home Screen app (iPhone keeps them separate), so install it before you start. Deleting the icon deletes
        the progress too, so use Settings → Back up progress now and then.
      </p>
    </div>
  )
}
