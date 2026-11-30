import { Trash2 } from 'lucide-react'

import type { Group } from '@/src/types/statsig'

import { Button } from '@/src/components/ui/button'
import { CopyableText } from '@/src/components/ui/copyable-text'
import { TableCell } from '@/src/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/src/components/ui/tooltip'
import { cn } from '@/src/lib/utils'

/** Name of the experiment group with `groupID`, or the ID itself when the group is unknown. */
export const groupLabel = (groups: Group[], groupID: string) =>
  groups.find((group) => group.id === groupID)?.name ?? groupID

export function OverrideGroupCell({ groups, groupID }: Readonly<{ groups: Group[]; groupID: string }>) {
  return (
    <TableCell>
      <div className="min-w-0">
        <div className="truncate">{groupLabel(groups, groupID)}</div>
        <CopyableText
          value={groupID}
          copyLabel="Copy Group ID"
          containerClassName="text-[11px] font-mono text-muted-foreground"
          valueClassName="truncate hover:text-foreground transition-colors"
        />
      </div>
    </TableCell>
  )
}

interface DeleteOverrideCellProps {
  onDelete: () => void
  isPending?: boolean
  /** Text color of the icon button before hover. */
  className: string
}

export function DeleteOverrideCell({ onDelete, isPending, className }: Readonly<DeleteOverrideCellProps>) {
  return (
    <TableCell>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8 hover:text-destructive', className)}
            onClick={onDelete}
            disabled={isPending}
          >
            <Trash2 className="h-4 w-4" />
            <span className="sr-only">Delete override</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Delete override</TooltipContent>
      </Tooltip>
    </TableCell>
  )
}
