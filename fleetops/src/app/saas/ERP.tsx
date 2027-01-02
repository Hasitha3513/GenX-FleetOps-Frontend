import { HashRouter } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { openERP } from '../../features/saas'
import { App } from '../App'
export function ERP() {
  const [ready, set] = useState<Awaited<ReturnType<typeof openERP>>>(),
    [error, fail] = useState('')
  useEffect(() => {
    openERP()
      .then((r) => {
        if (!location.hash) history.replaceState(null, '', '#' + r.start)
        set(r)
      })
      .catch((e) => fail(e.message))
  }, [])
  useEffect(() => {
    if (!ready) return
    const guard = () => {
      if (!ready.valid()) fail('Company settings changed or session expired. Reopen your workspace.')
    }
    const timer = setInterval(guard, 5000)
    window.addEventListener('storage', guard)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', guard)
    }
  }, [ready])
  if (error)
    return (
      <main>
        <h1>GeneX FleetOps</h1>
        <p role="alert">{error}</p>
        <a href="?saas=1">Return to GeneX FleetOps</a>
      </main>
    )
  if (!ready) return <main role="status">Opening company workspace…</main>
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App initial={ready.initial} tenant={ready} />
    </HashRouter>
  )
}
