'use client'

import { Printer } from 'lucide-react'
import { Button, Icon } from '@/components/ui'

/**
 * Triggers the browser's print dialog. From there the user can pick
 * "Save as PDF" as the destination on any modern browser/OS.
 *
 * The button itself is hidden in print output via the `print-hide`
 * class (defined in the parent page's <style> block).
 */
export default function PrintButton() {
  return (
    <Button
      variant="gold"
      size="sm"
      className="print-hide"
      icon={<Icon icon={Printer} size={16} />}
      onClick={() => window.print()}
    >
      Save as PDF
    </Button>
  )
}
