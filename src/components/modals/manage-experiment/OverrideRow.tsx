import { memo, useCallback } from 'react'

import type { Group, UserIDOverride } from '@/src/types/statsig'

import { Badge } from '@/src/components/ui/badge'
import { TableCell, TableRow } from '@/src/components/ui/table'

import { DeleteOverrideCell, OverrideGroupCell } from './OverrideRowCells'

interface OverrideRowProps {
  override: UserIDOverride & { isCurrentUser?: boolean }
  canEdit: boolean
  isPending?: boolean
  onDelete: (override: UserIDOverride & { isCurrentUser?: boolean }, isCurrentUser: boolean) => void
  groups: Group[]
}

export const OverrideRow = memo(function OverrideRow({
  override,
  canEdit,
  isPending,
  onDelete,
  groups,
}: OverrideRowProps) {
  const handleDelete = useCallback(() => {
    onDelete(override, Boolean(override.isCurrentUser))
  }, [onDelete, override])

  return (
    <TableRow className={override.isCurrentUser ? 'bg-muted/30' : undefined}>
      <TableCell className="font-medium break-all">
        <div className="flex items-center gap-2">
          {override.ids.join(', ')}
          {override.isCurrentUser && (
            <Badge variant="secondary" className="h-4 px-1 text-[10px] uppercase">
              You
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell>{override.environment ?? 'All'}</TableCell>
      <TableCell>{override.unitType ?? 'userID'}</TableCell>
      <OverrideGroupCell groups={groups} groupID={override.groupID} />
      {canEdit && (
        <DeleteOverrideCell onDelete={handleDelete} isPending={isPending} className="text-muted-foreground" />
      )}
    </TableRow>
  )
})

OverrideRow.displayName = 'OverrideRow'
