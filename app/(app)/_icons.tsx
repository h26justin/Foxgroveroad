import {
  Bath,
  BedDouble,
  CookingPot,
  Crown,
  House,
  Sofa,
  SprayCan,
  UtensilsCrossed,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react'
import { Icon } from '@/components/ui'

/**
 * Shared lucide icon maps for the app's recurring "kinds" (replacing
 * the old emoji). Server-component safe.
 */

export const ROLE_ICON: Record<string, LucideIcon> = {
  admin: Crown,
  family: House,
  cleaner: SprayCan,
}

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  family: 'Family',
  cleaner: 'Cleaner',
  pending: 'Pending',
}

export function RoleIcon({ role, size = 14, className }: { role: string; size?: number; className?: string }) {
  return (
    <Icon
      icon={ROLE_ICON[role] ?? House}
      size={size}
      label={ROLE_LABEL[role] ?? role}
      className={className}
    />
  )
}

export const ROOM_TYPE_ICON: Record<string, LucideIcon> = {
  bedroom: BedDouble,
  bathroom: Bath,
  kitchen: CookingPot,
  dining: UtensilsCrossed,
  living: Sofa,
  utility: WashingMachine,
  global: House,
}

export function RoomTypeIcon({
  type,
  size = 16,
  label,
  className,
}: {
  type: string | null | undefined
  size?: number
  /** Pass to make the icon meaningful; omit when the type is also written out. */
  label?: string
  className?: string
}) {
  return <Icon icon={ROOM_TYPE_ICON[type ?? ''] ?? House} size={size} label={label} className={className} />
}
