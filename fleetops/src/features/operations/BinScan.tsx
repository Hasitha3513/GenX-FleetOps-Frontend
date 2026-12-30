import { useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import jsQR from 'jsqr'
import { useApp, Input, Select } from '../../components/ui'
import { labels } from '../../enterprise/mobileStock'
export function BinScan({ print = false }: { print?: boolean }) {
  const { db } = useApp()
  const list = labels(db)
  const [code, set] = useState(''),
    [error, fail] = useState('')
  const match = list.find((x) => x.code === code)
  if (print)
    return (
      <details className="block">
        <summary>Generate a part and bin QR label</summary>
        <Select label="Stock label" value={code} onChange={(e) => set(e.target.value)}>
          <option value="">Choose part and bin</option>
          {list.map((x) => (
            <option key={x.code} value={x.code}>
              {x.description}
            </option>
          ))}
        </Select>
        {match && (
          <section className="qr">
            <QRCodeCanvas size={192} marginSize={4} value={code} />
            <p>{match.description}</p>
            <code style={{ overflowWrap: 'anywhere' }}>{code}</code>
            <button className="outline" onClick={() => window.print()}>
              Print label
            </button>
          </section>
        )}
      </details>
    )
  return (
    <div className="full">
      <label>
        Scan or upload QR
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            set('')
            fail('')
            try {
              const image = await createImageBitmap(file),
                canvas = document.createElement('canvas'),
                scale = Math.min(1, 1500 / Math.max(image.width, image.height))
              canvas.width = image.width * scale
              canvas.height = image.height * scale
              const ctx = canvas.getContext('2d')!
              ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
              image.close()
              const qr = jsQR(
                ctx.getImageData(0, 0, canvas.width, canvas.height).data,
                canvas.width,
                canvas.height,
              )
              if (!qr) throw Error()
              set(qr.data)
            } catch {
              fail('No readable QR. Try another photo or enter the label code.')
            }
          }}
        />
      </label>
      <Input
        label="Part and bin QR"
        name="scan"
        value={code}
        onChange={(e) => {
          set(e.target.value.trim())
          fail('')
        }}
      />
      <p role="status">{error || match?.description || (code ? 'Unknown label' : '')}</p>
    </div>
  )
}
