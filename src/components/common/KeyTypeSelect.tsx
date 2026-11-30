import { useCallback } from 'react'

import type { ApiKeyType } from '@/src/lib/projects'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/src/components/ui/select'
import { KEY_TYPE_OPTIONS } from '@/src/lib/projects'
import { cn } from '@/src/lib/utils'

interface KeyTypeSelectProps {
  id?: string
  value: ApiKeyType
  onChange: (value: ApiKeyType) => void
  disabled?: boolean
  /** Accessible name of the select. */
  label?: string
  className?: string
}

const isApiKeyType = (value: string): value is ApiKeyType => KEY_TYPE_OPTIONS.some((option) => option.value === value)

/** Picks whether a Console Key can change overrides ("Read & write") or only read them ("Read only"). */
export function KeyTypeSelect({
  id,
  value,
  onChange,
  disabled,
  label = 'Key type',
  className,
}: Readonly<KeyTypeSelectProps>) {
  const handleChange = useCallback(
    (next: string) => {
      if (isApiKeyType(next)) {
        onChange(next)
      }
    },
    [onChange],
  )

  return (
    <Select value={value} onValueChange={handleChange} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} className={cn('h-8 text-xs', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {KEY_TYPE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
