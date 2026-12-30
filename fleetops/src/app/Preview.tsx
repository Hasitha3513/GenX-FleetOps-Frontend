import { HashRouter } from 'react-router-dom'
import { App } from './App'
import { load } from '../services/storage/workspace'
import { launchPreview } from './router/preview'
const initial = load()
launchPreview(initial)
export function Preview() {
  return (
    <HashRouter>
      <App initial={initial} />
    </HashRouter>
  )
}
