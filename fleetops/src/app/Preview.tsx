import { HashRouter } from 'react-router-dom'
import { App } from './App'
import { load } from '../services/storage/workspace'
import { launchPreview } from './router/preview'
const initial = load()
launchPreview(initial)
export function Preview() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App initial={initial} />
    </HashRouter>
  )
}
