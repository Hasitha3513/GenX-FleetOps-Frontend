import { Form, type Panel } from './common'
import { check } from './model'
export default {
  title: 'Branding',
  section: 'Workspace',
  view: ({ c, save }) => (
    <article>
      <h2>{c.profile.brand || c.name}</h2>
      <p>{c.profile.tagline}</p>
      <Form
        values={{ ...c.profile, color: c.color }}
        fields={{
          'brand|Display name?': 'text',
          'tagline|Welcome message?': 'text',
          'color|Accent': ['#14665f|Teal', '#31448e|Indigo', '#722a63|Berry', '#9c4012|Copper'],
          'domain|Custom domain preview?': 'text',
          'footer|Report footer?': 'text',
        }}
        submit={(v) =>
          save('Company brand saved', (t) => {
            check(
              !v.domain || /^[a-z0-9.-]+\.[a-z]+$/i.test(v.domain),
              'Enter a domain without a protocol',
            )
            t.color = v.color
            Object.assign(t.profile, v)
          })
        }
      />
      <p>Domain mapping is a preview. DNS is unchanged.</p>
    </article>
  ),
} satisfies Panel
