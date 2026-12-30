import { useState } from 'react'
import { available, features, requires, sections } from './modes'
import type { Plan } from './model'
import './modes.css'
export function FeaturePicker({ plan, active }: { plan: Plan; active?: string[] }) {
  const all = available(plan)
  const [keys, set] = useState(active ?? all.filter((k) => k !== 'customers'))
  function toggle(k: string, on: boolean) {
    const next = new Set(keys)
    function add(x: string) {
      next.add(x)
      requires[x]?.forEach(add)
    }
    function remove(x: string) {
      next.delete(x)
      for (const s of next) if (requires[s]?.includes(x)) remove(s)
    }
    if (on) add(k)
    else remove(k)
    set([...next])
  }
  return (
    <section className="erpChoice">
      <div className="featureSummary">
        <div>
          <strong>GeneX FleetOps ERP</strong>
          <small aria-live="polite">
            {keys.length} of {all.length} features enabled
          </small>
        </div>
        <button type="button" onClick={() => set(all)}>
          Select all
        </button>
        <button type="button" onClick={() => set(['plants'])}>
          Clear optional
        </button>
      </div>
      <p>
        Choose what this company can use. Required features update automatically. Staff roles can
        restrict access further.
      </p>
      {plan.modules.map((k) => (
        <div key={k}>
          <h3>{k}</h3>
          <div className="modeModules">
            {sections[k].map((x) => (
              <label key={x}>
                <input
                  type="checkbox"
                  checked={keys.includes(x)}
                  disabled={x === 'plants' || requires[x]?.some((y) => !all.includes(y))}
                  onChange={(e) => toggle(x, e.target.checked)}
                />
                <span>
                  {features[x]}
                  {x === 'plants' ? (
                    <small>Required</small>
                  ) : (
                    requires[x] && (
                      <small>Requires {requires[x].map((y) => features[y]).join(', ')}</small>
                    )
                  )}
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
      <input type="hidden" name="visibleModules" value={keys.join(',')} />
    </section>
  )
}
