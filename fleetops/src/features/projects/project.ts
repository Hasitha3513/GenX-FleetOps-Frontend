import { z } from 'zod'
import type { Db } from '../../domain'
export const newProject = z.object({
  name: z.string().trim().min(1, 'Enter a project name').max(90),
  site: z.string().trim().min(1, 'Enter a location').max(90),
  cap: z.number().finite().min(0.01).max(1e9),
})
export type ProjectFields = z.infer<typeof newProject>
export function createProject(db: Db, id: string, fields: ProjectFields) {
  const data = newProject.parse(fields)
  if (db.projects.some((p) => p.name.trim().toLowerCase() === data.name.toLowerCase()))
    throw Error('Project name already exists.')
  db.projects.push({ ...data, id, level: 0 })
}
