import type { Spec } from './core.ts'
import { governance } from './governance.ts'
const rules: Record<string, Spec> = { ...governance }
export const catalog = [
  {
    id: 'M01.01',
    group: 'Platform',
    name: 'Tenant provisioning',
    rule: 'Resume a failed initialization at the last successful task. Never expose an incomplete workspace.',
  },
  {
    id: 'M01.02',
    group: 'Platform',
    name: 'Module entitlements',
    rule: 'Reject overlapping grants for the same module. A downgrade preserves existing records for authorized export.',
  },
  {
    id: 'M01.03',
    group: 'Platform',
    name: 'Support access',
    rule: 'Reject expired grants during active sessions. Log each read with ticket number and operator.',
  },
  {
    id: 'M01.04',
    group: 'Platform',
    name: 'Suspension and exit',
    rule: 'A retention hold blocks purge. Revoke integrations even if deletion must wait.',
  },
  {
    id: 'M01.05',
    group: 'Platform',
    name: 'Configuration releases and rollback',
    rule: 'Separate provider deployment authority from customer configuration consent. Rollback must preserve business records.',
  },
  {
    id: 'M02.01',
    group: 'Identity',
    name: 'Federation and sign-in',
    rule: 'Reject an unexpected issuer or absent membership. Log failure codes without credentials.',
  },
  {
    id: 'M02.02',
    group: 'Identity',
    name: 'Memberships',
    rule: 'Reject a branch from another company. Removing a member invalidates sessions and queued exports.',
  },
  {
    id: 'M02.03',
    group: 'Identity',
    name: 'Roles and grants',
    rule: 'A wildcard cannot bypass a restricted field or the tenant boundary. Review existing assignees after changes.',
  },
  {
    id: 'M02.04',
    group: 'Identity',
    name: 'Role assignments',
    rule: 'Block payment maker and sole releaser on the same account even if inherited from different roles.',
  },
  {
    id: 'M02.05',
    group: 'Identity',
    name: 'Devices and sessions',
    rule: 'After revocation a refresh cannot issue another token. A tenant switch requires a new context.',
  },
  {
    id: 'M02.06',
    group: 'Identity',
    name: 'Service accounts',
    rule: 'Disable keys when the owner loses authorization. Never persist plaintext secrets.',
  },
  {
    id: 'M02.07',
    group: 'Identity',
    name: 'Access recertification',
    rule: 'Each reviewed item must identify exactly one role assignment or service grant. Review combined access including temporary cover and service identities. Unanswered reviews require escalation.',
  },
  {
    id: 'M04.01',
    group: 'Workflow',
    name: 'Approval policies',
    rule: 'Use inclusive lower and exclusive upper bounds. A missing route must hold the request.',
  },
  {
    id: 'M04.02',
    group: 'Workflow',
    name: 'Approval inbox',
    rule: 'Reject stale approvals and self-approval. A returned request must be resubmitted as a new revision.',
  },
  {
    id: 'M04.03',
    group: 'Workflow',
    name: 'Delegation',
    rule: 'Prevent delegation loops. A deputy cannot exceed the principal’s current limit.',
  },
  {
    id: 'M04.04',
    group: 'Workflow',
    name: 'Escalations and reminders',
    rule: 'A completed task cannot trigger a delayed reminder. Escalation never implies approval.',
  },
  {
    id: 'M04.05',
    group: 'Workflow',
    name: 'Exception handling and substitutes',
    rule: 'Never interpret timeout as consent. Apply existing separation of duties to emergency substitutes.',
  },
].map((x) => ({ ...x, ...rules[x.id] }))
