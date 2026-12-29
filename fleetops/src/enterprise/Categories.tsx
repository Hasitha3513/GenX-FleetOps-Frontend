import { useState } from 'react'
import { Field, Select, Input, useApp } from '../ui'
import { uid, type Db } from '../domain'
import { setBranch, groups, pathOf, type Branch, type Group, available } from './catalog'
import type { PlantType } from './plants'
import './categories.css'
export type Filter = { group: string; category: string; family: string }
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
    (!f.family || f.family === t.family)
  )
}
export function Cascade({
  value,
  onChange,
  required = false,
  active = false,
  locked = false,
}: {
  value: Filter
  onChange: (x: Filter) => void
  required?: boolean
  active?: boolean
  locked?: boolean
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
                ? { ...value, category: id, family: '' }
                : { ...value, family: id },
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
      [t.name, t.prefix, pathOf(db, t).category?.name, pathOf(db, t).family?.name]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  )
  return (
    <section id="catalog" className="card block">
      <h2>Vehicle & plant categories</h2>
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
      {mode && (
        <form
          className="catalogActions"
          key={mode}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const item: Branch = {
              id: existing?.id || uid(),
              parent: child ? f.category : '',
              group: f.group as Group,
              name: String(data.get('branchName')),
              enabled: data.has('active'),
            }
            if (save((d) => setBranch(d, item), 'Category saved')) {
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
          placeholder="Search type or prefix"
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
                document.getElementById('patterns')?.scrollIntoView({ block: 'start' })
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
