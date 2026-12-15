import { notFound } from 'next/navigation'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { getFeatureFlags } from '@/lib/feature-flags'
import { listNotifications } from '@/lib/notifications'
import { PageHeader } from '@/components/ui'
import SchemaHint from '../SchemaHint'
import NotificationsClient from './NotificationsClient'

export const metadata = { title: 'Inbox' }

export default async function NotificationsPage() {
  const profile = await requireRole(APPROVED_ROLES)
  const [flags, { rows, missingTable }] = await Promise.all([
    getFeatureFlags(),
    listNotifications(profile.id),
  ])
  if (flags.notifications_inbox === false) notFound()

  const unread = rows.filter((r) => !r.read_at).length

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : 'You’re all caught up'}
      />
      <SchemaHint show={missingTable && profile.role === 'admin'} feature="Inbox" />
      <NotificationsClient initial={rows} />
    </>
  )
}
