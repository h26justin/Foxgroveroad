/** Pure helpers for the maintenance schedule (safe on client and server). */

/** Add whole months to a YYYY-MM-DD date, clamping to the month's last day. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay))
  return target.toISOString().slice(0, 10)
}

/** Next due date: last done + frequency, else whatever was stored. */
export function computeNextDue(lastDone: string | null, frequencyMonths: number | null, stored: string | null): string | null {
  if (lastDone && frequencyMonths && frequencyMonths > 0) return addMonths(lastDone, frequencyMonths)
  return stored
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86_400_000)
}

/** Common UK household checks offered in the empty state. */
export const MAINTENANCE_SUGGESTIONS = [
  { name: 'Gas safety certificate', category: 'Gas', frequency_months: 12 },
  { name: 'Boiler service', category: 'Heating', frequency_months: 12 },
  { name: 'Smoke/CO alarm test', category: 'Safety', frequency_months: 1 },
  { name: 'EICR electrical check', category: 'Electrical', frequency_months: 60 },
  { name: 'Gutter clean', category: 'Exterior', frequency_months: 12 },
  { name: 'Chimney sweep', category: 'Exterior', frequency_months: 12 },
] as const

export function frequencyLabel(months: number | null): string {
  if (!months) return 'One-off'
  if (months === 1) return 'Monthly'
  if (months === 12) return 'Yearly'
  if (months % 12 === 0) return `Every ${months / 12} years`
  return `Every ${months} months`
}
