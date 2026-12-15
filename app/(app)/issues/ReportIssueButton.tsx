'use client'

import { useState, useTransition, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Camera, TriangleAlert } from 'lucide-react'
import { createIssue, requestIssueTriage } from './actions'
import { uploadAttachment } from '../attachments/actions'
import { Button, Dialog, Icon, useToast } from '@/components/ui'
import { ISSUE_PRIORITIES, type IssuePriority } from '@/lib/types/new-tables'

const MAX_DIMENSION = 1600
const JPEG_QUALITY = 0.85

const PRIORITY_LABEL: Record<IssuePriority, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }
const PRIORITY_PILL: Record<IssuePriority, string> = {
  low: 'fg-pill fg-pill-muted',
  normal: 'fg-pill fg-pill-blue',
  high: 'fg-pill fg-pill-amber',
  urgent: 'fg-pill fg-pill-red',
}

/**
 * "Report issue" trigger + dialog. The reporter describes the problem,
 * optionally picks a priority and takes a photo, and submits.
 *
 * Photo upload happens in two phases:
 *   1. createIssue() returns the new issue's id
 *   2. if a photo is selected, uploadAttachment() with kind='issue', then
 *      requestIssueTriage() so the AI (when enabled) can see the photo.
 *
 * If the photo upload fails after the issue is created, the issue still
 * exists — the dialog closes with an error toast (no retry, so no
 * duplicate issue) and triage still runs without the photo.
 */
export default function ReportIssueButton({
  roomId,
  roomName,
  rooms,
  buttonClassName = 'text-xs fg-mono',
  buttonStyle,
  buttonLabel,
  variant = 'link',
  showPriority = true,
}: {
  roomId?: string
  roomName?: string
  /**
   * If provided, the dialog renders a room picker rather than using a
   * fixed roomId. Pass an array of {id, name, floor?} sorted in the
   * order you want them displayed.
   */
  rooms?: { id: string; name: string; floor?: number }[]
  buttonClassName?: string
  buttonStyle?: React.CSSProperties
  buttonLabel?: string
  /** 'link' = small amber text trigger; 'button' = standard gold Button. */
  variant?: 'link' | 'button'
  /** Show the priority picker (hide before db/11 is applied). */
  showPriority?: boolean
}) {
  const router = useRouter()
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [pickedRoomId, setPickedRoomId] = useState<string>(roomId ?? '')
  const [priority, setPriority] = useState<IssuePriority | ''>('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const effectiveRoomId = roomId ?? pickedRoomId
  const effectiveRoomName =
    roomName ?? (pickedRoomId ? rooms?.find((r) => r.id === pickedRoomId)?.name ?? '' : '')

  function reset() {
    setDescription('')
    setPhotoFile(null)
    setPriority('')
    setError(null)
    if (!roomId) setPickedRoomId('')
  }

  function close() {
    if (busy) return
    setOpen(false)
    reset()
  }

  function handlePhotoChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please pick an image file')
      return
    }
    setPhotoFile(file)
  }

  async function handleSubmit() {
    setError(null)
    const trimmed = description.trim()
    if (!trimmed) {
      setError('Please describe the issue')
      return
    }
    if (!effectiveRoomId) {
      setError('Please pick a room')
      return
    }
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('description', trimmed)
      fd.append('room_id', effectiveRoomId)
      if (priority) fd.append('priority', priority)
      if (photoFile) fd.append('has_photo', '1')
      const result = await createIssue(fd)
      if (result.error || !result.issue_id) {
        setError(result.error ?? 'Failed to report issue')
        setBusy(false)
        return
      }
      const issueId = result.issue_id

      // The issue now exists. From here on, never leave the dialog open for
      // a retry — re-submitting would create a duplicate issue (and
      // re-notify admins). A photo failure is reported and the dialog closes.
      let photoError: string | null = null
      if (photoFile) {
        try {
          const downscaled = await downscaleImage(photoFile)
          const photoFd = new FormData()
          photoFd.append('file', downscaled, downscaled.name)
          photoFd.append('kind', 'issue')
          photoFd.append('entity_id', issueId)
          const uploadResult = await uploadAttachment(photoFd)
          if (uploadResult.error) photoError = uploadResult.error
        } catch (err: unknown) {
          photoError = err instanceof Error ? err.message : 'unknown error'
        }
        // Fire-and-forget: AI triage runs after the response on the server.
        // createIssue skipped it because a photo was expected, so run it
        // whether or not the photo made it.
        void requestIssueTriage(issueId, !priority).catch(() => {})
      }

      setOpen(false)
      reset()
      setBusy(false)
      if (photoError) {
        toast.error(`Issue reported, but the photo failed to upload: ${photoError}`)
      } else {
        toast.success('Issue reported — thanks')
      }
      startTransition(() => router.refresh())
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to report issue')
      setBusy(false)
    }
  }

  const trigger =
    variant === 'button' ? (
      <Button variant="gold" icon={<Icon icon={TriangleAlert} size={16} />} onClick={() => setOpen(true)}>
        {buttonLabel ?? 'Report issue'}
      </Button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClassName}
        style={{
          color: 'var(--color-amber)',
          textDecoration: 'underline',
          textUnderlineOffset: 3,
          ...buttonStyle,
        }}
      >
        {buttonLabel ?? (
          <span className="inline-flex items-center gap-1">
            <Icon icon={TriangleAlert} size={14} />
            Report issue
          </span>
        )}
      </button>
    )

  return (
    <>
      {trigger}
      <Dialog
        open={open}
        onClose={close}
        dismissible={!busy}
        title="Report issue"
        description={effectiveRoomName || undefined}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="gold" onClick={handleSubmit} loading={busy}>
              Report
            </Button>
          </>
        }
      >
        {error && (
          <div className="fg-msg-error mb-3" role="alert">
            {error}
          </div>
        )}

        {!roomId && rooms && rooms.length > 0 && (
          <div className="mb-3">
            <label className="fg-label" htmlFor="report-room">
              Which room?
            </label>
            <select
              id="report-room"
              value={pickedRoomId}
              onChange={(e) => setPickedRoomId(e.target.value)}
              className="fg-input"
              disabled={busy}
            >
              <option value="">— pick a room —</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <label className="fg-label" htmlFor="report-description">
          What&apos;s wrong?
        </label>
        <textarea
          id="report-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="fg-input"
          placeholder="e.g. Toilet running, won't stop"
          maxLength={2000}
          disabled={busy}
        />

        {showPriority && (
          <fieldset className="mt-3">
            <legend className="fg-label">How urgent? (optional)</legend>
            <div className="flex gap-2 flex-wrap">
              {ISSUE_PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={priority === p}
                  onClick={() => setPriority(priority === p ? '' : p)}
                  disabled={busy}
                  className={`${PRIORITY_PILL[p]} text-xs`}
                  style={{
                    cursor: 'pointer',
                    outline: priority === p ? '2px solid var(--color-ink)' : undefined,
                    outlineOffset: 2,
                  }}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-3">
          <span className="fg-label">Photo (optional)</span>
          {photoFile ? (
            <div className="text-meta fg-muted flex items-center gap-2">
              <Icon icon={Camera} size={14} />
              <span className="truncate">{photoFile.name}</span>
              <Button variant="subtle" size="sm" onClick={() => setPhotoFile(null)} disabled={busy}>
                Remove
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              icon={<Icon icon={Camera} size={14} />}
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              Add photo
            </Button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChosen}
            style={{ display: 'none' }}
          />
        </div>
      </Dialog>
    </>
  )
}

// Image downscale (same logic as PhotoUpload — duplicated rather than
// shared because it's small and keeps each component self-contained)
async function downscaleImage(file: File): Promise<File> {
  const dataUrl = await readAsDataURL(file)
  const img = await loadImage(dataUrl)

  const longEdge = Math.max(img.width, img.height)
  const scale = longEdge > MAX_DIMENSION ? MAX_DIMENSION / longEdge : 1
  const targetW = Math.round(img.width * scale)
  const targetH = Math.round(img.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not available')

  ctx.drawImage(img, 0, 0, targetW, targetH)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
  )
  if (!blob) throw new Error('Failed to encode image')

  const baseName = file.name.replace(/\.[^.]+$/, '')
  return new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = src
  })
}
