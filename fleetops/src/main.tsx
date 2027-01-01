import './components/workspace.css'
import './suite.css'
import { createRoot } from 'react-dom/client'
import { environment } from './app/config/environment'
const root = createRoot(document.getElementById('root')!)
async function start() {
  const config = environment(import.meta.env)
  if (config.mode === 'live') {
    const { Live } = await import('./app/Live')
    root.render(<Live base={config.base} />)
    return
  }
  if (new URLSearchParams(location.search).get('saas') === 'erp') {
    const { ERP } = await import('./app/saas/ERP')
    root.render(<ERP />)
    return
  }
  if (new URLSearchParams(location.search).has('saas')) {
    const { Console, initializeDirectory } = await import('./app/saas')
    root.render(<Console directory={await initializeDirectory()} />)
    return
  }
  const { Preview } = await import('./app/Preview')
  root.render(<Preview />)
}
start().catch(() =>
  root.render(
    <main role="alert">
      GeneX FleetOps could not start. Check the workspace configuration and service settings.
    </main>,
  ),
)
