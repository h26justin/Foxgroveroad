'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, Ellipsis, LogOut, Search, Settings } from 'lucide-react'
import { Icon } from '@/components/ui/Icon'
import { buildNav, isActive, type NavItem, type UserPrefs } from './nav-items'

/**
 * Top navigation bar.
 *
 * Desktop (>=768px): logo, role-tailored primary links, a "More"
 * dropdown (Sections / Admin) and the account area.
 * Phones: only the logo + account icons stay here; primary destinations
 * move to the fixed BottomNav (see BottomNav.tsx, .has-bottomnav rules).
 * Nav item definitions live in nav-items.ts, shared with BottomNav.
 */
export default function TopNav({
  profile,
  pendingCount,
  openIssueCount,
  unreadCount = 0,
  featureFlags,
  userPrefs,
}: {
  profile: { id: string; full_name: string; role: string }
  pendingCount: number
  openIssueCount: number
  unreadCount?: number
  featureFlags: Record<string, boolean>
  userPrefs: UserPrefs
}) {
  const pathname = usePathname() ?? ''
  const showInbox = featureFlags.notifications_inbox !== false
  const { primary, sections, admin } = buildNav({
    role: profile.role,
    pendingCount,
    openIssueCount,
    unreadCount,
    featureFlags,
    userPrefs,
  })
  const hasMoreItems = sections.length > 0 || admin.length > 0

  return (
    <header className="fg-topnav">
      <div className="fg-topnav-inner">
        <Link
          href="/house"
          prefetch={true}
          className="fg-topnav-logo"
          aria-label="Foxgrove Road home"
        >
          <Image
            src="/logo-foxgrove-mark.png"
            alt=""
            width={46}
            height={32}
            priority
            className="fg-topnav-logo-img"
          />
          <span className="fg-topnav-logo-text">Foxgrove Road</span>
        </Link>

        <nav className="fg-topnav-items" aria-label="Primary">
          {primary.map((item) => (
            <PrimaryLink key={item.href} item={item} pathname={pathname} />
          ))}
        </nav>

        {/* MoreMenu lives OUTSIDE .fg-topnav-items because that container
            has overflow-x: auto, which would otherwise clip the absolute-
            positioned dropdown panel. */}
        {hasMoreItems && (
          <MoreMenu sectionItems={sections} adminItems={admin} pathname={pathname} />
        )}

        <div className="fg-topnav-account">
          {showInbox && (
            <Link
              href="/notifications"
              prefetch={true}
              className="fg-topnav-settings fg-topnav-bell"
              aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread` : 'Inbox'}
              title="Inbox"
              aria-current={isActive({ match: '/notifications' }, pathname) ? 'page' : undefined}
            >
              <Icon icon={Bell} size={20} />
              {unreadCount > 0 && (
                <span className="fg-topnav-badge fg-topnav-bell-badge" aria-hidden="true">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
          )}
          <Link
            href="/search"
            prefetch={true}
            className="fg-topnav-settings"
            aria-label="Search"
            title="Search"
            aria-current={isActive({ match: '/search' }, pathname) ? 'page' : undefined}
          >
            <Icon icon={Search} size={20} />
          </Link>
          <span className="fg-topnav-name">{profile.full_name}</span>
          <Link
            href="/settings"
            prefetch={true}
            className="fg-topnav-settings"
            aria-label="Settings"
            title="Settings"
            aria-current={isActive({ match: '/settings' }, pathname) ? 'page' : undefined}
          >
            <Icon icon={Settings} size={20} />
          </Link>
          <form action="/logout" method="POST">
            <button type="submit" className="fg-topnav-logout" title="Log out">
              <Icon icon={LogOut} size={16} className="fg-nav-icon" />
              <span style={{ marginLeft: 6 }}>Log out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  )
}

function Badge({ value, label }: { value: number; label: string }) {
  return (
    <span className="fg-topnav-badge" aria-label={`${value} ${label}`}>
      {value}
    </span>
  )
}

function PrimaryLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(item, pathname)
  return (
    <Link
      href={item.href}
      prefetch={true}
      className={`fg-topnav-item${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <Icon icon={item.icon} size={17} className="fg-nav-icon" />
      <span>{item.label}</span>
      {item.badge !== undefined && <Badge value={item.badge} label="pending" />}
    </Link>
  )
}

function MoreMenu({
  sectionItems,
  adminItems,
  pathname,
}: {
  sectionItems: NavItem[]
  adminItems: NavItem[]
  pathname: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Close the menu after navigation.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpen(false)
  }

  const containsActive =
    sectionItems.some((i) => isActive(i, pathname)) ||
    adminItems.some((i) => isActive(i, pathname))
  const badgeTotal = [...sectionItems, ...adminItems].reduce((n, i) => n + (i.badge ?? 0), 0)

  return (
    <div ref={ref} className="fg-topnav-more">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`fg-topnav-item${containsActive ? ' is-active' : ''}`}
      >
        <Icon icon={Ellipsis} size={17} className="fg-nav-icon" />
        <span>More</span>
        {badgeTotal > 0 && <Badge value={badgeTotal} label="open" />}
        <Icon
          icon={ChevronDown}
          size={14}
          style={{
            opacity: 0.7,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s',
          }}
        />
      </button>

      {open && (
        <div role="menu" className="fg-topnav-more-menu">
          {sectionItems.length > 0 && (
            <>
              <div className="fg-topnav-more-group-label">Sections</div>
              {sectionItems.map((item) => (
                <MoreMenuItem key={item.href} item={item} pathname={pathname} />
              ))}
            </>
          )}
          {adminItems.length > 0 && (
            <>
              {sectionItems.length > 0 && <div className="fg-topnav-more-divider" />}
              <div className="fg-topnav-more-group-label">Admin</div>
              {adminItems.map((item) => (
                <MoreMenuItem key={item.href} item={item} pathname={pathname} />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function MoreMenuItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(item, pathname)
  return (
    <Link
      href={item.href}
      prefetch={true}
      role="menuitem"
      className={`fg-topnav-more-item${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <Icon icon={item.icon} size={18} className="fg-nav-icon" />
      <span style={{ flex: 1 }}>{item.label}</span>
      {item.badge !== undefined && <Badge value={item.badge} label="open" />}
    </Link>
  )
}
