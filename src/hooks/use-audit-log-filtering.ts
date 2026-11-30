import Fuse from 'fuse.js'
import { useMemo } from 'react'

import type { AuditLog } from '@/src/types/statsig'

/** Words in the action type of a log that put the log in each action filter. */
const ACTION_KEYWORDS = new Map([
  ['create', ['create', 'start']],
  ['delete', ['delete', 'archive', 'toggle']],
  ['override', ['override', 'environment']],
  ['update', ['update', 'edit', 'condition']],
])

const filterByAction = (auditLogs: AuditLog[], actionFilter: string) => {
  // 'all' and unknown filters keep every log.
  const keywords = ACTION_KEYWORDS.get(actionFilter)
  if (!keywords) {
    return auditLogs
  }

  return auditLogs.filter((log) => {
    const action = log.actionType.toLowerCase()
    return keywords.some((keyword) => action.includes(keyword))
  })
}

export const useAuditLogFiltering = (auditLogs: AuditLog[], filterValue: string, actionFilter: string) =>
  useMemo(() => {
    const filtered = filterByAction(auditLogs, actionFilter)
    if (!filterValue) {
      return filtered
    }

    const fuseInstance = new Fuse(filtered, {
      keys: ['name', 'actionType', 'changeLog', 'updatedBy', 'modifierEmail', 'tags'],
      threshold: 0.3,
    })
    return fuseInstance.search(filterValue).map((result) => result.item)
  }, [auditLogs, filterValue, actionFilter])
