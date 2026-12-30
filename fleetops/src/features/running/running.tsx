import { can, canAct, mayReview } from '../../enterprise/access'
import { tr } from '../../enterprise/lang'
import jsQR from 'jsqr'
import { Photo } from '../../components/attachment'
import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { ScanLine, Printer, Camera, ImageUp, Check, Download } from 'lucide-react'
import {
  useApp,
  Heading,
  Form,
  Modal,
  Input,
  Field,
  Select,
  Options,
  VehicleOptions,
  Metrics,
  CardHead,
  Table,
  VehicleName,
  Pill,
  Export,
  csv,
  num,
  SearchBox,
  hit,
  cash,
} from '../../components/ui'
import {
  day,
  nice,
  stamp,
  resolveCode,
  qrText,
  get,
  active,
  amount,
  eligible,
  startRun,
  endRun,
  review,
  resubmit,
  meteredHours,
  round,
  shift,
  status,
  type Run,
} from '../../domain'

export function Code({ id, kind }: { id: string; kind: 'driver' | 'vehicle' }) {
  const { db, open, actor } = useApp(),
    name = kind === 'vehicle' ? get(db.vehicles, id).assetLabel! : get(db.drivers, id).name
  const code = qrText(kind, (kind === 'vehicle' ? get(db.vehicles, id) : get(db.drivers, id)).qr || id)
  const qr = useRef<HTMLCanvasElement>(null)
  function download() {
    qr.current!.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = name + '.png'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    }, 'image/png')
  }
  return (
    <Modal title={kind === 'driver' ? 'Driver QR' : 'Vehicle QR'}>
      <section className="qr">
        <h2>GeneX FleetOps • {name}</h2>
        <QRCodeCanvas
          ref={qr}
          role="img"
          aria-label={name}
          value={code}
          size={480}
          style={{ width: 235, height: 235, maxWidth: '100%' }}
          level="M"
          marginSize={4}
        />
        <code>{code}</code>
      </section>
      <div className="footer">
        {canAct(actor, db, 'export') && (
          <button className="outline" onClick={download}>
            <Download />
            PNG
          </button>
        )}
        {canAct(actor, db, 'export') && (
          <button className="outline" onClick={() => window.print()}>
            <Printer />
            Print
          </button>
        )}
        <button
          className="primary"
          onClick={() => open('run', kind === 'vehicle' ? id : '', kind === 'driver' ? id : '')}
        >
          Use this QR
        </button>
      </div>
    </Modal>
  )
}
export function Scan() {
  const { db, open, setError } = useApp(),
    [camera, setCamera] = useState(false),
    [s, setS] = useState('')
  const video = useRef<HTMLVideoElement>(null),
    upload = useRef<HTMLInputElement>(null)
  function resolve(str: string) {
    setCamera(false)
    try {
      const x = resolveCode(db, str)
      open('run', x.vehicle, x.driver)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function decode(frame: CanvasImageSource, w: number, h: number) {
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1000 / Math.max(w, h), 1)
    canvas.width = w * ratio
    canvas.height = h * ratio
    const c = canvas.getContext('2d')!
    c.drawImage(frame, 0, 0, canvas.width, canvas.height)
    const data = c.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(data.data, data.width, data.height)?.data
  }
  useEffect(() => {
    if (!camera) return
    let stream: MediaStream | undefined,
      stop = false,
      timer = 0
    const release = () => stream?.getTracks().forEach((t) => t.stop())
    async function frame() {
      if (stop) return
      const v = video.current
      if (v && v.readyState >= 2) {
        try {
          const result = await decode(v, v.videoWidth, v.videoHeight)
          if (!stop && result) {
            resolve(result)
            return
          }
        } catch {
          if (!stop) {
            setCamera(false)
            setError('Unable to read the camera. Try a photo or plate.')
          }
          return
        }
      }
      if (!stop) timer = window.setTimeout(frame, 240)
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (stop || !video.current) {
          release()
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        frame()
      } catch {
        if (!stop) {
          setCamera(false)
          setError(
            'Camera unavailable. Allow camera access on HTTPS or localhost, or use an image or plate.',
          )
        }
      }
    }
    start()
    return () => {
      stop = true
      clearTimeout(timer)
      release()
    }
  }, [camera])
  async function file(f?: File) {
    if (!f) return
    setCamera(false)
    setError('')
    try {
      const img = await createImageBitmap(f)
      const str = await decode(img, img.width, img.height)
      img.close()
      if (str) resolve(str)
      else setError('No QR detected. Use a clearer photo.')
    } catch {
      setError('Unable to open image. Try a PNG or JPEG.')
    }
  }
  return (
    <Modal title={tr('Scan QR')}>
      <p>{tr('Scan a vehicle or driver code to start a run. Scan again to close the active run.')}</p>
      {camera && <video ref={video} playsInline muted />}
      <div className="actions scanbuttons">
        <button
          className="primary"
          onClick={() => {
            setError('')
            setCamera(!camera)
          }}
        >
          <Camera />
          {camera ? tr('Stop camera') : tr('Open camera')}
        </button>
        <input
          ref={upload}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            file(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <button className="outline" onClick={() => upload.current?.click()}>
          <ImageUp />
          {tr('Upload image')}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          resolve(s)
        }}
      >
        <Input
          label={tr('QR text or registration')}
          placeholder="WP CAB-4521"
          value={s}
          onChange={(e) => setS(e.target.value)}
        />
        <div className="footer">
          <button className="outline" type="button" onClick={() => open('run')}>
            {tr('Manual entry')}
          </button>
          <button className="primary">{tr('Continue')}</button>
        </div>
      </form>
    </Modal>
  )
}
export function RunForm({ id = '', driver = '' }: { id?: string; driver?: string }) {
  const { db, save, actor } = useApp(),
    [vehicle, set] = useState(id),
    [person, select] = useState(actor.role === 'Driver' ? actor.person : driver),
    [reading, read] = useState('')
  const v = get(db.vehicles, vehicle),
    r = active(db, vehicle),
    d = r?.driver || person,
    hr = v?.unit === 'HR'
  const elapsed = r ? meteredHours(r) : 0
  const meter = reading || (v ? String(r ? (hr ? round(v.meter + elapsed) : '') : v.meter) : '')
  return (
    <Form
      title={r ? tr('End run') : tr('Start run')}
      button={r ? tr('End run') : tr('Start run')}
      submit={(s) =>
        save(
          (db) => {
            if (r) {
              endRun(db, vehicle, d, +s.reading, s.note)
              get(db.runs, r.id).endPhoto = s.photo
            } else {
              startRun(db, vehicle, d, +s.reading, s.note)
              db.runs[0].startPhoto = s.photo
            }
          },
          r ? 'Run closed • pending supervisor approval' : 'Run started',
        )
      }
    >
      <Field label={tr('Vehicle')} full>
        <Select
          required
          label={tr('Vehicle')}
          value={vehicle}
          disabled={!!id}
          onChange={(e) => {
            set(e.target.value)
            read('')
          }}
        >
          <option value="">{tr('Select vehicle')}</option>
          <VehicleOptions
            list={db.vehicles.filter((x) => !driver || !!id || status(db, x) === 'Available')}
          />
        </Select>
      </Field>
      <Field label={tr('Driver')} full>
        <Select
          required
          label={tr('Driver')}
          disabled={!!r || !!driver || actor.role === 'Driver'}
          value={d}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{tr('Select driver')}</option>
          <Options
            rows={db.drivers.filter(
              (x) =>
                x.id === d ||
                (!x.disabled &&
                  (!x.site || !v || x.site === v.project) &&
                  (!x.licenceUntil || x.licenceUntil >= day()) &&
                  !x.absences?.some(([a, b]) => a <= day() && b >= day()) &&
                  !db.runs.some((y) => y.driver === x.id && y.state === 'Running')),
            )}
          />
        </Select>
      </Field>
      {v && (
        <>
          <p className="muted full">
            {get(db.projects, v.project)?.name || 'Unassigned'} • {tr(status(db, v))} •{' '}
            {get(db.owners, v.owner)?.name || tr('Company')}
            <br />
            {r
              ? tr('Started') +
                ' ' +
                nice(day(r.start)) +
                ' · ' +
                stamp(r.start) +
                ' • ' +
                num(r.from) +
                ' ' +
                r.unit
              : tr('Last reading') + ' • ' + num(v.meter) + ' ' + v.unit}
          </p>
          <Input
            full
            label={tr(r ? 'End reading' : 'Start reading') + ' (' + v.unit + ')'}
            name="reading"
            type="number"
            min={v.meter}
            value={meter}
            onChange={(e) => read(e.target.value)}
          />
          {r && (
            <div className="full info">
              {tr('Usage')} • {num(Math.max(0, round(+meter - r.from)))} {v.unit}
              {hr && (
                <>
                  <br />
                  {tr('Elapsed')} • {num(elapsed)} HR ·{' '}
                  {tr('Adjust the reading to match the hour meter.')}
                </>
              )}
            </div>
          )}
          <Photo label={tr('Meter photo (optional)')} />
          <Input
            key={r?.id || vehicle}
            full
            label={tr('Work notes (optional)')}
            name="note"
            required={false}
            defaultValue={r?.note}
          />
        </>
      )}
    </Form>
  )
}
export function RunTable({ runs, limit = 10 }: { runs: Run[]; limit?: number }) {
  const { db, open, actor } = useApp()
  return (
    <Table
      list={runs}
      heads={['Vehicle', 'Driver', 'Project', 'Date & time', 'Usage', 'Status', '']}
      limit={limit}
      row={(r) => (
        <tr key={r.id}>
          <td>
            <VehicleName id={r.vehicle} />
          </td>
          <td>{get(db.drivers, r.driver).name}</td>
          <td>{get(db.projects, r.project)?.name}</td>
          <td>
            {nice(day(r.start))}
            <small>
              {stamp(r.start)} – {r.end ? stamp(r.end) : 'Now'}
            </small>
          </td>
          <td>
            {r.end ? num(amount(r)) + ' ' + r.unit : '—'}
            <small>
              {num(r.from)} → {r.to === undefined ? '…' : num(r.to)} ·{' '}
              {db.office?.entries.filter((x) => x.kind === 'load' && x.run === r.id).length || 0} loads
            </small>
          </td>
          <td>
            <Pill s={r.state} />
          </td>
          <td>
            <button
              className="link"
              disabled={!r.end && (!canAct(actor, db, 'post') || !can(actor, db, 'scan'))}
              onClick={() => (r.end ? open('review', r.id) : open('run', r.vehicle))}
            >
              {!r.end
                ? tr('End run')
                : eligible(r)
                  ? 'Review'
                  : r.state === 'Returned'
                    ? 'Correct'
                    : 'Details'}
            </button>
          </td>
        </tr>
      )}
    />
  )
}
export function Running({ id, approvals = false }: { id: string; approvals?: boolean }) {
  const { db, open, actor } = useApp()
  const [mode, setMode] = useState('Monthly'),
    [date, setDate] = useState(day()),
    [q, set] = useState(''),
    [p, setP] = useState(''),
    [vehicle, setV] = useState(id),
    [state, setState] = useState('')
  const runs = db.runs.filter(
    (r) =>
      (approvals
        ? eligible(r) && mayReview(actor, db, r)
        : day(r.start).startsWith(date.slice(0, mode === 'Daily' ? 10 : 7))) &&
      (!vehicle || vehicle === r.vehicle) &&
      (!p || p === r.project) &&
      (!state || r.state === state) &&
      hit(q, get(db.drivers, r.driver).name, get(db.vehicles, r.vehicle).assetLabel!),
  )
  const sum = (unit: string) =>
    num(round(runs.filter((r) => r.unit === unit).reduce((n, r) => n + amount(r), 0)))
  return (
    <>
      <Heading
        title={approvals ? 'Approvals' : 'Running charts'}
        sub={
          approvals
            ? 'Supervisor • ' + db.manager + ' · Runs closed before today'
            : 'Sri Lanka time • Grouped by start date'
        }
      >
        {!approvals && (
          <>
            <div className="switch">
              {['Daily', 'Monthly'].map((s) => (
                <button className={mode === s ? 'chosen' : ''} key={s} onClick={() => setMode(s)}>
                  {s}
                </button>
              ))}
            </div>
            <input
              aria-label="Period"
              type={mode === 'Daily' ? 'date' : 'month'}
              value={date.slice(0, mode === 'Daily' ? 10 : 7)}
              onChange={(e) =>
                e.target.value && setDate(e.target.value + (mode === 'Daily' ? '' : '-01'))
              }
            />
            {canAct(actor, db, 'post') && can(actor, db, 'scan') && (
              <button className="primary" onClick={() => open('scan')}>
                <ScanLine />
                Scan QR
              </button>
            )}
          </>
        )}
      </Heading>
      <Metrics
        items={[
          [approvals ? 'Ready for approval' : 'Runs', runs.length],
          ['Distance', sum('KM') + ' km'],
          ['Engine time', sum('HR') + ' hr'],
          [
            approvals ? 'Vehicles' : 'Pending approval',
            approvals
              ? new Set(runs.map((r) => r.vehicle)).size
              : runs.filter((r) => r.state === 'Pending').length,
          ],
        ]}
      />
      <section className="card">
        <div className="tools">
          <SearchBox hint="Driver or plate" q={q} set={set} />
          <Select label="Project" value={p} onChange={(e) => setP(e.target.value)}>
            <option value="">All projects</option>
            <Options rows={db.projects} />
          </Select>
          <Select label="Vehicle" value={vehicle} onChange={(e) => setV(e.target.value)}>
            <option value="">All vehicles</option>
            <VehicleOptions list={db.vehicles} />
          </Select>
          {!approvals && (
            <Select label="Approval status" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All statuses</option>
              {['Running', 'Pending', 'Approved', 'Returned', 'Cancelled'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          )}
          <Export
            compact
            onClick={() =>
              csv('Runs-' + date, [
                [
                  'Plate',
                  'Driver',
                  'Project',
                  'Start (UTC)',
                  'End (UTC)',
                  'From',
                  'To',
                  'Usage',
                  'Unit',
                  'Status',
                  'Supervisor',
                  'Reviewed (UTC)',
                  'Notes',
                ],
                ...runs.map((r) => [
                  get(db.vehicles, r.vehicle).assetLabel!,
                  get(db.drivers, r.driver).name,
                  get(db.projects, r.project).name,
                  r.start,
                  r.end,
                  r.from,
                  r.to,
                  r.end ? amount(r) : '',
                  r.unit,
                  r.state,
                  r.review,
                  r.reviewed,
                  r.note,
                ]),
              ])
            }
          />
        </div>
        {canAct(actor, db, 'export') && (
          <button className="outline" onClick={() => window.print()}>
            Print running sheet
          </button>
        )}
        <RunTable runs={runs} limit={Math.max(runs.length, 1)} />
        <p className="block">
          Driver signature ____________________　 Supervisor signature ____________________
        </p>
      </section>
    </>
  )
}
export function Review({ id }: { id: string }) {
  const { db, save, actor } = useApp(),
    r = get(db.runs, id),
    [reason, set] = useState('')
  const approve = mayReview(actor, db, r)
  if (r.state === 'Returned' && canAct(actor, db, 'post') && can(actor, db, 'approvals'))
    return (
      <Form
        title="Correct returned run"
        button="Resubmit"
        submit={(s) => save((d) => resubmit(d, id, +s.to, s.note), 'Resubmitted for approval')}
      >
        <p className="full info">
          {r.review} • {r.reason}
        </p>
        <Input label={'End reading (' + r.unit + ')'} type="number" name="to" defaultValue={r.to} />
        <Input label="Correction notes" name="note" />
      </Form>
    )
  return (
    <Modal title={eligible(r) && approve ? 'Supervisor review' : 'Run details'}>
      <CardHead title={get(db.vehicles, r.vehicle).assetLabel!}>
        <Pill s={r.state} />
      </CardHead>
      <div className="details">
        {[
          ['Driver', get(db.drivers, r.driver).name],
          ['Project', get(db.projects, r.project).name],
          ['Start', nice(day(r.start)) + ' • ' + stamp(r.start)],
          ['End', nice(day(r.end!)) + ' • ' + stamp(r.end!)],
          ['Readings', num(r.from) + ' – ' + num(r.to!)],
          ['Usage', num(amount(r)) + ' ' + r.unit],
          ['Run revenue', cash(round(amount(r) * r.charge))],
          ['Hire fee', cash(round(amount(r) * r.hire))],
          ['Notes', r.note || '—'],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
      {[r.startPhoto, r.endPhoto].map(
        (img, i) => img && <img key={i} width="160" src={img} alt="Meter evidence" />,
      )}
      {eligible(r) && approve ? (
        <>
          <p>Reviewing as {db.manager}</p>
          <Input
            label="Reason if returned"
            required={false}
            value={reason}
            onChange={(e) => set(e.target.value)}
          />
          <div className="footer">
            <button
              className="outline"
              onClick={() =>
                save((d) => review(d, id, 'Returned', reason), 'Run returned for correction', 'approve')
              }
            >
              Return
            </button>
            <button
              className="primary"
              onClick={() => save((d) => review(d, id, 'Approved', ''), 'Run approved', 'approve')}
            >
              <Check />
              Approve run
            </button>
          </div>
        </>
      ) : (
        <p className="info">
          {r.state === 'Cancelled'
            ? 'Cancelled · ' + r.reason
            : r.state === 'Returned'
              ? r.reason
              : eligible(r)
                ? 'Awaiting supervisor review'
                : r.state === 'Pending'
                  ? 'Review from ' + nice(shift(day(r.end!), 1))
                  : 'Approved by ' + r.review + ' • ' + nice(day(r.reviewed!))}
        </p>
      )}
    </Modal>
  )
}
