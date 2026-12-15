import 'server-only'
import { z } from 'zod'
import { aiEnabled, fileBlock, runStructured } from '@/lib/ai/client'
import { getCurrentProfile } from '@/lib/auth'

/**
 * Expense categories — must match CATEGORIES in app/(app)/expenses/actions.ts
 * (and CATEGORY_OPTIONS in ExpensesClient.tsx).
 */
export const EXPENSE_CATEGORIES = [
  'utilities',
  'repairs',
  'supplies',
  'council_tax',
  'insurance',
  'cleaning_supply',
  'other',
] as const

const ReceiptSchema = z.object({
  date: z.string().nullable().describe('Purchase/invoice date as YYYY-MM-DD, or null if not shown'),
  total_gbp: z.number().nullable().describe('Total amount paid in pounds (e.g. 12.49), or null if unclear'),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().nullable().describe('Short description, e.g. "Tesco — cleaning supplies"'),
})

const SYSTEM = `You read receipts, invoices and bills for a UK family house and extract expense details.
Categories:
- utilities: electricity, gas, water, broadband, TV licence
- repairs: tradespeople, parts, maintenance work
- supplies: household goods, food/consumables for the house, furniture, linen
- council_tax: council tax bills
- insurance: home/contents insurance
- cleaning_supply: cleaning products and equipment
- other: anything else
Use the final total actually paid (including VAT). If several dates appear, use the transaction/invoice date. Keep the description under 80 characters, naming the supplier. Use null when a field genuinely isn't legible.`

export async function extractReceipt(file: {
  data: Buffer
  mimeType: string
}): Promise<
  | { ok: true; date: string | null; amountPence: number | null; category: string | null; description: string | null }
  | { ok: false; reason: string }
> {
  if (!(await aiEnabled())) return { ok: false, reason: 'disabled' }
  const block = fileBlock(file)
  if (!block) return { ok: false, reason: 'Unsupported file type — use a photo (JPEG/PNG/WebP) or PDF.' }
  if (file.data.length > 20 * 1024 * 1024) return { ok: false, reason: 'File is too large for AI reading.' }

  const profile = await getCurrentProfile().catch(() => null)
  const res = await runStructured({
    feature: 'receipt',
    userId: profile?.id ?? null,
    schema: ReceiptSchema,
    system: SYSTEM,
    content: [block, { type: 'text', text: 'Extract the expense from this receipt.' }],
    effort: 'low',
    maxTokens: 2048,
  })
  if (!res.ok) return res

  const { date, total_gbp, category, description } = res.data
  return {
    ok: true,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    amountPence: total_gbp != null && Number.isFinite(total_gbp) && total_gbp >= 0 ? Math.round(total_gbp * 100) : null,
    category,
    description: description ? description.slice(0, 500) : null,
  }
}
