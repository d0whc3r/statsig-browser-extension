import { memo, useCallback } from 'react'

import type { AnyOverride, ExperimentOverride, Group } from '@/src/types/statsig'

import { TableCell, TableRow } from '@/src/components/ui/table'

import { DeleteOverrideCell, OverrideGroupCell } from './OverrideRowCells'

interface ExperimentOverrideRowProps {
  override: ExperimentOverride
  canEdit: boolean
  isPending?: boolean
  onDelete: (override: AnyOverride) => void
  groups: Group[]
}

export const ExperimentOverrideRow = memo(function ExperimentOverrideRow({
  override,
  canEdit,
  isPending,
  onDelete,
  groups,
}: ExperimentOverrideRowProps) {
  const handleDelete = useCallback(() => {
    onDelete(override)
  }, [onDelete, override])

  return (
    <TableRow>
      <TableCell className="font-medium capitalize">{override.type}</TableCell>
      <TableCell>{override.name}</TableCell>
      <OverrideGroupCell groups={groups} groupID={override.groupID} />
      {canEdit && <DeleteOverrideCell onDelete={handleDelete} isPending={isPending} className="text-destructive" />}
    </TableRow>
  )
})

ExperimentOverrideRow.displayName = 'ExperimentOverrideRow'
