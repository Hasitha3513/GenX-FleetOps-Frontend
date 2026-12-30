import { usePreferences } from '../stores/preferences'
import { useState } from 'react'
export function Photo({
  name = 'photo',
  label = 'Evidence photo',
  required = false,
}: {
  name?: string
  label?: string
  required?: boolean
}) {
  const [src, set] = useState(''),
    [error, fail] = useState('')
  return (
    <label className="full">
      {label}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          set('')
          fail('')
          if (!file) return
          try {
            const img = await createImageBitmap(file),
              c = document.createElement('canvas'),
              scale = Math.min(
                1,
                (usePreferences.getState().low ? 360 : 740) / Math.max(img.width, img.height),
              )
            c.width = img.width * scale
            c.height = img.height * scale
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
            img.close()
            set(c.toDataURL('image/jpeg', 0.65))
          } catch {
            fail('Choose a valid photo')
          }
        }}
      />
      <input type="hidden" name={name} value={src} required={required} />
      {src && <img alt="Attachment" width="145" src={src} />}
      {error}
    </label>
  )
}
