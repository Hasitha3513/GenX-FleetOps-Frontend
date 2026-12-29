import { useState } from 'react'
import { useApp, Select } from '../ui'
import { record, records } from './access'
import { documents, vehicleClasses } from './clearance'

export function Rules() {
  const { db, actor, save } = useApp()
  const [type, select] = useState(vehicleClasses[0])
  const policy = records(db, 'clearance').find((x) => x.vehicleClass === type)
  if (actor.role !== 'Administrator') return null
  return (
    <section className="card block">
      <h2>Dispatch requirements</h2>
      <p className="muted">
        Choose the documents and inspection needed for each vehicle type. Recorded expiries, critical
        defects and rest restrictions always apply.
      </p>
      <Select label="Policy vehicle type" value={type} onChange={(e) => select(e.target.value)}>
        {vehicleClasses.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </Select>
      <form
        key={type + policy?.id}
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          save((d) => {
            record(d, actor, 'clearance', {
              vehicleClass: type,
              ...Object.fromEntries(
                [...documents, 'prestart'].map((x) => [x, form.has(x) ? 'Yes' : 'No']),
              ),
            })
          }, type + ' requirements updated')
        }}
      >
        <div className="checks">
          {[...documents, 'prestart'].map((key) => (
            <label key={key}>
              <input name={key} defaultChecked={policy?.[key] === 'Yes'} type="checkbox" />
              {key === 'prestart' ? 'Daily pre-start check' : key.replaceAll('_', ' ')}
            </label>
          ))}
        </div>
        <button className="primary">Save requirements</button>
      </form>
    </section>
  )
}
