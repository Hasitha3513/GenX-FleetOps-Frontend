import { useState } from 'react'
import { tr } from './lang'
import { post } from './workflow'
import { features } from './registry'
import { day, get, resubmit } from '../domain'
import { useApp, Input, Select, Field, VehicleOptions } from '../ui'
export function FieldTasks() {
  const { actor, db, save } = useApp()
  const [low, setLow] = useState(localStorage.getItem('low-data') === '1')
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={low}
          onChange={(e) => {
            setLow(e.target.checked)
            localStorage.setItem('low-data', e.target.checked ? '1' : '0')
          }}
        />{' '}
        {tr('Low data · smaller photos')}
      </label>
      {db.runs
        .filter((r) => r.state === 'Returned' && r.driver === actor.person)
        .map((r) => (
          <form
            key={r.id}
            className="card block"
            onSubmit={(ev) => {
              ev.preventDefault()
              const values = new FormData(ev.currentTarget)
              save(
                (d) => resubmit(d, r.id, Number(values.get('to')), String(values.get('note') || '')),
                tr('Correction sent for review'),
              )
            }}
          >
            <h3>
              {tr('Correct returned run')} · {get(db.vehicles, r.vehicle)?.assetLabel!} · {day(r.start)}
            </h3>
            <p>{r.reason}</p>
            <div className="checks">
              <Input
                label={tr('End reading') + ' · ' + r.unit}
                name="to"
                defaultValue={r.to}
                type="number"
              />
              <Input label={tr('Correction notes')} name="note" />
            </div>
            <button className="primary">{tr('Resubmit')}</button>
          </form>
        ))}
      <details>
        <summary>{tr('Shift inspection')}</summary>
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            const form = ev.currentTarget
            const fields = Object.fromEntries(new FormData(form)) as Record<string, string>
            if (
              save(
                (d) =>
                  post(
                    d,
                    features.find((f) => f.key === 'inspection')!,
                    { ...fields, driver: actor.person },
                    actor,
                  ),
                tr('Inspection saved'),
              )
            )
              form.reset()
          }}
        >
          <div className="checks">
            <Field label={tr('Vehicle')}>
              <Select name="vehicle" label={tr('Vehicle')} required>
                <option value="">{tr('Select vehicle')}</option>
                <VehicleOptions list={db.vehicles} />
              </Select>
            </Field>
            {Object.entries({
              phase: ['Pre-start', 'End'],
              brakes: ['Pass', 'Fail'],
              tyres: ['Pass', 'Fail'],
              lights: ['Pass', 'Fail'],
              leaks: ['Pass', 'Fail'],
              result: ['Pass', 'Advisory', 'Critical'],
            }).map(([label, opts]) => (
              <Field key={label} label={tr(label)}>
                <Select name={label} required label={tr(label)}>
                  <option value="">—</option>
                  {opts.map((x) => (
                    <option key={x} value={x}>
                      {tr(x)}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
            <Input name="findings" label={tr('Findings')} />
          </div>
          <button className="primary">{tr('Save inspection')}</button>
        </form>
      </details>
    </>
  )
}
