import { useState } from 'react'
import { get, uid, status } from '../domain'
import { Heading, Input, Field, Select, Table, SearchBox, Export, csv, useApp, hit } from '../ui'
import { configure, numberFor, type PlantType } from './plants'
import { vehicleClasses } from './clearance'
import { Categories, Cascade, blank, matches, selection } from './Categories'
import { pathOf, available } from './catalog'
export function Patterns() {
  const { db, save } = useApp()
  const [id, setId] = useState('')
  const [filter, change] = useState(blank)
  const select = (id: string) => {
    setId(id)
    change(
      selection(
        db,
        db.plantTypes!.find((t) => t.id === id),
      ),
    )
  }
  const types = db.plantTypes!,
    t = types.find((x) => x.id === id)
  return (
    <>
      <Categories
        edit={select}
        create={(x) => {
          setId('')
          change(x)
        }}
      />
      <section className="card block" id="patterns">
        <h2>Plant types & numbering patterns</h2>
        <p className="muted">
          Each type has a unique prefix and its own sequence. Changes apply to future registrations only.
          Pausing a type stops new registrations.
        </p>
        <Select label="Manage plant type" value={id} onChange={(e) => select(e.target.value)}>
          <option value="">+ New plant type</option>
          {types.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name} · {numberFor(x)}
              {available(db, x) ? '' : ' · Paused'}
            </option>
          ))}
        </Select>
        <form
          key={id + (t?.next || 0)}
          onSubmit={(ev) => {
            ev.preventDefault()
            const values = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>
            const key = id || uid()
            if (
              save(
                (d) =>
                  configure(d, {
                    id: key,
                    name: values.name,
                    group: values.group as PlantType['group'],
                    img: +values.img,
                    prefix: values.prefix,
                    digits: +values.digits,
                    next: +values.next,
                    enabled: !!values.enabled,
                    family: filter.family,
                  }),
                'Plant type saved',
              )
            )
              setId(key)
          }}
        >
          <div className="checks">
            <Input label="Type name" name="name" defaultValue={t?.name} />
            <Cascade value={filter} onChange={change} required />
            <Field label="Inspection class">
              <Select name="img" label="Inspection class" defaultValue={t?.img ?? 9}>
                {vehicleClasses.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </Select>
            </Field>
            <Input label="Prefix" name="prefix" maxLength={8} defaultValue={t?.prefix} />
            <Input
              type="number"
              label="Minimum digits"
              name="digits"
              step="1"
              min="1"
              max="8"
              defaultValue={t?.digits || 3}
            />
            <Input
              type="number"
              label="Next sequence"
              name="next"
              step="1"
              min={t?.next || 1}
              defaultValue={t?.next || 1}
            />
            <label>
              <input type="checkbox" name="enabled" defaultChecked={t?.enabled ?? true} /> Active type
            </label>
          </div>
          <button className="primary">{t ? 'Save pattern' : 'Create plant type'}</button>
        </form>
      </section>
    </>
  )
}
export function Plant() {
  const { db, go, open } = useApp()
  const [query, set] = useState(''),
    [filters, filter] = useState(blank)
  const rows = db.vehicles
    .map((v) => ({
      v,
      t: get(db.plantTypes!, v.typeId!),
      site: get(db.projects, v.project)?.name || 'Unassigned',
    }))
    .filter(
      ({ v, t, site }) =>
        matches(db, t, filters) &&
        hit(
          query,
          v.plantNo!,
          v.model,
          v.plate,
          t.name,
          site,
          pathOf(db, t).category!.name,
          pathOf(db, t).family!.name,
        ),
    )
    .sort((a, b) => a.v.plantNo!.localeCompare(b.v.plantNo!, undefined, { numeric: true }))
  const heads = [
    'Plant no.',
    'Group',
    'Category',
    'Family',
    'Type',
    'Registration / serial',
    'Model',
    'Project',
    'Status',
  ]
  return (
    <>
      <Heading
        title="Master Plant Register"
        sub="Register vehicles, equipment and tools here before allocating them to a project."
      >
        <button className="outline" onClick={() => go('supply', 'custody')}>
          Tool checkout
        </button>
        <button className="outline" onClick={() => go('settings')}>
          Categories & patterns
        </button>
        <button className="primary" onClick={() => open('vehicle')}>
          Register asset
        </button>
      </Heading>
      <div className="card">
        <div className="taxonomy" style={{ padding: 16 }}>
          <Cascade value={filters} onChange={filter} />
        </div>
        <div className="tools">
          <SearchBox hint="Plant no., type, serial or project" q={query} set={set} />
          <b>{rows.length} assets</b>
          <Export
            onClick={() =>
              csv('Master Plant Register', [
                heads,
                ...rows.map(({ v, t, site }) => [
                  v.plantNo,
                  t.group,
                  pathOf(db, t).category!.name,
                  pathOf(db, t).family!.name,
                  t.name,
                  v.plate,
                  v.model,
                  site,
                  status(db, v),
                ]),
              ])
            }
          />
        </div>
        <Table
          heads={[...heads, '']}
          list={rows}
          row={({ v, t, site }) => (
            <tr key={v.id}>
              <td>
                <button className="link" onClick={() => go('vehicles', v.id)}>
                  {v.plantNo}
                </button>
              </td>
              <td>{t.group}</td>
              <td>{pathOf(db, t).category!.name}</td>
              <td>{pathOf(db, t).family!.name}</td>
              <td>{t.name}</td>
              <td>{v.plate}</td>
              <td>{v.model}</td>
              <td>{site}</td>
              <td>{status(db, v)}</td>
              <td>
                <button className="link" onClick={() => open('vehicle', v.id)}>
                  Edit / allocate
                </button>
              </td>
            </tr>
          )}
        />
      </div>
    </>
  )
}
