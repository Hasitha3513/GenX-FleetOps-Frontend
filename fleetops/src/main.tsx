import { createRoot } from 'react-dom/client'
import { environment } from './app/config/environment'
const root = createRoot(document.getElementById('root')!)
async function start() {
  const config = environment(import.meta.env)
  if (config.mode !== 'preview') throw Error('Live authentication and API contracts pending')
  if (new URLSearchParams(location.search).get('saas') === 'erp') {
    const { ERP } = await import('./app/saas/ERP')
    root.render(<ERP />)
    return
  }
  if (new URLSearchParams(location.search).has('saas')) {
    const { Console } = await import('./app/saas')
    root.render(<Console />)
    return
  }
  const { Preview } = await import('./app/Preview')
  root.render(<Preview />)
}
start().catch(() =>
  root.render(
    <main role="alert">
      FleetOps could not start. Check the workspace configuration and browser storage. Live access is not
      connected.
    </main>,
  ),
)
