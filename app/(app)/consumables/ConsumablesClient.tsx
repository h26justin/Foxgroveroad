'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Package, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { adjustConsumable, deleteConsumable, saveConsumable } from './actions'
import type { ConsumableRow } from '@/lib/types/new-tables'
import { Button, Dialog, EmptyState, Icon, PageHeader, useConfirm, useToast } from '@/components/ui'

const FLUSH_MS = 600

function fmtQty(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

export default function ConsumablesClient({
  items,
  isAdmin,
  loadError,
}: {
  items: ConsumableRow[]
  isAdmin: boolean
  loadError: string | null
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<ConsumableRow | 'new' | null>(null)

  // Optimistic quantities: server value + taps not yet flushed.
  const [pending, setPending] = useState<Record<string, number>>({})
  const [confirmed, setConfirmed] = useState<Record<string, number>>({})
  const pendingRef = useRef<Record<string, number>>({})
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  // Fresh server data supersedes local confirmations (reset during render).
  const [seenItems, setSeenItems] = useState(items)
  if (seenItems !== items) {
    setSeenItems(items)
    setConfirmed({})
  }

  useEffect(() => {
    const t = timers.current
    return () => Object.values(t).forEach(clearTimeout)
  }, [])

  const qtyOf = (it: ConsumableRow) => Math.max(0, (confirmed[it.id] ?? it.quantity) + (pending[it.id] ?? 0))

  function flush(id: string) {
    const delta = pendingRef.current[id] ?? 0
    delete pendingRef.current[id]
    if (!delta) return
    adjustConsumable(id, delta).then((r) => {
      setPending((p) => {
        const n = { ...p }
        n[id] = (n[id] ?? 0) - delta
        if (Math.abs(n[id]) < 1e-9) delete n[id]
        return n
      })
      if (r.error || r.quantity === undefined) {
        toast.error(r.error ?? 'Could not update stock')
        router.refresh()
        return
      }
      setConfirmed((c) => ({ ...c, [id]: r.quantity! }))
    })
  }

  function step(it: ConsumableRow, delta: number) {
    if (qtyOf(it) + delta < 0) return
    pendingRef.current[it.id] = (pendingRef.current[it.id] ?? 0) + delta
    setPending((p) => ({ ...p, [it.id]: (p[it.id] ?? 0) + delta }))
    clearTimeout(timers.current[it.id])
    timers.current[it.id] = setTimeout(() => flush(it.id), FLUSH_MS)
  }

  const groups = useMemo(() => {
    const map = new Map<string, ConsumableRow[]>()
    for (const it of items) {
      const k = it.location?.trim() || 'Other'
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(it)
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[0] === 'Other' ? 1 : b[0] === 'Other' ? -1 : a[0].localeCompare(b[0]),
    )
  }, [items])

  const lowCount = items.filter((it) => qtyOf(it) <= it.low_threshold).length
  const locations = useMemo(
    () => Array.from(new Set(items.map((i) => i.location).filter(Boolean) as string[])).sort(),
    [items],
  )

  async function handleDelete(it: ConsumableRow) {
    const ok = await confirm({ title: `Delete ${it.name}?`, confirmLabel: 'Delete', tone: 'danger' })
    if (!ok) return
    const r = await deleteConsumable(it.id)
    if (r.error) toast.error(r.error)
    else {
      toast.success(`${it.name} deleted`)
      router.refresh()
    }
  }

  return (
    <div>
      <PageHeader
        title="Consumables"
        description={
          lowCount > 0 ? (
            <span style={{ color: 'var(--color-red)' }}>
              {lowCount} item{lowCount === 1 ? '' : 's'} running low
            </span>
          ) : (
            'Stock levels for the things the house runs on.'
          )
        }
        actions={
          isAdmin ? (
            <Button variant="gold" icon={<Icon icon={Plus} size={16} />} onClick={() => setEditing('new')}>
              Add item
            </Button>
          ) : undefined
        }
      />

      {loadError && <div className="fg-msg-error mb-4">{loadError}</div>}

      {items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No consumables yet"
          body={isAdmin ? 'Add loo roll, bin bags, dishwasher tablets… and set a low-stock level for each.' : 'An admin can add items to track here.'}
          action={
            isAdmin ? (
              <Button variant="gold" onClick={() => setEditing('new')}>
                Add the first item
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.map(([loc, list]) => (
            <section key={loc} aria-labelledby={`loc-${loc}`}>
              <h2 id={`loc-${loc}`} className="fg-section-label">
                {loc}
              </h2>
              <ul className="space-y-2">
                {list.map((it) => {
                  const q = qtyOf(it)
                  const low = q <= it.low_threshold
                  return (
                    <li
                      key={it.id}
                      className="fg-card p-3 flex items-center gap-3 flex-wrap"
                      style={low ? { borderLeft: '4px solid var(--color-red)', background: 'var(--color-danger-soft)' } : undefined}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium flex items-center gap-2 flex-wrap" style={{ color: 'var(--color-ink)' }}>
                          {it.name}
                          {low && (
                            <span className="fg-pill fg-pill-red text-xs inline-flex items-center gap-1">
                              <Icon icon={TriangleAlert} size={12} /> Low
                            </span>
                          )}
                        </div>
                        <div className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
                          Alert at {fmtQty(it.low_threshold)} {it.unit}
                          {it.notes ? ` · ${it.notes}` : ''}
                        </div>
                      </div>
                      <div className="fg-counter" role="group" aria-label={`${it.name} quantity`}>
                        <button
                          type="button"
                          className="fg-counter-btn"
                          onClick={() => step(it, -1)}
                          disabled={q <= 0}
                          aria-label={`One fewer ${it.name}`}
                        >
                          <Icon icon={Minus} size={14} />
                        </button>
                        <span className="fg-counter-value" aria-live="polite" style={{ minWidth: 36 }}>
                          {fmtQty(q)}
                        </span>
                        <button type="button" className="fg-counter-btn" onClick={() => step(it, 1)} aria-label={`One more ${it.name}`}>
                          <Icon icon={Plus} size={14} />
                        </button>
                        <span className="fg-counter-label" style={{ marginLeft: 4, marginRight: 0 }}>
                          {it.unit}
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex gap-1">
                          <Button variant="subtle" size="sm" iconOnly aria-label={`Edit ${it.name}`} onClick={() => setEditing(it)}>
                            <Icon icon={Pencil} size={15} />
                          </Button>
                          <Button variant="subtle" size="sm" iconOnly aria-label={`Delete ${it.name}`} onClick={() => handleDelete(it)}>
                            <Icon icon={Trash2} size={15} />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <ItemDialog
          item={editing === 'new' ? null : editing}
          locations={locations}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null)
            toast.success(msg)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function ItemDialog({
  item,
  locations,
  onClose,
  onSaved,
}: {
  item: ConsumableRow | null
  locations: string[]
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const formRef = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await saveConsumable(item?.id ?? null, new FormData(e.currentTarget))
    setBusy(false)
    if (r.error) setError(r.error)
    else onSaved(item ? 'Item updated' : 'Item added')
  }

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={item ? `Edit ${item.name}` : 'Add item'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => formRef.current?.requestSubmit()} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form ref={formRef} onSubmit={submit} className="space-y-3">
        {error && (
          <div className="fg-msg-error" role="alert">
            {error}
          </div>
        )}
        <div>
          <label className="fg-label" htmlFor="c-name">
            Name
          </label>
          <input id="c-name" name="name" required maxLength={100} defaultValue={item?.name ?? ''} className="fg-input" placeholder="Toilet roll" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="fg-label" htmlFor="c-location">
              Location
            </label>
            <input
              id="c-location"
              name="location"
              maxLength={60}
              list="c-locations"
              defaultValue={item?.location ?? ''}
              className="fg-input"
              placeholder="Utility room"
            />
            <datalist id="c-locations">
              {locations.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="fg-label" htmlFor="c-unit">
              Unit
            </label>
            <input id="c-unit" name="unit" maxLength={20} defaultValue={item?.unit ?? 'each'} className="fg-input" placeholder="rolls" />
          </div>
          <div>
            <label className="fg-label" htmlFor="c-qty">
              In stock
            </label>
            <input id="c-qty" name="quantity" type="number" inputMode="decimal" min={0} step="any" defaultValue={item?.quantity ?? 0} className="fg-input" />
          </div>
          <div>
            <label className="fg-label" htmlFor="c-low">
              Low-stock alert at
            </label>
            <input id="c-low" name="low_threshold" type="number" inputMode="decimal" min={0} step="any" defaultValue={item?.low_threshold ?? 1} className="fg-input" />
          </div>
        </div>
        <div>
          <label className="fg-label" htmlFor="c-notes">
            Notes
          </label>
          <input id="c-notes" name="notes" maxLength={500} defaultValue={item?.notes ?? ''} className="fg-input" placeholder="Brand, where to buy…" />
        </div>
      </form>
    </Dialog>
  )
}
