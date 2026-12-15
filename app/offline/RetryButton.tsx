'use client'

import { useEffect } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'

/** Reloads the page the user was trying to reach; auto-retries when the connection returns. */
export default function RetryButton() {
  useEffect(() => {
    const onOnline = () => window.location.reload()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])

  return (
    <Button onClick={() => window.location.reload()} icon={<Icon icon={RotateCcw} size={18} />}>
      Try again
    </Button>
  )
}
