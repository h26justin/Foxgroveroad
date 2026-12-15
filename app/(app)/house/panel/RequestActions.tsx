'use client'

import { useState } from 'react'
import { useConfirm } from '@/components/ui'
import {
  approveRequest,
  cancelApprovedBooking,
  declineRequest,
  deleteBookingPermanently,
  editRequestDates,
} from '../actions'
import { usePanelRunner } from './usePanelRunner'
import type { PanelRequest } from './types'

const SMALL_BTN = { width: 'auto', padding: '8px 14px' } as const

/** Admin actions for a request: approve/decline, edit dates, cancel, delete. */
export default function RequestActions({
  request,
  onClose,
}: {
  request: PanelRequest
  onClose: () => void
}) {
  const confirm = useConfirm()
  const { run, toast } = usePanelRunner()
  const [declineMode, setDeclineMode] = useState(false)
  const [declineReason, setDeclineReason] = useState('')
  const [editDatesMode, setEditDatesMode] = useState(false)
  const [newCheckIn, setNewCheckIn] = useState('')
  const [newCheckOut, setNewCheckOut] = useState('')

  const isPending = request.status === 'pending'
  const isApproved = request.status === 'approved'
  const isTerminal = request.status === 'cancelled' || request.status === 'declined'

  async function handleCancelBooking() {
    const ok = await confirm({
      title: 'Cancel this booking?',
      body: 'Guests will be removed and the dates freed up.',
      confirmLabel: 'Cancel booking',
      cancelLabel: 'Keep it',
      tone: 'danger',
    })
    if (!ok) return
    run(() => cancelApprovedBooking(request.id), onClose)
  }

  async function handleDeletePermanently() {
    const ok = await confirm({
      title: 'Permanently delete this booking?',
      body: 'This cannot be undone — all history will be lost.',
      confirmLabel: 'Delete entirely',
      tone: 'danger',
    })
    if (!ok) return
    run(() => deleteBookingPermanently(request.id), onClose)
  }

  function startEditDates() {
    setNewCheckIn(request.check_in)
    setNewCheckOut(request.check_out)
    setEditDatesMode(true)
  }

  function saveDates() {
    if (!newCheckIn || !newCheckOut) {
      toast.error('Pick both dates')
      return
    }
    if (newCheckIn >= newCheckOut) {
      toast.error('Check-out must be after check-in')
      return
    }
    run(
      () => editRequestDates(request.id, newCheckIn, newCheckOut),
      () => setEditDatesMode(false),
    )
  }

  return (
    <div className="fg-panel-section">
      {isPending && !declineMode && (
        <div className="flex gap-2 flex-wrap">
          <form action={approveRequest} className="flex-1">
            <input type="hidden" name="id" value={request.id} />
            <button type="submit" className="fg-btn-primary w-full">
              Approve
            </button>
          </form>
          <button
            type="button"
            onClick={() => setDeclineMode(true)}
            className="fg-btn-ghost"
            style={{ width: 'auto', padding: '10px 14px' }}
          >
            Decline…
          </button>
        </div>
      )}

      {isPending && declineMode && (
        <form action={declineRequest} className="space-y-2">
          <input type="hidden" name="id" value={request.id} />
          <label className="fg-label" htmlFor="decline-reason">
            Reason (optional, shared with the requester)
          </label>
          <textarea
            id="decline-reason"
            name="reason"
            rows={2}
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            className="fg-input"
            placeholder="e.g. Too short notice. Try again next week?"
            maxLength={300}
          />
          <div className="flex gap-2">
            <button type="submit" className="fg-btn-primary flex-1">
              Confirm decline
            </button>
            <button
              type="button"
              onClick={() => {
                setDeclineMode(false)
                setDeclineReason('')
              }}
              className="fg-btn-ghost"
              style={{ width: 'auto', padding: '10px 14px' }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isApproved && !editDatesMode && (
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={startEditDates} className="fg-btn-ghost text-xs" style={SMALL_BTN}>
            Edit dates
          </button>
          <button
            type="button"
            onClick={handleCancelBooking}
            className="fg-btn-ghost text-xs"
            style={{ ...SMALL_BTN, color: 'var(--color-red)' }}
          >
            Cancel booking
          </button>
        </div>
      )}

      {isApproved && editDatesMode && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="fg-label" htmlFor="edit-check-in">
                Check-in
              </label>
              <input
                id="edit-check-in"
                type="date"
                value={newCheckIn}
                onChange={(e) => setNewCheckIn(e.target.value)}
                className="fg-input"
              />
            </div>
            <div>
              <label className="fg-label" htmlFor="edit-check-out">
                Check-out
              </label>
              <input
                id="edit-check-out"
                type="date"
                value={newCheckOut}
                onChange={(e) => setNewCheckOut(e.target.value)}
                className="fg-input"
              />
            </div>
          </div>
          <p className="text-xs fg-mono" style={{ color: 'var(--color-muted)' }}>
            Bed assignments stay the same — only the dates change.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={saveDates}
              className="fg-btn-primary"
              style={{ width: 'auto', padding: '8px 16px' }}
            >
              Save new dates
            </button>
            <button type="button" onClick={() => setEditDatesMode(false)} className="fg-btn-ghost" style={SMALL_BTN}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {isTerminal && (
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDeletePermanently}
            className="fg-btn-ghost text-xs"
            style={{ ...SMALL_BTN, color: 'var(--color-red)' }}
          >
            Delete entirely
          </button>
          <span className="text-xs fg-mono" style={{ color: 'var(--color-muted)', alignSelf: 'center' }}>
            Removes the booking and its history. Cannot be undone.
          </span>
        </div>
      )}
    </div>
  )
}
