import { exclusion } from '../../enterprise/assetRegister'
import { useState } from 'react'
import { get, uid, status } from '../../domain'
import {
  Heading,
  Input,
  Field,
  Select,
  Table,
  SearchBox,
  Export,
  csv,
  useApp,
  hit,
} from '../../components/ui'
import { configure, numberFor, type PlantType } from '../../enterprise/plants'
import { vehicleClasses } from '../../enterprise/clearance'
import { Categories, Cascade, blank, matches, selection } from './Categories'
import { pathOf, available } from '../../enterprise/catalog'
import { ModelAdmin, ModelFields, none } from './Models'
import { makeInfo } from '../../enterprise/makes'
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
      <ModelAdmin type={id} select={select} />
      <section className="card block" id="patterns">
        <h2>Plant types & numbering patterns</h2>
        <p className="muted">
          Each type has a unique prefix and its own sequence. Changes apply to future registrations only.
          The next number skips existing plant numbers and serials across all categories. Pausing a type
          stops new registrations.
        </p>
        <Select label="Manage plant type" value={id} onChange={(e) => select(e.target.value)}>
          <option value="">+ New plant type</option>
          {types.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name} · {numberFor(db, x)}
              {available(db, x) ? '' : ' · Paused'}
            </option>
          ))}
        </Select>
        <form
          key={id + (t?.next || 0)}
          onSubmit={async (ev) => {
            ev.preventDefault()
            const values = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>
            const key = id || uid()
            if (
              await save((d) => {
                const previous = d.plantTypes!.find((x) => x.id === key)?.family
                if (previous && previous !== filter.family)
                  for (const level of d.levels![previous] || []) delete level.values[key]
                for (const [i, level] of (d.levels![filter.family] || []).entries())
                  level.values[key] = values['step' + i].trim()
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
                })
              }, 'Plant type saved')
            )
              setId(key)
          }}
        >
          <div className="checks">
            <Input label="Type name" name="name" defaultValue={t?.name} />
            <Cascade value={filter} onChange={change} required />
            {(db.levels![filter.family] || []).map((l, i) => (
              <Input
                key={filter.family + l.label + i + l.values[id]}
                label={l.label}
                name={'step' + i}
                defaultValue={l.values[id] || ''}
              />
            ))}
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
  const { db, go, open, save, garage, actor } = useApp()
  const [query, set] = useState(''),
    [filters, filter] = useState(blank)
  const [type, choose] = useState(''),
    [choice, pick] = useState(none)
  if (garage) {
    const vehicles = db.vehicles.filter(
      (v) =>
        v.customer &&
        hit(query, v.plate, v.plantNo || '', v.model, v.customer || '', v.customerPhone || ''),
    )
    const write = actor.role === 'Administrator' && actor.rights?.actions.includes('post')
    return (
      <>
        <Heading
          title="Customer vehicles"
          sub="Register a vehicle once and keep its service history under the same plant number."
        >
          {write && (
            <button className="primary" onClick={() => open('vehicle')}>
              Register vehicle
            </button>
          )}
        </Heading>
        <section className="card">
          <div className="tools">
            <SearchBox q={query} set={set} hint="Customer, phone, plate or plant no." />
          </div>
          <Table
            heads={['Plant no.', 'Registration', 'Vehicle', 'Customer', 'Phone', 'Services', '']}
            list={vehicles}
            row={(v) => (
              <tr key={v.id}>
                <td>{v.plantNo}</td>
                <td>{v.plate}</td>
                <td>{v.model}</td>
                <td>{v.customer || '—'}</td>
                <td>{v.customerPhone || '—'}</td>
                <td>{db.jobs.filter((j) => j.vehicle === v.id).length}</td>
                <td>
                  {write && (
                    <>
                      <button className="link" onClick={() => open('vehicle', v.id)}>
                        Edit
                      </button>{' '}
                      {actor.rights?.pages.includes('maintenance') && (
                        <button className="link" onClick={() => open('job', v.id)}>
                          New job
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            )}
          />
        </section>
      </>
    )
  }
  const access = (key: string) => !actor.rights || actor.rights.pages.includes(key)
  const levels = (t: PlantType) =>
    (db.levels![t.family!] || []).map((l) => l.label + ' · ' + l.values[t.id]).join(' / ')
  const rows = db.vehicles
    .map((v) => ({
      v,
      t: get(db.plantTypes!, v.typeId!),
      site: get(db.projects, v.project)?.name || 'Unassigned',
    }))
    .filter(
      ({ v, t, site }) =>
        (!type || t.id === type) &&
        (!choice.brand || v.brandId === choice.brand) &&
        (!choice.model || v.modelId === choice.model) &&
        matches(db, t, filters) &&
        hit(
          query,
          v.plantNo!,
          v.model,
          v.variant || '',
          v.modelYear || '',
          levels(t),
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
    'Levels',
    'Type',
    'Brand',
    'Registration / serial',
    'Model',
    'Variant',
    'Year',
    ...(access('projects') ? ['Project'] : []),
    'Status',
    'Asset register',
  ]
  return (
    <>
      <Heading
        title="Master Plant Register"
        sub={
          access('projects')
            ? 'Register vehicles, equipment and tools here before allocating them to a project.'
            : 'Register vehicles, equipment and tools here.'
        }
      >
        {access('finance') && (
          <button className="outline" onClick={() => go('finance', 'asset')}>
            Asset register
          </button>
        )}
        {access('reports') && (
          <button className="outline" onClick={() => go('reports', 'plantExceptions')}>
            Outside Assets
          </button>
        )}
        {access('supply') && (
          <button className="outline" onClick={() => go('supply', 'custody')}>
            Tool checkout
          </button>
        )}
        {access('settings') && (
          <button className="outline" onClick={() => go('settings')}>
            Categories, brands & models
          </button>
        )}
        <button className="primary" onClick={() => open('vehicle')}>
          Register asset
        </button>
      </Heading>
      <div className="card">
        <div className="taxonomy" style={{ padding: 16 }}>
          <Cascade
            deep
            value={filters}
            onChange={(x) => {
              filter(x)
              choose('')
              pick(none)
            }}
          />
          <Field label="Plant type">
            <Select
              label="Filter plant type"
              value={type}
              onChange={(e) => {
                choose(e.target.value)
                pick(none)
              }}
            >
              <option value="">All types</option>
              {db
                .plantTypes!.filter((t) => matches(db, t, filters))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Field>
          <ModelFields report type={type} value={choice} change={pick} />
        </div>
        <div className="tools">
          <SearchBox
            hint={
              access('projects') ? 'Plant no., type, serial or project' : 'Plant no., type or serial'
            }
            q={query}
            set={set}
          />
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
                  levels(t),
                  t.name,
                  makeInfo(db, v)[0],
                  v.plate,
                  makeInfo(db, v)[1],
                  v.variant,
                  v.modelYear,
                  ...(access('projects') ? [site] : []),
                  status(db, v),
                  exclusion(v) || 'Included',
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
                {!access('vehicles') ? (
                  v.plantNo
                ) : (
                  <button className="link" onClick={() => go('vehicles', v.id)}>
                    {v.plantNo}
                  </button>
                )}
              </td>
              <td>{t.group}</td>
              <td>{pathOf(db, t).category!.name}</td>
              <td>{pathOf(db, t).family!.name}</td>
              <td>{levels(t) || '—'}</td>
              <td>{t.name}</td>
              <td>{makeInfo(db, v)[0]}</td>
              <td>{v.plate}</td>
              <td>{makeInfo(db, v)[1]}</td>
              <td>{v.variant}</td>
              <td>{v.modelYear}</td>
              {access('projects') && <td>{site}</td>}
              <td>{status(db, v)}</td>
              <td>
                {v.owner ? (
                  exclusion(v)
                ) : (
                  <button
                    className="outline"
                    aria-label={'Asset register ' + v.plantNo}
                    aria-pressed={v.assetEnabled !== false}
                    onClick={() => {
                      const enable = v.assetEnabled === false
                      if (
                        !enable &&
                        !window.confirm(
                          'Hide ' +
                            v.plantNo +
                            ' from the Asset register and asset returns? Saved purchase terms and operating history will be kept.',
                        )
                      )
                        return
                      save(
                        (d) => {
                          get(d.vehicles, v.id).assetEnabled = enable
                        },
                        v.plantNo + (enable ? ' included in Assets' : ' excluded from Assets'),
                      )
                    }}
                  >
                    {exclusion(v) || 'Included'}
                  </button>
                )}
              </td>
              <td>
                <button className="link" onClick={() => open('vehicle', v.id)}>
                  {access('projects') ? 'Edit / allocate' : 'Edit'}
                </button>
              </td>
            </tr>
          )}
        />
      </div>
    </>
  )
}
