'use client'

import { useState, useTransition, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, MessageSquare, Pencil, Trash2, TriangleAlert, Wallet } from 'lucide-react'
import { Button, EmptyState, Icon, PageHeader, useConfirm, useToast } from '@/components/ui'
import { submitWeekHours, updatePayRates, deleteWeekHours } from './actions'

type Rates = {
  linda_hourly: number
  sam_hourly: number
  linda_bonus_per_sam_hour: number
  updated_at: string | null
}

type Week = {
  id: string
  week_start_date: string
  linda_hours: number
  sam_hours: number
  linda_hourly_at_submit: number
  sam_hourly_at_submit: number
  linda_bonus_per_sam_hour_at_submit: number
  notes: string | null
  submitted_at: string
  submitter_name: string
}

/**
 * Find the most recent Monday on or before today, in YYYY-MM-DD form.
 */
function mostRecentMondayISO(): string {
  const d = new Date()
  // JS getDay: 0=Sun, 1=Mon, ... 6=Sat. We want to step back to Monday.
  const day = d.getDay()
  const daysSinceMon = day === 0 ? 6 : day - 1
  d.setDate(d.getDate() - daysSinceMon)
  // v45: format from local getters — toISOString().slice(0,10) returns
  // UTC which can be a day behind for BST evening hours.
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Format a YYYY-MM-DD into "Mon 28 Apr 2026 → Sun 4 May 2026".
 */
function formatWeekRange(monIso: string): string {
  const mon = new Date(monIso + 'T00:00:00')
  const sun = new Date(mon)
  sun.setDate(sun.getDate() + 6)
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  return `${fmt(mon)} → ${fmt(sun)}`
}

function formatGBP(amount: number): string {
  return `£${amount.toFixed(2)}`
}

/**
 * Compute pay for a (lindaHours, samHours, rates) tuple. Pure function
 * — used both at-submit time and for live preview.
 */
function computePay(
  lindaHours: number,
  samHours: number,
  rates: { linda_hourly: number; sam_hourly: number; linda_bonus_per_sam_hour: number }
) {
  const lindaBase = lindaHours * rates.linda_hourly
  const lindaBonus = samHours * rates.linda_bonus_per_sam_hour
  const lindaPay = lindaBase + lindaBonus
  const samPay = samHours * rates.sam_hourly
  const total = lindaPay + samPay
  return { lindaBase, lindaBonus, lindaPay, samPay, total }
}

export default function PayClient({
  currentRates,
  weeks,
}: {
  currentRates: Rates
  weeks: Week[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const confirm = useConfirm()
  const toast = useToast()

  // Form state for new/edit week
  const [weekStart, setWeekStart] = useState(mostRecentMondayISO())
  const [lindaHoursStr, setLindaHoursStr] = useState('')
  const [samHoursStr, setSamHoursStr] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [logError, setLogError] = useState<string | null>(null)
  const [logSuccess, setLogSuccess] = useState<string | null>(null)

  // Rates editor (collapsed by default)
  const [editingRates, setEditingRates] = useState(false)
  const [rateLinda, setRateLinda] = useState(String(currentRates.linda_hourly))
  const [rateSam, setRateSam] = useState(String(currentRates.sam_hourly))
  const [rateBonus, setRateBonus] = useState(
    String(currentRates.linda_bonus_per_sam_hour)
  )
  const [ratesError, setRatesError] = useState<string | null>(null)

  // Live preview of pay as you type
  const livePreview = useMemo(() => {
    const lh = Number(lindaHoursStr) || 0
    const sh = Number(samHoursStr) || 0
    return computePay(lh, sh, currentRates)
  }, [lindaHoursStr, samHoursStr, currentRates])

  // Total spend across all logged weeks (using snapshot rates)
  const totalLogged = useMemo(() => {
    return weeks.reduce(
      (acc, w) => {
        const p = computePay(w.linda_hours, w.sam_hours, {
          linda_hourly: w.linda_hourly_at_submit,
          sam_hourly: w.sam_hourly_at_submit,
          linda_bonus_per_sam_hour: w.linda_bonus_per_sam_hour_at_submit,
        })
        acc.linda += p.lindaPay
        acc.sam += p.samPay
        acc.total += p.total
        acc.lindaHours += w.linda_hours
        acc.samHours += w.sam_hours
        return acc
      },
      { linda: 0, sam: 0, total: 0, lindaHours: 0, samHours: 0 }
    )
  }, [weeks])

  // Did user pick a week that's already been logged? (so we know to say "edit" not "submit")
  const existingForWeek = useMemo(
    () => weeks.find((w) => w.week_start_date === weekStart),
    [weeks, weekStart]
  )

  // Quick week-shifting buttons
  function shiftWeek(deltaWeeks: number) {
    // v45: UTC arithmetic, otherwise BST evening clicks shift by 1 day.
    const d = new Date(weekStart + 'T00:00:00Z')
    d.setUTCDate(d.getUTCDate() + deltaWeeks * 7)
    setWeekStart(d.toISOString().slice(0, 10))
  }

  function loadFromExisting() {
    if (!existingForWeek) return
    setLindaHoursStr(String(existingForWeek.linda_hours))
    setSamHoursStr(String(existingForWeek.sam_hours))
    setNotes(existingForWeek.notes ?? '')
  }

  async function handleSubmit() {
    setLogError(null)
    setLogSuccess(null)

    // Validate as Monday on the client too — friendlier than server bounce
    const d = new Date(weekStart + 'T00:00:00')
    if (Number.isNaN(d.getTime()) || d.getDay() !== 1) {
      setLogError('Pick a Monday for the week start date')
      return
    }
    const lh = Number(lindaHoursStr)
    const sh = Number(samHoursStr)
    if (!Number.isFinite(lh) || lh < 0) {
      setLogError("Linda's hours must be a non-negative number")
      return
    }
    if (!Number.isFinite(sh) || sh < 0) {
      setLogError("Sam's hours must be a non-negative number")
      return
    }

    setBusy(true)
    const fd = new FormData()
    fd.append('week_start_date', weekStart)
    fd.append('linda_hours', String(lh))
    fd.append('sam_hours', String(sh))
    if (notes) fd.append('notes', notes)
    const result = await submitWeekHours(fd)
    setBusy(false)
    if (result.error) {
      setLogError(result.error)
      return
    }
    setLogSuccess(
      existingForWeek
        ? 'Week updated.'
        : 'Week logged. Pay calculated.'
    )
    setLindaHoursStr('')
    setSamHoursStr('')
    setNotes('')
    startTransition(() => router.refresh())
  }

  async function handleSaveRates() {
    setRatesError(null)
    const fd = new FormData()
    fd.append('linda_hourly', rateLinda)
    fd.append('sam_hourly', rateSam)
    fd.append('linda_bonus_per_sam_hour', rateBonus)
    setBusy(true)
    const result = await updatePayRates(fd)
    setBusy(false)
    if (result.error) {
      setRatesError(result.error)
      return
    }
    setEditingRates(false)
    startTransition(() => router.refresh())
  }

  async function handleDeleteWeek(week: Week) {
    const ok = await confirm({
      title: `Delete the hours logged for ${formatWeekRange(week.week_start_date)}?`,
      body: 'This cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    const result = await deleteWeekHours(week.week_start_date)
    setBusy(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success('Week deleted')
    startTransition(() => router.refresh())
  }

  return (
    <div>
      <PageHeader title="Pay" description="Log cleaner hours each week and track total spend." />

      {/* Current rates summary + edit */}
      <section className="fg-card p-4 mb-6">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <h2 className="fg-section-title" style={{ marginBottom: 0 }}>
            Current rates
          </h2>
          {!editingRates && (
            <Button variant="ghost" size="sm" onClick={() => setEditingRates(true)} icon={<Icon icon={Pencil} size={16} />}>
              Edit rates
            </Button>
          )}
        </div>

        {!editingRates ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <RateDisplay label="Linda hourly" value={`£${currentRates.linda_hourly}/hr`} />
            <RateDisplay label="Sam hourly"   value={`£${currentRates.sam_hourly}/hr`} />
            <RateDisplay
              label="Linda bonus per Sam-hour"
              value={`£${currentRates.linda_bonus_per_sam_hour}/hr`}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="fg-label" htmlFor="rate-linda">
                  Linda hourly (£)
                </label>
                <input
                  id="rate-linda"
                  type="number"
                  step="0.01"
                  min="0"
                  value={rateLinda}
                  onChange={(e) => setRateLinda(e.target.value)}
                  className="fg-input"
                />
              </div>
              <div>
                <label className="fg-label" htmlFor="rate-sam">
                  Sam hourly (£)
                </label>
                <input
                  id="rate-sam"
                  type="number"
                  step="0.01"
                  min="0"
                  value={rateSam}
                  onChange={(e) => setRateSam(e.target.value)}
                  className="fg-input"
                />
              </div>
              <div>
                <label className="fg-label" htmlFor="rate-bonus">
                  Linda bonus per Sam-hour (£)
                </label>
                <input
                  id="rate-bonus"
                  type="number"
                  step="0.01"
                  min="0"
                  value={rateBonus}
                  onChange={(e) => setRateBonus(e.target.value)}
                  className="fg-input"
                />
              </div>
            </div>
            {ratesError && <div className="fg-msg-error">{ratesError}</div>}
            <p className="text-meta fg-muted">
              Past weeks keep their original rates. Only future submissions
              use the new ones.
            </p>
            <div className="flex gap-2">
              <Button variant="gold" onClick={handleSaveRates} loading={busy}>
                Save rates
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setEditingRates(false)
                  setRateLinda(String(currentRates.linda_hourly))
                  setRateSam(String(currentRates.sam_hourly))
                  setRateBonus(String(currentRates.linda_bonus_per_sam_hour))
                  setRatesError(null)
                }}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Log a week */}
      <section className="fg-card p-4 mb-6">
        <h2 className="fg-section-title">{existingForWeek ? 'Edit week' : 'Log a week'}</h2>

        {/* v43: one-line summary of the rates the hours below will be
            multiplied by. Saves admin from having to open the rates
            editor just to check what's current. */}
        <div
          className="mb-4 text-meta flex items-center gap-2 flex-wrap fg-muted rounded-[10px] px-3 py-1"
          style={{ background: 'var(--color-neutral-soft)' }}
        >
          <span>Rates:</span>
          <span className="fg-ink fg-num">
            Linda {formatGBP(currentRates.linda_hourly)}/h
          </span>
          <span aria-hidden>·</span>
          <span className="fg-ink fg-num">
            Sam {formatGBP(currentRates.sam_hourly)}/h
          </span>
          <span aria-hidden>·</span>
          <span className="fg-ink fg-num">
            +{formatGBP(currentRates.linda_bonus_per_sam_hour)}/h Linda bonus per Sam-hour
          </span>
          <Button variant="subtle" size="sm" onClick={() => setEditingRates(!editingRates)} className="ml-auto">
            {editingRates ? 'Hide rates' : 'Edit rates'}
          </Button>
        </div>

        {/* Week selector */}
        <div className="mb-4">
          <label className="fg-label" htmlFor="pay-week-start">
            Week starting (Monday)
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="ghost" iconOnly onClick={() => shiftWeek(-1)} aria-label="Previous week">
              <Icon icon={ChevronLeft} size={18} />
            </Button>
            <input
              id="pay-week-start"
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
              className="fg-input"
              style={{ flex: '0 0 auto', width: 170 }}
            />
            <Button variant="ghost" iconOnly onClick={() => shiftWeek(1)} aria-label="Next week">
              <Icon icon={ChevronRight} size={18} />
            </Button>
            <Button variant="ghost" onClick={() => setWeekStart(mostRecentMondayISO())}>
              This week
            </Button>
          </div>
          <div
            className="text-meta mt-1 fg-muted"
          >
            {formatWeekRange(weekStart)}
          </div>
          {existingForWeek && (
            <div className="fg-callout fg-callout--warn mt-2">
              <Icon icon={TriangleAlert} size={16} />
              <div>
                This week already has hours logged.{' '}
                <button type="button" onClick={loadFromExisting} className="fg-link">
                  Load existing values
                </button>
                , then submitting will overwrite.
              </div>
            </div>
          )}
        </div>

        {/* Hours inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="fg-label" htmlFor="pay-linda-hours">
              Linda&rsquo;s hours
            </label>
            <input
              id="pay-linda-hours"
              type="number"
              step="0.25"
              min="0"
              max="168"
              value={lindaHoursStr}
              onChange={(e) => setLindaHoursStr(e.target.value)}
              className="fg-input"
              placeholder="e.g. 22"
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="pay-sam-hours">
              Sam&rsquo;s hours
            </label>
            <input
              id="pay-sam-hours"
              type="number"
              step="0.25"
              min="0"
              max="168"
              value={samHoursStr}
              onChange={(e) => setSamHoursStr(e.target.value)}
              className="fg-input"
              placeholder="e.g. 18"
            />
          </div>
        </div>

        <div className="mb-3">
          <label className="fg-label" htmlFor="pay-notes">
            Notes (optional)
          </label>
          <textarea
            id="pay-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="fg-input"
            placeholder="e.g. Sam was off Wednesday"
            maxLength={1000}
          />
        </div>

        {/* Live pay preview */}
        {(Number(lindaHoursStr) > 0 || Number(samHoursStr) > 0) && (
          <div
            className="fg-card p-3 mb-3"
            style={{ background: 'var(--color-gold-tint)', borderColor: 'var(--color-gold-border)' }}
          >
            <div className="fg-section-label mb-2">Estimated pay</div>
            <div className="space-y-1 text-small">
              <PayLine
                label={`Linda — ${Number(lindaHoursStr) || 0} hrs × £${currentRates.linda_hourly}`}
                value={formatGBP(livePreview.lindaBase)}
              />
              {livePreview.lindaBonus > 0 && (
                <PayLine
                  label={`Linda — bonus (${Number(samHoursStr) || 0} × £${currentRates.linda_bonus_per_sam_hour})`}
                  value={formatGBP(livePreview.lindaBonus)}
                />
              )}
              <PayLine
                label={`Sam — ${Number(samHoursStr) || 0} hrs × £${currentRates.sam_hourly}`}
                value={formatGBP(livePreview.samPay)}
              />
              <div
                style={{ borderTop: '1px solid var(--color-border)', marginTop: 6, paddingTop: 6 }}
              >
                <PayLine label="Linda total" value={formatGBP(livePreview.lindaPay)} bold />
                <PayLine label="Sam total"   value={formatGBP(livePreview.samPay)} bold />
                <PayLine
                  label="Week total"
                  value={formatGBP(livePreview.total)}
                  bold
                  emphasis
                />
              </div>
            </div>
          </div>
        )}

        {logError && <div className="fg-msg-error mb-3">{logError}</div>}
        {logSuccess && <div className="fg-msg-success mb-3">{logSuccess}</div>}

        <Button variant="gold" onClick={handleSubmit} loading={busy}>
          {existingForWeek ? 'Overwrite week' : 'Log week'}
        </Button>
      </section>

      {/* Totals */}
      {weeks.length > 0 && (
        <section className="fg-card p-4 mb-6" style={{ background: 'var(--color-card)' }}>
          <h2 className="fg-section-title">Total to date</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <RateDisplay
              label={`Linda (${totalLogged.lindaHours.toFixed(2)} hrs)`}
              value={formatGBP(totalLogged.linda)}
            />
            <RateDisplay
              label={`Sam (${totalLogged.samHours.toFixed(2)} hrs)`}
              value={formatGBP(totalLogged.sam)}
            />
            <RateDisplay
              label={`${weeks.length} week${weeks.length === 1 ? '' : 's'} total`}
              value={formatGBP(totalLogged.total)}
            />
          </div>
        </section>
      )}

      {/* Past weeks */}
      <section>
        <h2 className="fg-section-title">Logged weeks</h2>
        {weeks.length === 0 ? (
          <EmptyState icon={Wallet} compact headingLevel={3} title="No weeks logged yet" body="Use the form above." />
        ) : (
          <div className="space-y-2">
            {weeks.map((w) => {
              const pay = computePay(w.linda_hours, w.sam_hours, {
                linda_hourly: w.linda_hourly_at_submit,
                sam_hourly: w.sam_hourly_at_submit,
                linda_bonus_per_sam_hour: w.linda_bonus_per_sam_hour_at_submit,
              })
              return (
                <div key={w.id} className="fg-card p-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap mb-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lead fg-ink">{formatWeekRange(w.week_start_date)}</h3>
                      <div
                        className="text-meta mt-1 fg-muted"
                      >
                        Linda {w.linda_hours} hrs · Sam {w.sam_hours} hrs ·
                        rates £{w.linda_hourly_at_submit}/£
                        {w.sam_hourly_at_submit}/£
                        {w.linda_bonus_per_sam_hour_at_submit} ·
                        logged by {w.submitter_name}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lead font-semibold fg-ink fg-num">{formatGBP(pay.total)}</div>
                      <div
                        className="text-meta fg-muted"
                      >
                        L {formatGBP(pay.lindaPay)} · S{' '}
                        {formatGBP(pay.samPay)}
                      </div>
                    </div>
                  </div>
                  {w.notes && (
                    <div
                      className="text-small px-3 py-2 mt-2 rounded-[10px] fg-ink flex items-start gap-2"
                      style={{ background: 'var(--color-neutral-soft)' }}
                    >
                      <Icon icon={MessageSquare} size={14} className="fg-muted mt-0.5" />
                      <span>{w.notes}</span>
                    </div>
                  )}
                  <div className="flex gap-2 mt-2 flex-wrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Icon icon={Pencil} size={16} />}
                      onClick={() => {
                        setWeekStart(w.week_start_date)
                        setLindaHoursStr(String(w.linda_hours))
                        setSamHoursStr(String(w.sam_hours))
                        setNotes(w.notes ?? '')
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={<Icon icon={Trash2} size={16} />}
                      onClick={() => handleDeleteWeek(w)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function RateDisplay({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-meta fg-muted">{label}</div>
      <div className="text-title font-semibold fg-ink fg-num">{value}</div>
    </div>
  )
}

function PayLine({
  label,
  value,
  bold,
  emphasis,
}: {
  label: string
  value: string
  bold?: boolean
  emphasis?: boolean
}) {
  return (
    <div
      className="flex items-baseline justify-between gap-2"
      style={{
        fontWeight: bold ? 600 : 400,
        color: emphasis ? 'var(--color-gold-text)' : 'var(--color-ink)',
      }}
    >
      <span className={`text-meta ${emphasis ? 'fg-tone-gold' : 'fg-muted'}`}>{label}</span>
      <span className="fg-num">{value}</span>
    </div>
  )
}
