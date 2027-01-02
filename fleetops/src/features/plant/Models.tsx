import { useState } from 'react'
import { Field, Select, Input, csv, useApp } from '../../components/ui'
import { uid, type Vehicle } from '../../domain'
import { changeName, importModels, saveLevels, type Level } from '../../enterprise/makes'
import { pathOf } from '../../enterprise/catalog'

export type Choice = { brand: string; model: string }
export const none: Choice = { brand: '', model: '' }
export function ModelFields({
  type,
  value,
  change,
  asset,
  manage = false,
  report = false,
}: {
  type: string
  value: Choice
  change: (x: Choice) => void
  asset?: Vehicle
  manage?: boolean
  report?: boolean
}) {
  const { db } = useApp()
  const brands = db
    .makes!.filter((b) => b.type === type && (manage || report || b.enabled || b.id === asset?.brandId))
    .sort((a, b) => a.name.localeCompare(b.name))
  const models =
    brands
      .find((b) => b.id === value.brand)
      ?.models.filter((m) => manage || report || m.enabled || m.id === asset?.modelId)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) || []
  const legacy = asset && !asset.modelId
  const pick = (
    label: string,
    rows: typeof models,
    id: string,
    disabled: boolean,
    choose: (x: string) => void,
  ) => (
    <Field label={label}>
      <Select
        label={label}
        disabled={disabled}
        required={!manage && !report && (!legacy || !!value.brand)}
        value={id}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">
          {report ? 'All' : legacy && !value.brand ? 'Keep existing' : 'Select'} {label.toLowerCase()}
        </option>
        {rows.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
            {!x.enabled ? ' · Paused' : ''}
          </option>
        ))}
      </Select>
    </Field>
  )
  return (
    <>
      {pick('Brand', brands, value.brand, !type, (brand) => change({ brand, model: '' }))}
      {pick('Model', models, value.model, !value.brand, (model) => change({ ...value, model }))}
      {legacy && !value.brand && <small>Original record · {asset.model}</small>}
      {!report && !manage && type && (!brands.length || (value.brand && !models.length)) && (
        <small>Add a brand and model under Settings → Brands & models for this type.</small>
      )}
    </>
  )
}
export function ModelAdmin({ type, select }: { type: string; select: (x: string) => void }) {
  const { db, save } = useApp()
  const [text, setText] = useState(''),
    [result, notify] = useState('')
  const t = db.plantTypes!.find((t) => t.id === type)
  const rows = db.makes!.flatMap((b) =>
    b.models.map((m) => [db.plantTypes!.find((t) => t.id === b.type)!.prefix, b.name, m.name]),
  )
  return (
    <section id="makes" className="card block">
      <h2>Brands & models</h2>
      <p className="muted">
        {new Set(db.makes!.map((x) => x.name)).size} brand names · {rows.length} model links. Changes
        apply to the selected plant type and its linked records. Check starter examples against the
        equipment plate.
      </p>
      <Field label="Catalog plant type">
        <Select label="Catalog plant type" value={type} onChange={(e) => select(e.target.value)}>
          <option value="">Choose plant type</option>
          {[...db.plantTypes!]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.prefix}
              </option>
            ))}
        </Select>
      </Field>
      {t && (
        <>
          <p className="catalogTrail">
            {[
              t.group,
              pathOf(db, t).category?.name,
              pathOf(db, t).family?.name,
              ...(db.levels![t.family!] || []).map((l) => l.values[t.id]),
              t.name,
            ].join(' › ')}
          </p>
          <Editor type={type} key={type} />
          <button
            className="outline"
            onClick={() => document.getElementById('patterns')?.scrollIntoView()}
          >
            Edit {t.prefix} pattern
          </button>
        </>
      )}
      <details>
        <summary>Bulk model import & export</summary>
        <p>
          Use the current type prefix. Existing matches are skipped. CSV adds models without changing
          availability. Keep one record per line.
        </p>
        <textarea
          aria-label="Model CSV"
          rows={5}
          style={{ width: '100%' }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'prefix,brand,model\nTE,Komatsu,PC210LC-11'}
        />
        <div className="catalogActions">
          <input
            type="file"
            aria-label="Load model CSV"
            accept=".csv"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) setText(await f.text())
            }}
          />
          <button
            className="outline"
            onClick={() => csv('Brand models', [['prefix', 'brand', 'model'], ...rows])}
          >
            Export models
          </button>
          <button
            className="primary"
            onClick={async () => {
              let n = 0
              if (
                await save((d) => {
                  n = importModels(d, text)
                }, 'Model import complete')
              )
                notify(n + ' added · remaining matches skipped')
              else notify('No rows saved. Check CSV and prefixes.')
            }}
          >
            Import models
          </button>
        </div>
        <p role="status">{result}</p>
      </details>
    </section>
  )
}
function Editor({ type }: { type: string }) {
  const { db, save } = useApp()
  const [choice, choose] = useState(none),
    [action, set] = useState('')
  const brand = db.makes!.find((x) => x.id === choice.brand),
    model = brand?.models.find((x) => x.id === choice.model)
  const isModel = action.toLowerCase().endsWith('model'),
    old = action.startsWith('Edit') ? (isModel ? model : brand) : undefined
  return (
    <>
      <div className="taxonomy">
        <ModelFields
          manage
          type={type}
          value={choice}
          change={(v) => {
            choose(v)
            set('')
          }}
        />
      </div>
      <div className="catalogActions">
        {['+ Brand', ...(brand ? ['Edit brand', '+ Model'] : []), ...(model ? ['Edit model'] : [])].map(
          (x) => (
            <button className="outline" key={x} onClick={() => set(x)}>
              {x}
            </button>
          ),
        )}
      </div>
      {action && (
        <form
          key={action}
          className="catalogActions"
          onSubmit={async (e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget),
              id = old?.id || uid()
            if (
              await save(
                (d) =>
                  changeName(d, type, isModel ? choice.brand : '', {
                    id,
                    name: String(fd.get('entry')),
                    enabled: fd.has('enabled'),
                  }),
                'Catalog saved',
              )
            ) {
              choose(isModel ? { ...choice, model: id } : { brand: id, model: '' })
              set('')
            }
          }}
        >
          <Input label={isModel ? 'Model name' : 'Brand name'} name="entry" defaultValue={old?.name} />
          <label>
            <input type="checkbox" name="enabled" defaultChecked={old?.enabled ?? true} /> Active
          </label>
          <button className="primary">Save {isModel ? 'model' : 'brand'}</button>
          <button className="outline" type="button" onClick={() => set('')}>
            Cancel
          </button>
        </form>
      )}
    </>
  )
}
export function Levels({ family }: { family: string }) {
  const { db, save } = useApp(),
    types = db.plantTypes!.filter((t) => t.family === family)
  const [levels, update] = useState<Level[]>(db.levels![family] || [])
  if (!types.length) return null
  return (
    <details className="levelPanel">
      <summary>Manage levels between family and plant type</summary>
      <p>
        Add levels such as mobility or chassis. Give each type a value. Equal values group types
        together. Removing a level keeps the types and assets.
      </p>
      {levels.map((l, i) => (
        <section key={i}>
          <div className="catalogActions">
            <Input
              label={'Level ' + (i + 1)}
              value={l.label}
              onChange={(e) =>
                update(levels.map((x, j) => (j === i ? { ...l, label: e.target.value } : x)))
              }
            />
            {i > 0 && (
              <button
                className="outline"
                onClick={() => {
                  const a = levels.slice()
                  a.splice(i, 1)
                  a.splice(i - 1, 0, l)
                  update(a)
                }}
              >
                Move up
              </button>
            )}
            <button className="outline" onClick={() => update(levels.filter((_, j) => j !== i))}>
              Remove level
            </button>
          </div>
          <div className="taxonomy">
            {types.map((t) => (
              <Input
                key={t.id}
                label={t.name}
                value={l.values[t.id] || ''}
                onChange={(e) =>
                  update(
                    levels.map((x, j) =>
                      j === i ? { ...l, values: { ...l.values, [t.id]: e.target.value } } : x,
                    ),
                  )
                }
              />
            ))}
          </div>
        </section>
      ))}
      <div className="catalogActions">
        <button className="outline" onClick={() => update([...levels, { label: '', values: {} }])}>
          + Level
        </button>
        <button
          className="primary"
          onClick={() => save((d) => saveLevels(d, family, levels), 'Hierarchy saved')}
        >
          Save levels
        </button>
      </div>
    </details>
  )
}
