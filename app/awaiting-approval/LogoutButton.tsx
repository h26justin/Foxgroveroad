'use client'

import { LogOut } from 'lucide-react'
import { Icon, SubmitButton } from '@/components/ui'

/**
 * The /logout route is a POST endpoint, so we render a real form here
 * (not a Link). Wrapped in its own client component so the parent page
 * can stay as a server component.
 */
export default function LogoutButton() {
  return (
    <form action="/logout" method="POST">
      <SubmitButton variant="ghost" size="sm" icon={<Icon icon={LogOut} size={16} />}>
        Sign out
      </SubmitButton>
    </form>
  )
}
