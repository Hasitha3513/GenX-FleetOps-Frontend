import { ProjectAssurance } from './ProjectAssurance'
import { useEffect, useState } from 'react'
import type { Identity, Membership } from './membership'
import { projectApi, type Project, type ProjectOption } from './projects'

import { ProjectReturns } from './ProjectReturns'

const prefix = '#project/'
function linkedId() {
  return window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : ''
}

export function ProjectPicker({
  base,
  identity,
  member,
}: {
  base: string
  identity: Identity
  member: Membership
}) {
  const [open, setOpen] = useState(Boolean(linkedId()))
  const [options, setOptions] = useState<ProjectOption[]>([])
  const [project, setProject] = useState<Project>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const navigate = () => {
      setOpen(true)
      setRevision((n) => n + 1)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    const api = projectApi(base, identity, member)
    async function load() {
      setBusy(true)
      setError('')
      setProject(undefined)
      setOptions([])
      try {
        const rows = await api.list(signal)
        if (signal.aborted) return
        const target = linkedId()
        if (target && !rows.some((row) => row.id === target)) {
          setError('This project is unavailable to your account.')
          setOptions(rows)
          return
        }
        const current = target ? await api.current(target, signal) : undefined
        if (signal.aborted) return
        setOptions(rows)
        setProject(current)
      } catch {
        if (!signal.aborted) setError('Unable to load live projects. Refresh or sign in again.')
      } finally {
        if (!signal.aborted) setBusy(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [base, identity, member, open, revision])

  if (!open) return <button onClick={() => setOpen(true)}>Open company projects</button>
  return (
    <div className="fleetDirectory" aria-busy={busy}>
      <h2>Company projects</h2>
      {error && <p role="alert">{error}</p>}
      {options.length > 0 && (
        <label>
          Project
          <select
            value={project?.projectId ?? ''}
            onChange={(event) => {
              window.location.hash = event.target.value ? prefix + event.target.value : ''
            }}
          >
            <option value="">Select a project</option>
            {options.map((row) => (
              <option key={row.id} value={row.id}>
                {row.code} · {row.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!busy && !error && options.length === 0 && <p>No projects available for this account.</p>}
      {project && (
        <article>
          <strong>
            {project.projectCode} · {project.projectName}
          </strong>
          {project.siteAddress && <p>Site · {project.siteAddress}</p>}
          {project.projectManager && <p>Manager · {project.projectManager}</p>}
          {project.startDate && <p>Start date · {project.startDate}</p>}
          <p>
            <a href={prefix + project.projectId}>Project link</a> · {project.projectId}
          </p>
          {member.companyAdmin && (
            <>
              {' '}
              <ProjectAssurance
                key={'cases' + project.projectId}
                projectId={project.projectId}
                base={base}
                identity={identity}
              />
              <ProjectReturns
                key={project.projectId}
                projectId={project.projectId}
                base={base}
                identity={identity}
                member={member}
              />
            </>
          )}
        </article>
      )}
      <button disabled={busy} onClick={() => setRevision((n) => n + 1)}>
        {busy ? 'Loading projects…' : 'Refresh projects'}
      </button>
    </div>
  )
}
