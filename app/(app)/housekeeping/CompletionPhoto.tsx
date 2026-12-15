'use client'

import Image from 'next/image'
import { createContext, useContext, type ReactNode } from 'react'
import { Camera, X } from 'lucide-react'
import PhotoUpload from '../attachments/PhotoUpload'
import { Button, Icon } from '@/components/ui'

export type CompletionPhotoThumb = { id: string; url: string }

/**
 * Optional proof-of-work photo for a ticked turnover task
 * (attachments kind 'task_completion', entity_id = task_completions.id).
 * Admins see thumbnails; whoever can tick can add a photo.
 */
export default function CompletionPhoto({
  completionId,
  photos,
  isAdmin,
  canUpload,
}: {
  completionId: string
  photos: CompletionPhotoThumb[]
  isAdmin: boolean
  canUpload: boolean
}) {
  return (
    <span className="inline-flex items-center gap-1">
      {isAdmin &&
        photos.map((p) => (
          <a
            key={p.id}
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open completion photo"
            style={{ display: 'inline-block', width: 32, height: 32, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-warm)' }}
          >
            <Image src={p.url} alt="" width={64} height={64} sizes="32px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </a>
        ))}
      {!isAdmin && photos.length > 0 && (
        <span className="text-xs fg-mono inline-flex items-center gap-1" style={{ color: 'var(--color-muted)' }}>
          <Icon icon={Camera} size={12} label={`${photos.length} photo${photos.length === 1 ? '' : 's'}`} />
          {photos.length}
        </span>
      )}
      {canUpload && photos.length === 0 && (
        <PhotoUpload
          kind="task_completion"
          entityId={completionId}
          buttonLabel="📷 Photo"
          className="fg-btn-ghost text-xs"
        />
      )}
    </span>
  )
}

/** One-off prompt shown right after ticking a turnover task. */
export function CompletionPhotoPrompt({
  completionId,
  taskName,
  onDismiss,
}: {
  completionId: string
  taskName: string
  onDismiss: () => void
}) {
  return (
    <div
      role="status"
      className="fg-card p-3 mb-3 flex items-center gap-3 flex-wrap"
      style={{ background: 'var(--color-gold-tint)' }}
    >
      <Icon icon={Camera} size={18} />
      <span className="text-sm flex-1" style={{ color: 'var(--color-ink)' }}>
        Turnover done: <strong>{taskName}</strong>. Add a photo of the finished room?
      </span>
      <PhotoUpload
        kind="task_completion"
        entityId={completionId}
        buttonLabel="📷 Add photo"
        className="fg-btn-gold text-xs"
        onUploaded={onDismiss}
      />
      <Button variant="subtle" size="sm" iconOnly aria-label="Skip photo" onClick={onDismiss}>
        <Icon icon={X} size={16} />
      </Button>
    </div>
  )
}

type PhotosContextValue = {
  enabled: boolean
  photos: Record<string, CompletionPhotoThumb[]>
  isAdmin: boolean
  canUpload: boolean
}
const PhotosContext = createContext<PhotosContextValue>({ enabled: false, photos: {}, isAdmin: false, canUpload: false })

/** Lets deep rows (CompletedSection) read photo state without prop threading. */
export function CompletionPhotosProvider({ value, children }: { value: PhotosContextValue; children: ReactNode }) {
  return <PhotosContext.Provider value={value}>{children}</PhotosContext.Provider>
}

/** Photo control for one completed row; renders only for turnover tasks. */
export function CompletionPhotoSlot({ completionId, taskKind }: { completionId: string; taskKind: string | null | undefined }) {
  const ctx = useContext(PhotosContext)
  if (!ctx.enabled || taskKind !== 'turnover') return null
  return (
    <CompletionPhoto
      completionId={completionId}
      photos={ctx.photos[completionId] ?? []}
      isAdmin={ctx.isAdmin}
      canUpload={ctx.canUpload}
    />
  )
}
