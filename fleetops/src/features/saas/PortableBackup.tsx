import { useState, useEffect } from 'react'
import { Download, FolderOpen, ShieldCheck } from 'lucide-react'
import { exportStamp } from '../../services/storage/tenants'
import { capture, seal, unseal, restoreFile, ownerGuard, fingerprint, type Archive } from './portable'
import { type Company, type Platform, check } from './model'
import { principal } from './company'
import { loadTenant } from './tenant'
import './portable.css'

const when = (time: string) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
function counts(a: Archive) {
  const db = a.live.db
  return [
    db.vehicles.length + ' plant',
    db.projects.length + ' projects',
    db.runs.length + ' runs',
    db.jobs.length + ' jobs',
    db.fuel.length + ' fuel entries',
    db.moves.length + ' stock movements',
    (db.hr?.people.length || 0) + ' employees',
    a.company.members.length + ' logins',
  ].join(' · ')
}
export function PortableBackup({ c, data }: { c: Company; data: Platform }) {
  const code = c.code.toUpperCase()
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(''),
    [message, note] = useState('')
  const [status, setStatus] = useState('Checking records…')
  const [preview, show] = useState<{ a: Archive; local: Archive } | null>(null)
  const [complete, finish] = useState(false)
  async function current() {
    ownerGuard(data, c)
    const a = capture(data, c, await loadTenant(c))
    ownerGuard(data, c)
    return a
  }
  async function refresh() {
    const mark = exportStamp(c.id)
    if (!mark) return setStatus('No file exported from this browser yet.')
    const changed = mark.fingerprint !== (await fingerprint(await current()))
    setStatus(
      (changed
        ? 'Changes since last backup · '
        : mark.verified
          ? 'Current file verified · '
          : 'Download requested · ') + when(mark.time),
    )
  }
  useEffect(() => {
    refresh().catch((e) => fail(e.message))
  }, [c])
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    fail('')
    note('')
    try {
      await action()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (complete)
    return (
      <article className="portable">
        <h2>Restore complete</h2>
        <p>
          Sign in as <strong>{preview && principal(preview.a.company)}</strong> with the company password
          in use when this file was created.
        </p>
        <a href="?saas=1">Return to sign in</a>
      </article>
    )
  return (
    <article className="portable">
      <header>
        <ShieldCheck size={28} />
        <div>
          <h2>Portable backup · {code}</h2>
          <span>{status}</span>
        </div>
      </header>
      <p>
        Save a file outside the browser after every work session and before clearing site data. Only
        records included in a saved file can be recovered.
      </p>
      <p>
        Includes this company’s ERP records, profile, staff accounts, permissions and activity. Keep the
        backup password separately. It cannot be recovered.
      </p>
      <div className="backupGrid">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget,
              fields = new FormData(form)
            void run(async () => {
              const pass = String(fields.get('pass'))
              check(pass === fields.get('confirm'), 'Backup passwords do not match.')
              const a = await current()
              const bytes = await seal(a, pass)
              const digest = await fingerprint(a)
              ownerGuard(data, c)
              const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
              const link = document.createElement('a')
              link.href = url
              link.download =
                'GeneX-FleetOps-' + code + '-' + a.created.replace(/[:.]/g, '-') + '.fleetops'
              document.body.appendChild(link)
              link.click()
              link.remove()
              setTimeout(() => URL.revokeObjectURL(url), 60000)
              form.reset()
              exportStamp(c.id, { time: a.created, fingerprint: digest, verified: false })
              note(
                'Check Downloads for the .fleetops file. Open it under Check & restore to verify it before clearing browser data.',
              )
              await refresh()
            })
          }}
        >
          <h3>
            <Download size={18} />
            Save a backup
          </h3>
          <label>
            New backup password
            <input
              disabled={busy}
              type="password"
              required
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
              name="pass"
              placeholder="At least 12 characters"
            />
          </label>
          <label>
            Confirm backup password
            <input
              disabled={busy}
              type="password"
              required
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
              name="confirm"
            />
          </label>
          <button className="saPrimary" disabled={busy}>
            Download encrypted backup
          </button>
        </form>
        <form
          onChange={() => {
            show(null)
            fail('')
            note('')
          }}
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget,
              fields = new FormData(form)
            void run(async () => {
              show(null)
              const file = fields.get('file') as File
              check(file.size > 0 && file.size <= 256 * 1024 * 1024, 'Choose a file up to 256 MB.')
              const a = await unseal(
                new Uint8Array(await file.arrayBuffer()),
                String(fields.get('pass')),
                c.code,
              )
              const local = await current()
              const digest = await fingerprint(a)
              if (digest === (await fingerprint(local))) {
                exportStamp(c.id, { time: a.created, fingerprint: digest, verified: true })
                note('File verified. It matches all current records. No restore is needed.')
                await refresh()
              } else show({ a, local })
              form.reset()
            })
          }}
        >
          <h3>
            <FolderOpen size={18} />
            Check &amp; restore
          </h3>
          <label>
            Backup file
            <input
              type="file"
              name="file"
              disabled={busy}
              required
              accept=".fleetops,application/octet-stream"
            />
          </label>
          <label>
            Backup password
            <input type="password" required name="pass" disabled={busy} autoComplete="off" />
          </label>
          <button disabled={busy}>Check file</button>
        </form>
      </div>
      {preview && (
        <form
          className="backupPreview"
          onSubmit={(e) => {
            e.preventDefault()
            const confirmation = new FormData(e.currentTarget).get('code')
            void run(async () => {
              check(confirmation === code, 'Type ' + code + ' to confirm.')
              await restoreFile(data, c, preview.a, preview.local.live.revision)
              finish(true)
              location.replace('?saas=1&company=' + code + '&restored=1')
            })
          }}
        >
          <h3>
            Verified file · {preview.a.company.name} · {when(preview.a.created)}
          </h3>
          <p>
            <b>In this browser</b> · {counts(preview.local)}
          </p>
          <p>
            <b>In backup</b> · {counts(preview.a)}
          </p>
          <p>
            Restoring replaces this company’s records and login settings. Save the current data first if
            you need it. Close other GeneX FleetOps tabs before restoring.
          </p>
          <p>
            After restore, use <strong>{principal(preview.a.company)}</strong> and its original login
            password. The backup password only opens the file.
          </p>
          <label>
            Type {code} to replace this company
            <input name="code" autoComplete="off" required disabled={busy} />
          </label>
          <button type="submit" disabled={busy} className="saPrimary">
            Restore backup
          </button>
          <button type="button" disabled={busy} onClick={() => show(null)}>
            Cancel
          </button>
        </form>
      )}
      {busy && <p role="status">Processing locally…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </article>
  )
}
