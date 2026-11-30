type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline'

export const getActionTypeColor = (actionType: string): BadgeVariant => {
  const action = actionType.toLowerCase()

  const mappings: {
    keywords: string[]
    color: BadgeVariant
  }[] = [
    { color: 'default', keywords: ['start', 'create', 'edit', 'update', 'condition', 'add'] },
    { color: 'destructive', keywords: ['delete', 'archive', 'toggle'] },
    { color: 'secondary', keywords: ['restart', 'warning', 'override', 'environment'] },
  ]

  for (const { keywords, color } of mappings) {
    if (keywords.some((keyword) => action.includes(keyword))) {
      return color
    }
  }

  return 'outline'
}

export const getActionTypeLabel = (actionType: string) => actionType.charAt(0).toUpperCase() + actionType.slice(1)

export const getTagColor = (tag: string): BadgeVariant => {
  const tagLower = tag.toLowerCase()
  const mappings: { keywords: string[]; color: Exclude<BadgeVariant, 'outline'> }[] = [
    { color: 'secondary', keywords: ['nexus', 'platform', 'test', 'dev', 'staging'] },
    { color: 'destructive', keywords: ['prod', 'production'] },
    {
      color: 'default',
      keywords: ['beta', 'alpha', 'preview', 'feature', 'experiment'],
    },
  ]

  for (const { keywords, color } of mappings) {
    if (keywords.some((keyword) => tagLower.includes(keyword))) {
      return color
    }
  }

  return 'outline'
}

// `new Date(string)` never throws; it returns Invalid Date, so no try/catch is needed.
// The ISO form is a fallback for engines that reject the space-separated form.
export const getDateFromAuditLog = (date: string, time: string) => {
  const dateTime = new Date(`${date} ${time}`)
  if (!Number.isNaN(dateTime.getTime())) {
    return dateTime
  }
  const isoDateTime = new Date(`${date}T${time}`)
  if (!Number.isNaN(isoDateTime.getTime())) {
    return isoDateTime
  }
  return new Date()
}
