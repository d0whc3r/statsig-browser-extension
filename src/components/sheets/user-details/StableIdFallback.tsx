import { TriangleAlert } from 'lucide-react'
import { useCallback, useId, useState } from 'react'

import type { StableIdSource } from '@/src/hooks/use-stable-id'

import { Button } from '@/src/components/ui/button'
import { CopyableText } from '@/src/components/ui/copyable-text'
import { Input } from '@/src/components/ui/input'
import { Label } from '@/src/components/ui/label'
import { useStableId } from '@/src/hooks/use-stable-id'
import { validateManualStableId } from '@/src/lib/manual-stable-id'

export const STABLE_ID_SOURCE_LABELS: Record<StableIdSource, string> = {
  localStorage: 'from localStorage',
  manual: 'entered manually',
  sdk: 'from SDK',
}

type FieldError = 'empty' | 'save' | 'whitespace'

const ERROR_MESSAGES: Record<FieldError, string> = {
  empty: 'Enter a Stable ID.',
  save: 'The Stable ID was not saved. Try again.',
  whitespace: 'A Stable ID cannot contain spaces.',
}

function StableIdForm({ onSave }: Readonly<{ onSave: (value: string) => Promise<void> }>) {
  const inputId = useId()
  const errorId = useId()
  const [input, setInput] = useState('')
  const [error, setError] = useState<FieldError>()
  const [isSaving, setIsSaving] = useState(false)

  const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setInput(event.target.value)
    setError(undefined)
  }, [])

  const handleSubmit = useCallback(
    (event: React.SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault()
      const result = validateManualStableId(input)
      if (!result.ok) {
        setError(result.reason)
        return
      }
      setIsSaving(true)
      onSave(result.value)
        .catch(() => {
          setError('save')
        })
        .finally(() => {
          setIsSaving(false)
        })
    },
    [input, onSave],
  )

  return (
    <form className="space-y-2" onSubmit={handleSubmit}>
      <p className="text-sm text-muted-foreground">No Stable ID found on this page. Enter one to use it here.</p>
      <Label htmlFor={inputId}>Stable ID</Label>
      <div className="flex items-center gap-2">
        <Input
          id={inputId}
          value={input}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error === 'empty' || error === 'whitespace' ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={handleChange}
        />
        <Button type="submit" disabled={isSaving}>
          Use this ID
        </Button>
      </div>
      <p id={errorId} aria-live="polite" className="text-xs text-destructive">
        {error ? ERROR_MESSAGES[error] : null}
      </p>
      <p className="text-xs text-muted-foreground">
        To find it, open DevTools &gt; Application &gt; Local Storage, and copy the value of the key that starts with{' '}
        <code>statsig.stable_id.</code>
      </p>
    </form>
  )
}

function ManualStableIdInUse({ value, onClear }: Readonly<{ value: string; onClear: () => Promise<void> }>) {
  const [hasError, setHasError] = useState(false)

  const handleClear = useCallback(() => {
    setHasError(false)
    onClear().catch(() => {
      setHasError(true)
    })
  }, [onClear])

  return (
    <div className="space-y-2">
      <p className="text-sm">
        Stable ID <span className="text-muted-foreground">({STABLE_ID_SOURCE_LABELS.manual})</span>
      </p>
      <div className="flex items-center justify-between gap-2">
        <CopyableText value={value} valueClassName="font-mono text-sm break-all" />
        <Button type="button" variant="outline" size="sm" onClick={handleClear}>
          Clear
        </Button>
      </div>
      <p aria-live="polite" className="text-xs text-destructive">
        {hasError ? 'The Stable ID was not cleared. Try again.' : null}
      </p>
    </div>
  )
}

/**
 * Shown when the page read fails, or finds no Stable ID. The user can then type the ID. A detected
 * ID always wins, so this renders nothing when the page has one.
 */
export function StableIdFallback() {
  const { clearManualStableId, isError, isLoading, isMissing, manualStableId, saveManualStableId } = useStableId()

  if (isError) {
    return (
      <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive/50 p-3 text-sm">
        <TriangleAlert className="size-4 shrink-0 text-destructive" />
        The extension could not read the Stable ID from this page. Reload the page, then try again.
      </div>
    )
  }

  if (isLoading || !isMissing) {
    return null
  }

  return manualStableId === undefined ? (
    <StableIdForm onSave={saveManualStableId} />
  ) : (
    <ManualStableIdInUse value={manualStableId} onClear={clearManualStableId} />
  )
}
