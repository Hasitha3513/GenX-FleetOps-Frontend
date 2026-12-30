import { Form, List, type Panel } from './common'
import { check, uid } from './model'
export default {
  title: 'Organization',
  section: 'Workspace',
  view: ({ c, save }) => (
    <article>
      <h2>{c.name}</h2>
      <List
        labels="Unit|Type|Parent|Manager|Action"
        rows={c.units.map((u) => [
          u.name,
          u.type,
          c.units.find((x) => x.id === u.parent)?.name || c.name,
          u.manager,
          <button
            onClick={() =>
              save('Unit removed', (t) => {
                check(!t.units.some((x) => x.parent === u.id), 'Remove child units first')
                t.units = t.units.filter((x) => x.id !== u.id)
              })
            }
          >
            Remove
          </button>,
        ])}
      />
      <Form
        label="Add unit"
        fields={{
          'name|Unit name': 'text',
          'type|Level': [
            'Branch',
            'Division',
            'Department',
            'Project',
            'Site',
            'Store',
            'Sub-store',
            'Cost centre',
          ],
          'parent|Parent': ['root|' + c.name, ...c.units.map((x) => x.id + '|' + x.name)],
          'manager|Responsible person?': 'text',
        }}
        submit={(v) =>
          save('Organization updated', (t) => {
            check(!t.units.some((x) => x.parent === v.parent && x.name === v.name), 'Duplicate unit')
            t.units.push({ ...v, id: uid() })
          })
        }
      />
    </article>
  ),
} satisfies Panel
