'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Ellipsis, LogOut } from 'lucide-react'
import { Icon } from '@/components/ui/Icon'
import { Sheet } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import {
  BOTTOM_NAV_SLOTS,
  SETTINGS_ITEM,
  buildNav,
  isActive,
  type NavItem,
  type UserPrefs,
} from './nav-items'

/**
 * Fixed bottom tab bar for phones (<768px; hidden on desktop via CSS).
 * Four role-based primary destinations + "More", which opens a sheet
 * with everything else (overflow primary, sections, admin, settings,
 * log out). Items come from nav-items.ts, shared with TopNav.
 */
export default function BottomNav({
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
  const [moreOpen, setMoreOpen] = useState(false)

  // Close the sheet after navigation.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMoreOpen(false)
  }

  const { primary, sections, admin } = buildNav({
    role: profile.role,
    pendingCount,
    openIssueCount,
    unreadCount,
    featureFlags,
    userPrefs,
  })
  const tabs = primary.slice(0, BOTTOM_NAV_SLOTS)
  const overflow = primary.slice(BOTTOM_NAV_SLOTS)
  const moreGroups: { label: string; items: NavItem[] }[] = [
    { label: 'Sections', items: [...overflow, ...sections] },
    { label: 'Admin', items: admin },
    { label: 'Account', items: [SETTINGS_ITEM] },
  ].filter((g) => g.items.length > 0)
  const moreItems = moreGroups.flatMap((g) => g.items)
  const moreActive = moreItems.some((i) => isActive(i, pathname))
  const moreHasBadge = moreItems.some((i) => (i.badge ?? 0) > 0)

  return (
    <>
      <nav className="fg-bottomnav" aria-label="Primary">
        {tabs.map((item) => {
          const active = isActive(item, pathname)
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className={`fg-bottomnav-item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <span className="fg-bottomnav-pill">
                <Icon icon={item.icon} size={22} strokeWidth={active ? 2.1 : 1.75} />
              </span>
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="fg-bottomnav-badge" aria-label={`${item.badge} pending`}>
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </Link>
          )
        })}
        <button
          type="button"
          className={`fg-bottomnav-item${moreActive ? ' is-active' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <span className="fg-bottomnav-pill">
            <Icon icon={Ellipsis} size={22} />
          </span>
          <span>More</span>
          {moreHasBadge && <span className="fg-bottomnav-dot" aria-label="Items need attention" />}
        </button>
      </nav>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        description={profile.full_name}
        bottom="always"
        footer={
          <form action="/logout" method="POST" style={{ width: '100%' }}>
            <Button type="submit" variant="ghost" block icon={<Icon icon={LogOut} size={18} />}>
              Log out
            </Button>
          </form>
        }
      >
        {moreGroups.map((group) => (
          <section key={group.label}>
            <h3 className="fg-sheet-group-label">{group.label}</h3>
            <div className="fg-sheet-nav">
              {group.items.map((item) => {
                const active = isActive(item, pathname)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    className={`fg-sheet-nav-item${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMoreOpen(false)}
                  >
                    <Icon icon={item.icon} size={24} />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="fg-bottomnav-badge" aria-label={`${item.badge} open`}>
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
      </Sheet>
    </>
  )
}
