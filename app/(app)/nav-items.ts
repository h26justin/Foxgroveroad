import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Coins,
  House,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  NotebookTabs,
  PoundSterling,
  ScrollText,
  Settings,
  Shirt,
  Sparkles,
  TriangleAlert,
  Users,
  Luggage,
  Package,
  Wrench,
  ChartColumn,
  Search,
  Bell,
  PartyPopper,
  Thermometer,
  type LucideIcon,
} from 'lucide-react'

/**
 * Single source of truth for navigation, shared by the desktop TopNav
 * and the mobile BottomNav. Add new destinations here (gate them with
 * a feature flag / user pref) and both navs pick them up.
 */

export type UserPrefs = {
  show_expenses: boolean
  show_contacts: boolean
  show_chat: boolean
  show_wiki: boolean
  email_notifications: boolean
}

export type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  /** Path prefix that marks this item active. */
  match: string
  badge?: number
}

export type NavInput = {
  role: string
  pendingCount: number
  openIssueCount: number
  /** Unread inbox notifications for the current user. */
  unreadCount?: number
  featureFlags: Record<string, boolean>
  userPrefs: UserPrefs
}

export type NavModel = {
  /** Daily destinations, 4–5 per role. Desktop shows all; mobile shows the first 4. */
  primary: NavItem[]
  /** "More" → Sections. */
  sections: NavItem[]
  /** "More" → Admin tools. */
  admin: NavItem[]
}

export const SETTINGS_ITEM: NavItem = {
  href: '/settings',
  label: 'Settings',
  icon: Settings,
  match: '/settings',
}

export function isActive(item: Pick<NavItem, 'match'>, pathname: string) {
  return pathname === item.match || pathname.startsWith(`${item.match}/`)
}

export function buildNav({
  role,
  pendingCount,
  openIssueCount,
  unreadCount = 0,
  featureFlags,
  userPrefs,
}: NavInput): NavModel {
  const isAdmin = role === 'admin'
  const isCleaner = role === 'cleaner'
  const flagOn = (name: string) => featureFlags[name] !== false
  const pendingBadge = isAdmin && pendingCount > 0 ? pendingCount : undefined
  const issueBadge = openIssueCount > 0 ? openIssueCount : undefined

  // ─── PRIMARY ─── routes people land on several times a day.
  const primary: NavItem[] = []
  if (!isCleaner) {
    primary.push({ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, match: '/dashboard', badge: pendingBadge })
  }
  primary.push({ href: '/house', label: 'House', icon: House, match: '/house', badge: pendingBadge })
  if (isCleaner || isAdmin) {
    primary.push({ href: '/housekeeping', label: 'Housekeeping', icon: Sparkles, match: '/housekeeping' })
  }
  if (!isCleaner) {
    primary.push({ href: '/bookings', label: 'Bookings', icon: CalendarDays, match: '/bookings' })
  }
  // Cleaners get Issues primary; admins get it under More.
  if (isCleaner && flagOn('issues')) {
    primary.push({ href: '/issues', label: 'Issues', icon: TriangleAlert, match: '/issues', badge: issueBadge })
  }
  if (userPrefs.show_chat) {
    primary.push({ href: '/chat', label: 'Chat', icon: MessageCircle, match: '/chat' })
  }

  // ─── MORE → Sections ───
  const sections: NavItem[] = []
  if (flagOn('gatherings')) {
    sections.push({ href: '/gatherings', label: 'Gatherings', icon: PartyPopper, match: '/gatherings' })
  }
  if (flagOn('notifications_inbox')) {
    sections.push({ href: '/notifications', label: 'Inbox', icon: Bell, match: '/notifications', badge: unreadCount > 0 ? unreadCount : undefined })
  }
  if ((isAdmin || role === 'family') && flagOn('issues')) {
    sections.push({ href: '/issues', label: 'Issues', icon: TriangleAlert, match: '/issues', badge: issueBadge })
  }
  if ((isAdmin || isCleaner) && flagOn('linen')) {
    sections.push({ href: '/linen', label: 'Linen', icon: Shirt, match: '/linen' })
  }
  if (userPrefs.show_contacts) {
    sections.push({ href: '/contacts', label: 'Contacts', icon: NotebookTabs, match: '/contacts' })
  }
  if ((isAdmin || isCleaner) && flagOn('consumables')) {
    sections.push({ href: '/consumables', label: 'Consumables', icon: Package, match: '/consumables' })
  }
  if (flagOn('maintenance')) {
    sections.push({ href: '/maintenance', label: 'Maintenance', icon: Wrench, match: '/maintenance' })
  }
  // Expenses are a household ledger: admin + family only.
  if (userPrefs.show_expenses && !isCleaner) {
    sections.push({ href: '/expenses', label: 'Expenses', icon: PoundSterling, match: '/expenses' })
  }
  if (userPrefs.show_wiki) {
    sections.push({ href: '/wiki', label: 'How-to', icon: BookOpen, match: '/wiki' })
  }
  sections.push({ href: '/search', label: 'Search', icon: Search, match: '/search' })

  // ─── MORE → Admin ───
  const admin: NavItem[] = []
  if (isAdmin) {
    admin.push({ href: '/admin/team', label: 'Team', icon: Users, match: '/admin/team' })
    if (flagOn('guests')) {
      admin.push({ href: '/admin/guests', label: 'Guests', icon: Luggage, match: '/admin/guests' })
    }
    if (flagOn('pay')) {
      admin.push({ href: '/pay', label: 'Pay', icon: Coins, match: '/pay' })
    }
    if (flagOn('reports')) {
      admin.push({ href: '/admin/reports', label: 'Reports', icon: ChartColumn, match: '/admin/reports' })
    }
    admin.push({ href: '/admin/house-info', label: 'House info', icon: ClipboardList, match: '/admin/house-info' })
    if (flagOn('climate')) {
      admin.push({ href: '/admin/climate', label: 'Room climate', icon: Thermometer, match: '/admin/climate' })
    }
    admin.push({ href: '/admin/announcements', label: 'Announcements', icon: Megaphone, match: '/admin/announcements' })
    admin.push({ href: '/admin/audit', label: 'Audit log', icon: ScrollText, match: '/admin/audit' })
  }

  return { primary, sections, admin }
}

/** Mobile split: first 4 primary items in the bar, the rest go to the "More" sheet. */
export const BOTTOM_NAV_SLOTS = 4
