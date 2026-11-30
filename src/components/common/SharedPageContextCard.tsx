import type { ReactNode } from 'react'

import { memo } from 'react'

interface SharedPageContextCardProps {
  detectedUser: Record<string, unknown> | undefined
  detectedUserId: string
  children?: ReactNode
}

export const SharedPageContextCard = memo(function SharedPageContextCard({
  detectedUser,
  detectedUserId,
  children,
}: SharedPageContextCardProps) {
  // A typed Stable ID gives an ID without a Statsig user on the page.
  const hasUser = Boolean(detectedUser) || detectedUserId !== ''

  return (
    <div className="space-y-4">
      {hasUser ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Current User:</span>
          <span className="rounded-md bg-muted/50 px-2 py-0.5 font-mono text-sm font-medium text-foreground">
            {detectedUserId || 'Unknown ID'}
          </span>
        </div>
      ) : (
        <div className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">No User Context Detected.</span>{' '}
          <span className="text-xs">Manual override only.</span>
        </div>
      )}

      {hasUser && children}
    </div>
  )
})

SharedPageContextCard.displayName = 'SharedPageContextCard'
