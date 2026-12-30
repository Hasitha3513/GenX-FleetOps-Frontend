export const round = (n: number) => Math.round(n * 100) / 100
const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const dates = new Map<string, string>()
export function day(date: Date | string = new Date()) {
  if (typeof date !== 'string') return localDate.format(date)
  if (!dates.has(date)) dates.set(date, localDate.format(new Date(date)))
  return dates.get(date)!
}
