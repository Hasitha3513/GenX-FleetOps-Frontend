import { useState } from 'react'
import { useApp, Select, Input, Options, cash } from '../../components/ui'
import { availableAdvance, setAdvanceLimit } from '../../enterprise/payments'
import { day } from '../../domain'
import { record, records } from '../../enterprise/access'
import { documents, vehicleClasses } from '../../enterprise/clearance'

export function Rules() {
  const { db, actor, save } = useApp()
  const [type, select] = useState(vehicleClasses[0])
  const [owner, choose] = useState(db.owners[0]?.id || '')
  const limit = records(db, 'advanceLimit').find((x) => x.owner === owner)
  const policy = records(db, 'clearance').find((x) => x.vehicleClass === type)
  if (actor.role !== 'Administrator') return null
  return (
    <>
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
      <section className="card block">
        <h2>Owner advance limits</h2>
        <p className="muted">
          Monthly maximum per owner, in LKR. Advances are disabled until a positive limit is set. A
          settlement uses a separate approved statement.
        </p>
        {!db.owners.length ? (
          <p>Register a hire supplier first.</p>
        ) : (
          <form
            key={owner + limit?.id}
            onSubmit={(e) => {
              e.preventDefault()
              const value = String(new FormData(e.currentTarget).get('limit'))
              save((d) => {
                setAdvanceLimit(d, actor, owner, value)
              }, 'Advance limit updated')
            }}
          >
            <div className="checks">
              <label>
                Hire supplier
                <Select value={owner} label="Limit owner" onChange={(e) => choose(e.target.value)}>
                  <Options rows={db.owners} />
                </Select>
              </label>
              <Input
                type="number"
                name="limit"
                label="Monthly limit (LKR)"
                defaultValue={limit?.amount || 0}
              />
            </div>
            <p className="info">
              Available this month · {cash(availableAdvance(db, owner, day().slice(0, 7)))}
            </p>
            <button className="primary">Save advance limit</button>
          </form>
        )}
      </section>
    </>
  )
}
