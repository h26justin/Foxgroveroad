'use client'

import Image from 'next/image'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Button, Dialog, Icon, useConfirm, useToast } from '@/components/ui'
import { deleteAttachment } from './actions'
import type { AttachmentWithUrl } from '@/lib/attachments'

/**
 * Display a grid of attachment thumbnails. Click a thumb → opens a
 * photo viewer dialog. The uploader (and admins) see a delete button on
 * each thumb.
 *
 * Pass attachments fetched server-side (with signed URLs already attached).
 */
export default function AttachmentGallery({
  attachments,
  currentUserId,
  isAdmin,
  emptyHint,
}: {
  attachments: AttachmentWithUrl[]
  currentUserId: string
  isAdmin: boolean
  emptyHint?: string
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const confirm = useConfirm()
  const toast = useToast()

  function canDelete(a: AttachmentWithUrl): boolean {
    return isAdmin || a.created_by === currentUserId
  }

  async function handleDelete(a: AttachmentWithUrl) {
    const ok = await confirm({ title: 'Delete this photo?', confirmLabel: 'Delete', tone: 'danger' })
    if (!ok) return
    setDeleting(a.id)
    try {
      const r = await deleteAttachment(a.id)
      if (r.error) {
        toast.error(r.error)
        return
      }
      toast.success('Photo deleted')
      startTransition(() => router.refresh())
    } finally {
      setDeleting(null)
    }
  }

  if (attachments.length === 0) {
    return emptyHint ? <div className="text-meta fg-muted">{emptyHint}</div> : null
  }

  return (
    <>
      <div className="fg-attachment-grid">
        {attachments.map((a, idx) => (
          <div key={a.id} className="fg-attachment-thumb">
            <button
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="fg-attachment-thumb-button"
              aria-label={a.caption ? `View photo: ${a.caption}` : `View photo ${idx + 1}`}
            >
              {/* Use Image for srcset + WebP/AVIF conversion. width/height
                  are sizing hints — CSS in fg-attachment-thumb-button img
                  controls actual display. */}
              <Image
                src={a.signed_url}
                alt={a.caption ?? ''}
                width={400}
                height={400}
                sizes="(max-width: 640px) 50vw, 200px"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </button>
            {canDelete(a) && (
              <button
                type="button"
                onClick={() => handleDelete(a)}
                disabled={deleting === a.id}
                className="fg-attachment-thumb-delete"
                aria-label="Delete photo"
              >
                <Icon icon={X} size={14} />
              </button>
            )}
            {a.caption && <div className="fg-attachment-thumb-caption">{a.caption}</div>}
          </div>
        ))}
      </div>

      <Lightbox
        attachments={attachments}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />
    </>
  )
}

/** Photo viewer built on the shared <Dialog> (focus trap, Escape, focus return). */
function Lightbox({
  attachments,
  index,
  onIndexChange,
  onClose,
}: {
  attachments: AttachmentWithUrl[]
  index: number | null
  onIndexChange: (i: number) => void
  onClose: () => void
}) {
  const current = index !== null ? attachments[index] : undefined
  const hasPrev = index !== null && index > 0
  const hasNext = index !== null && index < attachments.length - 1
  const many = attachments.length > 1

  return (
    <Dialog
      open={!!current}
      onClose={onClose}
      size="lg"
      mobile="center"
      className="fg-photo-dialog"
      title={current?.caption || (many && index !== null ? `Photo ${index + 1} of ${attachments.length}` : 'Photo')}
      footer={
        many ? (
          <>
            <Button
              variant="ghost"
              onClick={() => index !== null && onIndexChange(index - 1)}
              disabled={!hasPrev}
              icon={<Icon icon={ChevronLeft} size={18} />}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              onClick={() => index !== null && onIndexChange(index + 1)}
              disabled={!hasNext}
              iconRight={<Icon icon={ChevronRight} size={18} />}
            >
              Next
            </Button>
          </>
        ) : undefined
      }
    >
      {current && (
        <div
          className="fg-photo-dialog-frame"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' && hasPrev && index !== null) onIndexChange(index - 1)
            if (e.key === 'ArrowRight' && hasNext && index !== null) onIndexChange(index + 1)
          }}
          tabIndex={-1}
        >
          <Image
            src={current.signed_url}
            alt={current.caption ?? ''}
            width={1600}
            height={1200}
            sizes="100vw"
            style={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '70vh' }}
          />
        </div>
      )}
    </Dialog>
  )
}
