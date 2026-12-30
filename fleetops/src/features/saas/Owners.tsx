import { OwnerAccess } from './AdminFields'
import { principal } from './company'
import { Form, type Panel } from './common'
import { check, makeMember } from './model'
export default {
  title: 'Owners & directors',
  section: 'Workspace',
  view: ({ c, save, platform }) => (
    <>
      {platform && <OwnerAccess c={c} save={save} />}
      {(platform && !c.owners.length ? [] : [...c.owners, {}]).map((o, i) => (
        <article key={i}>
          <h2>
            {i === c.owners.length
              ? 'Add representative'
              : i
                ? 'Director ' + (i + 1)
                : 'Principal owner · ' + principal(c)}
          </h2>
          <Form
            values={o}
            fields={{
              'name|Full name': 'text',
              'email|Contact email': 'email',
              'title|Designation': 'text',
              'phone|Phone?': 'tel',
              'share|Ownership %?': 'number',
              'verified|Document review?': ['Pending', 'Verified', 'Rejected'],
              'authorized|Signatory?': ['Yes', 'No'],
            }}
            submit={(v) =>
              save('Representative saved', (t) => {
                check(
                  !t.owners.some((x, j) => i !== j && x.email.toLowerCase() === v.email.toLowerCase()),
                  'Duplicate representative',
                )
                t.owners[i] = v
                check(
                  t.owners.reduce((n, x) => n + Number(x.share || 0), 0) <= 100,
                  'Shares cannot exceed 100%',
                )
                if (i === 0 && !t.members.length)
                  t.members.push(makeMember('owner@' + t.code, 'Administrator'))
              })
            }
          />
        </article>
      ))}
    </>
  ),
} satisfies Panel
