import { useState } from 'react'
import { Field, Select, Input, useApp } from '../../components/ui'
import { uid, type Db } from '../../domain'
import { setBranch, groups, pathOf, type Branch, type Group, available } from '../../enterprise/catalog'
import type { PlantType } from '../../enterprise/plants'
import '../../enterprise/categories.css'
import { Levels } from './Models'
export type Filter = { steps?: string[]; group: string; category: string; family: string }
export const blank: Filter = { group: '', category: '', family: '' }
export function selection(d: Db, t?: PlantType): Filter {
  if (!t) return blank
  const { category, family } = pathOf(d, t)
  return { group: t.group, category: category?.id || '', family: family?.id || '' }
}
export function matches(d: Db, t: PlantType, f: Filter) {
  return (
    (!f.group || t.group === f.group) &&
    (!f.category || pathOf(d, t).category?.id === f.category) &&
    (!f.family || f.family === t.family) &&
    (d.levels?.[f.family] || []).every((l, i) => !f.steps?.[i] || f.steps[i] === l.values[t.id])
  )
}
export function Cascade({
  value,
  onChange,
  required = false,
  active = false,
  locked = false,
  deep = false,
}: {
  value: Filter
  onChange: (x: Filter) => void
  required?: boolean
  active?: boolean
  locked?: boolean
  deep?: boolean
}) {
  const { db } = useApp()
  const nodes = db.categories!.filter((n) => !active || n.enabled)
  const select = (
    key: keyof Filter,
    label: string,
    options: { id: string; name: string; enabled?: boolean }[],
    disabled = false,
  ) => (
    <Field label={label}>
      <Select
        label={label}
        name={key}
        required={required}
        disabled={locked || disabled}
        value={value[key]}
        onChange={(e) => {
          const id = e.target.value
          onChange(
            key === 'group'
              ? { ...blank, group: id }
              : key === 'category'
                ? { ...value, category: id, family: '', steps: [] }
                : { ...value, family: id, steps: [] },
          )
        }}
      >
        <option value="">
          {required ? 'Choose' : 'All'} {label.toLowerCase()}
        </option>
        {options.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
            {n.enabled === false ? ' · Paused' : ''}
          </option>
        ))}
      </Select>
    </Field>
  )
  return (
    <>
      {select(
        'group',
        'Asset group',
        groups.map((id) => ({ id, name: id })),
      )}
      {select(
        'category',
        'Category',
        nodes.filter((n) => !n.parent && n.group === value.group),
        !value.group,
      )}
      {select(
        'family',
        'Family',
        nodes.filter((n) => n.parent && n.parent === value.category),
        !value.category,
      )}
      {deep &&
        (db.levels?.[value.family] || []).map((l, i) => {
          const options = Array.from(
            new Set(
              db
                .plantTypes!.filter(
                  (t) =>
                    matches(db, t, { ...value, steps: value.steps?.slice(0, i) }) &&
                    (!active || available(db, t)),
                )
                .map((t) => l.values[t.id]),
            ),
          )
          return (
            <Field key={i} label={l.label}>
              <Select
                label={l.label}
                required={required}
                disabled={locked || !!(i && !value.steps?.[i - 1])}
                value={value.steps?.[i] || ''}
                onChange={(e) =>
                  onChange({ ...value, steps: [...(value.steps || []).slice(0, i), e.target.value] })
                }
              >
                <option value="">
                  {required ? 'Choose' : 'All'} {l.label}
                </option>
                {options.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            </Field>
          )
        })}
    </>
  )
}
export function Categories({
  edit,
  create,
}: {
  edit: (id: string) => void
  create: (x: Filter) => void
}) {
  const { db, save } = useApp()
  const [f, change] = useState<Filter>({ ...blank, group: 'Vehicle' }),
    [mode, setMode] = useState(''),
    [q, search] = useState('')
  const list = db.categories!,
    category = list.find((n) => n.id === f.category),
    family = list.find((n) => n.id === f.family)
  const existing = mode === 'category' ? category : mode === 'family' ? family : undefined
  const child = mode === 'newFamily' || mode === 'family'
  const rows = db.plantTypes!.filter(
    (t) =>
      matches(db, t, f) &&
      [
        t.name,
        t.prefix,
        pathOf(db, t).category?.name,
        pathOf(db, t).family?.name,
        ...db
          .makes!.filter((b) => b.type === t.id)
          .flatMap((b) => b.models.map((m) => b.name + ' ' + m.name)),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  )
  return (
    <section id="catalog" className="card block">
      <h2>Vehicle & plant categories</h2>
      <div className="catalogActions">
        <button className="primary" onClick={() => document.getElementById('makes')?.scrollIntoView()}>
          Brands & models
        </button>
        <button
          className="outline"
          onClick={() => document.getElementById('patterns')?.scrollIntoView()}
        >
          Numbering patterns
        </button>
      </div>
      <p className="muted">
        Choose an asset group, category and family to explore types. Pausing a branch stops new
        registrations and keeps its records.
      </p>
      <div className="taxonomy">
        <Cascade
          value={f}
          onChange={(x) => {
            change(x)
            setMode('')
            search('')
          }}
        />
      </div>
      <div className="catalogActions">
        {f.group && (
          <button className="outline" onClick={() => setMode('newCategory')}>
            + Category
          </button>
        )}
        {category && (
          <>
            <button className="outline" onClick={() => setMode('category')}>
              Edit category
            </button>
            <button className="outline" onClick={() => setMode('newFamily')}>
              + Family
            </button>
          </>
        )}
        {family && (
          <button className="outline" onClick={() => setMode('family')}>
            Edit family
          </button>
        )}
        {family && (
          <button
            className="primary"
            onClick={() => {
              create(f)
              document.getElementById('patterns')?.scrollIntoView({ block: 'start' })
            }}
          >
            + Plant type
          </button>
        )}
      </div>
      {family && (
        <Levels
          key={
            family.id +
            JSON.stringify(db.levels![family.id]) +
            db
              .plantTypes!.filter((t) => t.family === family.id)
              .map((t) => t.id)
              .join(',')
          }
          family={family.id}
        />
      )}
      {mode && (
        <form
          className="catalogActions"
          key={mode}
          onSubmit={async (e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const item: Branch = {
              id: existing?.id || uid(),
              parent: child ? f.category : '',
              group: f.group as Group,
              name: String(data.get('branchName')),
              enabled: data.has('active'),
            }
            if (await save((d) => setBranch(d, item), 'Category saved')) {
              change(child ? { ...f, family: item.id } : { ...f, category: item.id, family: '' })
              setMode('')
              search('')
            }
          }}
        >
          <Input
            name="branchName"
            label={child ? 'Family name' : 'Category name'}
            maxLength={70}
            defaultValue={existing?.name}
          />
          <label>
            <input name="active" type="checkbox" defaultChecked={existing?.enabled ?? true} /> Active
          </label>
          <button className="primary">Save {child ? 'family' : 'category'}</button>
          <button type="button" className="outline" onClick={() => setMode('')}>
            Cancel
          </button>
        </form>
      )}
      <div className="catalogActions">
        <input
          aria-label="Search category types"
          type="search"
          placeholder="Type, prefix, brand or model"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <strong>
          {rows.length} of {db.plantTypes!.length} types
        </strong>
      </div>
      <div className="typeShelf">
        {rows.map((t) => {
          const { category, family } = pathOf(db, t)
          return (
            <button
              key={t.id}
              onClick={() => {
                edit(t.id)
                document.getElementById('makes')?.scrollIntoView({ block: 'start' })
              }}
            >
              <strong>{t.name}</strong>
              <b>{available(db, t) ? t.prefix : 'Paused'}</b>
              <small>
                {category?.name} › {family?.name}
              </small>
            </button>
          )
        })}
      </div>
      {!rows.length && <p>No matching types. Create a plant type in the numbering panel below.</p>}
    </section>
  )
}
