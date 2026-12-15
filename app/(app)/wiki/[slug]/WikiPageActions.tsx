'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { Button, Dialog, Icon, useConfirm, useToast } from '@/components/ui'
import { updatePage, deletePage } from '../actions'

export default function WikiPageActions({
  id,
  slug,
  title,
  body,
  isPinned,
}: {
  id: string
  slug: string
  title: string
  body: string
  isPinned: boolean
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const [deleting, startDelete] = useTransition()
  const [saving, startSave] = useTransition()
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(title)
  const [draftBody, setDraftBody] = useState(body)
  const [draftPinned, setDraftPinned] = useState(isPinned)
  const [error, setError] = useState<string | null>(null)

  function closeEditor() {
    setEditing(false)
    setDraftTitle(title)
    setDraftBody(body)
    setDraftPinned(isPinned)
    setError(null)
  }

  async function handleDelete() {
    const ok = await confirm({
      title: 'Delete this page?',
      body: 'This cannot be undone.',
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!ok) return
    startDelete(async () => {
      const r = await deletePage(id)
      if (r?.error) toast.error(r.error)
      // deletePage redirects to /wiki on success
    })
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    fd.set('id', id)
    setError(null)
    startSave(async () => {
      const r = await updatePage(fd)
      if (r.error) {
        setError(r.error)
        return
      }
      setEditing(false)
      toast.success('Page saved')
      if (r.slug && r.slug !== slug) router.push(`/wiki/${r.slug}`)
      else router.refresh()
    })
  }

  return (
    <>
      <div className="flex gap-2 items-center">
        <Button
          variant="ghost"
          size="sm"
          icon={<Icon icon={Pencil} size={16} />}
          onClick={() => {
            setEditing(true)
            setError(null)
          }}
        >
          Edit
        </Button>
        <Button
          variant="danger"
          size="sm"
          icon={<Icon icon={Trash2} size={16} />}
          onClick={handleDelete}
          loading={deleting}
        >
          Delete
        </Button>
      </div>

      <Dialog
        open={editing}
        onClose={closeEditor}
        dismissible={!saving}
        title="Edit page"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeEditor} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="wiki-edit-form" loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <form id="wiki-edit-form" className="space-y-3" onSubmit={handleSave}>
          <div>
            <label className="fg-label" htmlFor="wiki-edit-title">
              Title
            </label>
            <input
              id="wiki-edit-title"
              name="title"
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              required
              maxLength={200}
              className="fg-input"
            />
          </div>
          <div>
            <label className="fg-label" htmlFor="wiki-edit-body">
              Body
            </label>
            <textarea
              id="wiki-edit-body"
              name="body"
              rows={14}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              className="fg-input fg-mono"
              style={{ fontSize: 13 }}
              placeholder="Use # for headings, - for bullets, 1. for numbered lists. URLs auto-link."
            />
            <p className="fg-helptext">
              Tips: <code># Heading</code>, <code>## Sub-heading</code>, <code>- bullet</code>,{' '}
              <code>1. numbered</code>, blank line for paragraph break. Plain URLs auto-link.
            </p>
          </div>
          <label className="flex items-center gap-2 min-h-[44px]">
            <input
              type="checkbox"
              name="is_pinned"
              value="1"
              checked={draftPinned}
              onChange={(e) => setDraftPinned(e.target.checked)}
            />
            <span className="text-small">Pin to top of the list</span>
          </label>
          {error && (
            <div className="fg-msg-error" role="alert">
              {error}
            </div>
          )}
        </form>
      </Dialog>
    </>
  )
}
