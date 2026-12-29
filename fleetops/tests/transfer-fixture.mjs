import { actors } from '../src/enterprise/access.ts'
import { setRouting, requestTransfer, act } from '../src/enterprise/exchange.ts'
export const who = (d, id) => actors(d).find((x) => x.id === id)
export function assign(d) {
  const a = who(d, 'Administrator')
  setRouting(d, a, 'p0', {
    request: 'Dispatcher',
    approve: 'Supervisor',
    dispatch: 'Storekeeper',
    receive: 'Technician',
  })
  setRouting(d, a, 'p2', {
    request: 'Dispatcher',
    approve: 'Accountant',
    dispatch: 'Technician',
    receive: 'Technician',
  })
}
export function createRequest(d, fields = {}) {
  assign(d)
  return requestTransfer(d, who(d, 'Dispatcher'), {
    mode: 'Request',
    kind: 'Stock',
    source: 'p0',
    destination: 'p2',
    from: 's0',
    to: 's1',
    part: 'a2',
    qty: 4,
    lot: '',
    reason: 'Service',
    due: '',
    ...fields,
  })
}
export function processRequest(d, t, n) {
  act(d, who(d, 'Accountant'), t.id, 'Approve', 'needed')
  act(d, who(d, 'Supervisor'), t.id, 'Approve', 'ready')
  act(d, who(d, 'Storekeeper'), t.id, 'Dispatch', 'sent', 0, 300)
  act(d, who(d, 'Technician'), t.id, 'Receive', 'arrived', n)
}
