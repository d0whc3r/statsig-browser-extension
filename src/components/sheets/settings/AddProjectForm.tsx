import { useMutation } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import React, { useCallback, useState } from 'react'

import type { ApiKeyType } from '@/src/lib/projects'

import { KeyTypeSelect } from '@/src/components/common/KeyTypeSelect'
import { Button } from '@/src/components/ui/button'
import { Input } from '@/src/components/ui/input'
import { Label } from '@/src/components/ui/label'
import { initialLogin } from '@/src/handlers/initial-login'
import { useAddProject } from '@/src/hooks/use-projects'
import { useSettingsStore } from '@/src/store/use-settings-store'

interface AddProjectFormProps {
  /** Pin the inspected site to the new project, so the extension keeps using it there. */
  pinOrigin?: boolean
}

type LoginResult = Awaited<ReturnType<typeof initialLogin>>

const toErrorMessage = (error: unknown) => (error instanceof Error ? error.message : 'An unknown error occurred')

/** The reason Statsig refused the key, or undefined when Statsig accepted it. */
const getLoginError = (result: LoginResult) =>
  result.success && !result.error ? undefined : (result.error ?? 'The API key was rejected by Statsig')

/** The reason the typed key cannot be added, or undefined when it can be sent to Statsig. */
const validateApiKey = (value: string, configuredKeys: string[], pinOrigin: boolean) => {
  if (!value.startsWith('console-')) {
    return 'API key should start with "console-"'
  }
  /* In the page gate, entering a configured key again means "this site is that project", which
   * pins the site instead of being rejected. */
  if (!pinOrigin && configuredKeys.includes(value)) {
    return 'That project is already configured'
  }
  return null
}

export function AddProjectForm({ pinOrigin = false }: Readonly<AddProjectFormProps>) {
  const projects = useSettingsStore((state) => state.projects)
  const addProject = useAddProject()

  const [apiKey, setApiKey] = useState('')
  const [apiKeyType, setApiKeyType] = useState<ApiKeyType>('write-key')
  const [error, setError] = useState<string>()

  const { isPending, mutate } = useMutation({
    // The mutation stays pending until the project is saved; a refused key or a save failure reaches onError.
    mutationFn: async (value: string, { client }) => {
      const loginError = getLoginError(await initialLogin(value))
      if (loginError) {
        throw new Error(loginError)
      }
      await addProject(value, pinOrigin, apiKeyType)
      void client.invalidateQueries()
    },
    onError: (mutationError) => {
      setError(toErrorMessage(mutationError))
    },
    onSuccess: () => {
      setApiKey('')
      setApiKeyType('write-key')
    },
  })

  const handleApiKeyChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setApiKey(event.target.value)
    setError(undefined)
  }, [])

  const handleAdd = useCallback(() => {
    const value = apiKey.trim()
    const validationError = validateApiKey(
      value,
      projects.map((project) => project.apiKey),
      pinOrigin,
    )
    if (validationError) {
      setError(validationError)
      return
    }
    mutate(value)
  }, [apiKey, mutate, pinOrigin, projects])

  // The settings sheet is already a form, so Enter must add the key instead of saving the settings.
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        handleAdd()
      }
    },
    [handleAdd],
  )

  return (
    <div className="space-y-1">
      <Label className="text-sm font-medium">Add project</Label>
      <div className="flex items-start gap-2">
        <Input
          value={apiKey}
          onChange={handleApiKeyChange}
          onKeyDown={handleKeyDown}
          placeholder="console-..."
          disabled={isPending}
          aria-label="Statsig Console API Key"
        />
        <Button type="button" variant="outline" onClick={handleAdd} disabled={isPending} className="gap-1">
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add
        </Button>
      </div>
      <KeyTypeSelect value={apiKeyType} onChange={setApiKeyType} disabled={isPending} className="w-40" />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
