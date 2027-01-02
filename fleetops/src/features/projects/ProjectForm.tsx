import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Modal, Input, useApp } from '../../components/ui'
import { uid } from '../../domain'
import { createProject, newProject, type ProjectFields } from './project'
export function ProjectForm() {
  const [id] = useState(uid)
  const { save, go, close, setError } = useApp()
  const { register, handleSubmit, setFocus } = useForm<ProjectFields>()
  const submit = handleSubmit(async (fields) => {
    const parsed = newProject.safeParse(fields)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      setError(issue.message)
      setFocus(issue.path[0] as keyof ProjectFields)
      return
    }
    if (await save((d) => createProject(d, id, parsed.data), 'Project saved'))
      go('settings', 'project~' + id)
  })
  return (
    <Modal title="New project">
      <form onSubmit={submit}>
        <div className="fields">
          <Input label="Project name" {...register('name')} />
          <Input label="Location" {...register('site')} />
          <Input
            full
            label="Fuel tank capacity (L)"
            type="number"
            min={0.01}
            {...register('cap', { valueAsNumber: true })}
          />
          <p className="muted full">
            An empty tank is created for this project. Record deliveries in Fuel.
          </p>
        </div>
        <div className="footer">
          <button type="button" className="outline" onClick={close}>
            Cancel
          </button>
          <button className="primary">Create project</button>
        </div>
      </form>
    </Modal>
  )
}
