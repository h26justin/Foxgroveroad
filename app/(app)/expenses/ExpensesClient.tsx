'use client'

import { useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download, FileText, Paperclip, Pencil, Plus, ReceiptText, Sparkles, Trash2 } from 'lucide-react'
import { createExpense, deleteExpense, linkReceipt, readReceipt, restoreExpense, updateExpense } from './actions'
import { uploadAttachment } from '../attachments/actions'
import { CATEGORY_OPTIONS } from './categories'
import { Button, buttonClassName, Dialog, EmptyState, Icon, PageHeader, useToast } from '@/components/ui'

export type ExpenseView = {
  id: string
  date: string
  amount_pence: number
  currency: string
  category: string
  description: string
  paid_by: string | null
  payer_name: string
  creator_id: string | null
  receipt: { url: string; mime: string } | null
}

type Payer = { id: string; full_name: string }

function formatGBP(pence: number): string {
  return `£${(pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const monthKey = (iso: string) => iso.slice(0, 7)

function monthLabel(key: string, short = false): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
    timeZone: 'UTC',
  })
}

function lastMonths(n: number): string[] {
  const now = new Date()
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

export default function ExpensesClient({
  expenses,
  payers,
  currentUserId,
  currentUserName,
  isAdmin,
  todayISO,
  categoryLabels,
  aiEnabled,
  schemaReady = true,
}: {
  expenses: ExpenseView[]
  payers: Payer[]
  currentUserId: string
  currentUserName: string
  isAdmin: boolean
  todayISO: string
  categoryLabels: Record<string, string>
  aiEnabled: boolean
  schemaReady?: boolean
}) {
  const router = useRouter()
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [dialog, setDialog] = useState<{ mode: 'add' } | { mode: 'edit'; expense: ExpenseView } | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [hidden, setHidden] = useState<Set<string>>(new Set())

  const visible = useMemo(() => expenses.filter((e) => !hidden.has(e.id)), [expenses, hidden])
  const filtered = useMemo(
    () => (categoryFilter === 'all' ? visible : visible.filter((e) => e.category === categoryFilter)),
    [visible, categoryFilter],
  )

  const months = useMemo(() => lastMonths(6), [])
  const [thisMonth, lastMonth] = months

  const summary = useMemo(() => {
    let thisMonthSum = 0
    let lastMonthSum = 0
    let ytd = 0
    const yearNow = String(new Date().getUTCFullYear())
    for (const e of visible) {
      if (monthKey(e.date) === thisMonth) thisMonthSum += e.amount_pence
      if (monthKey(e.date) === lastMonth) lastMonthSum += e.amount_pence
      if (e.date.startsWith(yearNow)) ytd += e.amount_pence
    }
    return { thisMonth: thisMonthSum, lastMonth: lastMonthSum, ytd }
  }, [visible, thisMonth, lastMonth])

  // Category × month matrix for the last six months.
  const matrix = useMemo(() => {
    const cells = new Map<string, number>()
    const monthTotals = new Map<string, number>()
    for (const e of visible) {
      const mk = monthKey(e.date)
      if (!months.includes(mk)) continue
      cells.set(`${e.category}|${mk}`, (cells.get(`${e.category}|${mk}`) ?? 0) + e.amount_pence)
      monthTotals.set(mk, (monthTotals.get(mk) ?? 0) + e.amount_pence)
    }
    const cats = CATEGORY_OPTIONS.filter((c) => months.some((m) => cells.has(`${c.value}|${m}`)))
    return { cells, monthTotals, cats }
  }, [visible, months])

  const grouped = useMemo(() => {
    const map = new Map<string, ExpenseView[]>()
    for (const e of filtered) {
      const k = monthKey(e.date)
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(e)
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  function handleDelete(e: ExpenseView) {
    setHidden((s) => new Set(s).add(e.id))
    startTransition(async () => {
      const r = await deleteExpense(e.id)
      if (r.error || !r.deleted) {
        setHidden((s) => {
          const n = new Set(s)
          n.delete(e.id)
          return n
        })
        toast.error(r.error ?? 'Could not delete')
        return
      }
      const deleted = r.deleted
      toast.success('Expense deleted', {
        onUndo: async () => {
          const u = await restoreExpense(deleted)
          if (u.error) {
            toast.error(u.error)
            return
          }
          setHidden((s) => {
            const n = new Set(s)
            n.delete(e.id)
            return n
          })
          router.refresh()
        },
      })
      router.refresh()
    })
  }

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="House costs ledger — utilities, repairs, supplies."
        actions={
          <>
            <a href="/expenses/export" download className={buttonClassName({ variant: 'ghost' })}>
              <span className="fg-button-label">
                <Icon icon={Download} size={16} /> Export CSV
              </span>
            </a>
            <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setDialog({ mode: 'add' })}>
              Log expense
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <SummaryChip label="This month" amount={summary.thisMonth} />
        <SummaryChip label="Last month" amount={summary.lastMonth} />
        <SummaryChip label="Year to date" amount={summary.ytd} />
      </div>

      {matrix.cats.length > 0 && (
        <details className="fg-card p-4 mb-6">
          <summary className="fg-section-label" style={{ cursor: 'pointer', marginBottom: 0 }}>
            Monthly totals by category
          </summary>
          <div className="mt-3" style={{ overflowX: 'auto' }}>
            <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
              <caption className="fg-sr-only">Spend per category for the last six months</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-left fg-mono text-xs py-1 pr-3" style={{ color: 'var(--color-muted)' }}>
                    Category
                  </th>
                  {[...months].reverse().map((m) => (
                    <th key={m} scope="col" className="text-right fg-mono text-xs py-1 px-2" style={{ color: 'var(--color-muted)' }}>
                      {monthLabel(m, true)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.cats.map((c) => (
                  <tr key={c.value} style={{ borderTop: '1px solid var(--color-warm)' }}>
                    <th scope="row" className="text-left font-normal py-1 pr-3">
                      {c.label}
                    </th>
                    {[...months].reverse().map((m) => {
                      const v = matrix.cells.get(`${c.value}|${m}`)
                      return (
                        <td key={m} className="text-right py-1 px-2 fg-num" style={{ color: v ? 'var(--color-ink)' : 'var(--color-faint)' }}>
                          {v ? formatGBP(v) : '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                <tr style={{ borderTop: '2px solid var(--color-border-strong)' }}>
                  <th scope="row" className="text-left py-1 pr-3">
                    Total
                  </th>
                  {[...months].reverse().map((m) => (
                    <td key={m} className="text-right py-1 px-2 fg-num font-semibold">
                      {formatGBP(matrix.monthTotals.get(m) ?? 0)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      )}

      <div className="mb-4 flex items-center gap-2 flex-wrap">
        <label htmlFor="expense-filter" className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
          Filter:
        </label>
        <select
          id="expense-filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="fg-input"
          style={{ width: 'auto', minWidth: 160 }}
        >
          <option value="all">All categories</option>
          {CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={visible.length === 0 ? 'No expenses logged yet' : 'No expenses match that filter'}
          action={
            visible.length === 0 ? (
              <Button variant="gold" onClick={() => setDialog({ mode: 'add' })}>
                Log the first expense
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([k, list]) => {
            const monthTotal = list.reduce((a, e) => a + e.amount_pence, 0)
            return (
              <section key={k} aria-label={monthLabel(k)}>
                <div className="flex items-baseline justify-between mb-2 px-1">
                  <h2 className="fg-section-label" style={{ marginBottom: 0 }}>
                    {monthLabel(k)}
                  </h2>
                  <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                    {formatGBP(monthTotal)}
                  </span>
                </div>
                <ul className="space-y-2">
                  {list.map((e) => {
                    const canEdit = isAdmin || e.creator_id === currentUserId
                    return (
                      <li key={e.id} className="fg-card p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm" style={{ color: 'var(--color-ink)' }}>
                              {e.description}
                            </div>
                            <div className="text-xs fg-mono mt-1 flex flex-wrap items-center gap-x-1" style={{ color: 'var(--color-muted)' }}>
                              {formatDate(e.date)} · {categoryLabels[e.category] ?? e.category} · paid by {e.payer_name}
                              {e.receipt && (
                                <a
                                  href={e.receipt.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 ml-1"
                                  style={{ color: 'var(--color-gold-text)' }}
                                >
                                  <Icon icon={Paperclip} size={12} /> Receipt
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-base fg-num" style={{ color: 'var(--color-ink)' }}>
                              {formatGBP(e.amount_pence)}
                            </span>
                            {canEdit && (
                              <>
                                <Button
                                  variant="subtle"
                                  size="sm"
                                  iconOnly
                                  aria-label={`Edit ${e.description}`}
                                  onClick={() => setDialog({ mode: 'edit', expense: e })}
                                >
                                  <Icon icon={Pencil} size={15} />
                                </Button>
                                <Button
                                  variant="subtle"
                                  size="sm"
                                  iconOnly
                                  aria-label={`Delete ${e.description}`}
                                  onClick={() => handleDelete(e)}
                                >
                                  <Icon icon={Trash2} size={15} />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {dialog && (
        <ExpenseDialog
          key={dialog.mode === 'edit' ? dialog.expense.id : 'add'}
          expense={dialog.mode === 'edit' ? dialog.expense : null}
          payers={payers}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          todayISO={todayISO}
          aiEnabled={aiEnabled}
          receiptsEnabled={schemaReady}
          onClose={() => setDialog(null)}
          onSaved={(msg) => {
            setDialog(null)
            toast.success(msg)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function ExpenseDialog({
  expense,
  payers,
  currentUserId,
  currentUserName,
  todayISO,
  aiEnabled,
  receiptsEnabled,
  onClose,
  onSaved,
}: {
  expense: ExpenseView | null
  payers: Payer[]
  currentUserId: string
  currentUserName: string
  todayISO: string
  aiEnabled: boolean
  receiptsEnabled: boolean
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [aiNote, setAiNote] = useState<string | null>(null)
  // Set once createExpense succeeds in this dialog. If the receipt upload
  // then fails, a retry must NOT create a second expense — it updates the
  // already-created one and only retries the receipt.
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [fields, setFields] = useState({
    date: expense?.date ?? todayISO,
    amount: expense ? (expense.amount_pence / 100).toFixed(2) : '',
    category: expense?.category ?? 'utilities',
    paid_by: expense?.paid_by ?? currentUserId,
    description: expense?.description ?? '',
  })
  const set = (k: keyof typeof fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [k]: e.target.value }))

  async function handleRead() {
    if (!receipt) return
    setReading(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', await prepareReceipt(receipt))
      const r = await readReceipt(fd)
      if (r.error || !r.prefill) {
        setError(r.error ?? 'Could not read that receipt')
        return
      }
      const p = r.prefill
      setFields((f) => ({
        ...f,
        date: p.date ?? f.date,
        amount: p.amount ?? f.amount,
        category: p.category ?? f.category,
        description: p.description ?? f.description,
      }))
      setAiNote('Filled in by AI — check the details before saving.')
    } finally {
      setReading(false)
    }
  }

  // Closing after the expense was created but the receipt failed: the
  // expense exists, so refresh the list and say how to add the receipt.
  function handleClose() {
    if (createdId) onSaved('Expense saved, receipt failed — add it via Edit')
    else onClose()
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const fd = new FormData(e.currentTarget)
    try {
      let id = expense?.id ?? createdId ?? undefined
      if (id) {
        const r = await updateExpense(id, fd)
        if (r.error) {
          setError(r.error)
          return
        }
      } else {
        const r = await createExpense(fd)
        if (r.error || !r.id) {
          setError(r.error ?? 'Could not save')
          return
        }
        id = r.id
        setCreatedId(r.id)
      }
      if (receipt && id) {
        const up = new FormData()
        const file = await prepareReceipt(receipt)
        up.append('file', file, file.name)
        up.append('kind', 'expense')
        up.append('entity_id', id)
        const u = await uploadAttachment(up)
        if (u.error || !u.attachment_id) {
          setError(`Expense saved, but the receipt failed to upload: ${u.error ?? 'unknown error'}. Try again, or close and add it later via Edit.`)
          return
        }
        const l = await linkReceipt(id, u.attachment_id)
        if (l?.error) {
          setError(`Expense saved, but the receipt could not be linked: ${l.error}. Try again, or close and add it later via Edit.`)
          return
        }
      }
      onSaved(expense || createdId ? 'Expense updated' : 'Expense logged')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={handleClose}
      dismissible={!busy}
      title={expense ? 'Edit expense' : 'Log expense'}
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => formRef.current?.requestSubmit()} loading={busy}>
            {expense ? 'Save changes' : 'Log expense'}
          </Button>
        </>
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="fg-msg-error" role="alert">
            {error}
          </div>
        )}

        {receiptsEnabled && (
          <div className="fg-card p-3" style={{ background: 'var(--color-surface)' }}>
            <span className="fg-label">Receipt (optional)</span>
            <div className="flex items-center gap-2 flex-wrap">
              {receipt ? (
                <>
                  <span className="text-xs fg-mono inline-flex items-center gap-1 truncate" style={{ color: 'var(--color-muted)', maxWidth: 200 }}>
                    <Icon icon={FileText} size={14} /> {receipt.name}
                  </span>
                  <Button variant="subtle" size="sm" onClick={() => setReceipt(null)} disabled={busy || reading}>
                    Remove
                  </Button>
                  {aiEnabled && (
                    <Button variant="gold" size="sm" icon={<Icon icon={Sparkles} size={14} />} loading={reading} onClick={handleRead} disabled={busy}>
                      Read receipt
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Icon icon={Paperclip} size={14} />}
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  {expense?.receipt ? 'Replace receipt' : 'Add receipt'}
                </Button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  e.target.value = ''
                  setReceipt(f)
                  setAiNote(null)
                }}
              />
            </div>
            {aiNote && (
              <p className="text-xs fg-mono mt-2 inline-flex items-center gap-1" style={{ color: 'var(--color-muted)' }} role="status">
                <Icon icon={Sparkles} size={12} /> {aiNote}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="fg-label" htmlFor="exp-date">
              Date
            </label>
            <input id="exp-date" name="date" type="date" required value={fields.date} onChange={set('date')} className="fg-input" />
          </div>
          <div>
            <label className="fg-label" htmlFor="exp-amount">
              Amount (£)
            </label>
            <input
              id="exp-amount"
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
              placeholder="42.50"
              value={fields.amount}
              onChange={set('amount')}
              className="fg-input"
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="exp-category">
              Category
            </label>
            <select id="exp-category" name="category" value={fields.category} onChange={set('category')} className="fg-input">
              {CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="fg-label" htmlFor="exp-paid-by">
              Paid by
            </label>
            <select id="exp-paid-by" name="paid_by" value={fields.paid_by} onChange={set('paid_by')} className="fg-input">
              {payers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                  {p.id === currentUserId ? ' (you)' : ''}
                </option>
              ))}
              {!payers.some((p) => p.id === currentUserId) && <option value={currentUserId}>{currentUserName} (you)</option>}
            </select>
          </div>
        </div>
        <div>
          <label className="fg-label" htmlFor="exp-description">
            Description
          </label>
          <input
            id="exp-description"
            name="description"
            type="text"
            required
            maxLength={500}
            placeholder="British Gas — May bill"
            value={fields.description}
            onChange={set('description')}
            className="fg-input"
          />
        </div>
      </form>
    </Dialog>
  )
}

function SummaryChip({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="fg-card p-3" style={{ borderLeft: '4px solid var(--color-gold)' }}>
      <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
        {label}
      </div>
      <div className="text-2xl fg-num" style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-ink)' }}>
        {formatGBP(amount)}
      </div>
    </div>
  )
}

// ─── Receipt prep: downscale big photos (keeps text legible), pass PDFs through.
const MAX_EDGE = 2000

async function prepareReceipt(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size < 1.5 * 1024 * 1024) return file
  try {
    const url = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Could not read image'))
      i.src = url
    })
    URL.revokeObjectURL(url)
    const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88))
    if (!blob) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}
