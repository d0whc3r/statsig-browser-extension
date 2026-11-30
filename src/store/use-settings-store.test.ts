import { waitFor } from '@testing-library/react'
import { beforeEach, vi, describe, expect, it } from 'vitest'

import type { StatsigProject } from '@/src/lib/projects'

import { queryClient } from '@/src/lib/query-client'
import { activeProjectIdStorage, apiKeyStorage, apiKeyTypeStorage, projectsStorage } from '@/src/lib/storage'
import { useUIStore } from '@/src/store/use-ui-store'

import { useSettingsStore } from './use-settings-store'

vi.mock(import('@/src/lib/storage'), async (importOriginal) => ({
  ...(await importOriginal()),
  activeProjectIdStorage: {
    getValue: vi.fn(),
    setValue: vi.fn(),
    watch: vi.fn(),
  } as any,
  apiKeyStorage: {
    getValue: vi.fn(),
    setValue: vi.fn(),
    watch: vi.fn(),
  } as any,
  apiKeyTypeStorage: {
    setValue: vi.fn(),
  } as any,
  projectsStorage: {
    getValue: vi.fn(),
    setValue: vi.fn(),
    watch: vi.fn(),
  } as any,
}))

const project = (overrides: Partial<StatsigProject> = {}): StatsigProject => ({
  apiKey: 'console-a',
  clientKeys: [],
  gateHashes: [],
  id: 'p1',
  label: 'Project 1',
  origins: [],
  ...overrides,
})

/** Lets every pending storage read, cache reset and state update finish. */
const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

const markCachedSelection = () => {
  useUIStore.setState({ currentItemId: 'selected', isItemSheetOpen: true })
  queryClient.setQueryData(['feature-gates'], 'cached')
  queryClient.setQueryData(['user-details', 1], 'page user')
}

const isCacheCleared = () =>
  useUIStore.getState().currentItemId !== 'selected' && queryClient.getQueryData(['feature-gates']) === undefined

const mockStorage = (projects: StatsigProject[], activeId = '', legacyKey = '') => {
  vi.mocked(projectsStorage.getValue).mockResolvedValue(projects)
  vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue(activeId)
  vi.mocked(apiKeyStorage.getValue).mockResolvedValue(legacyKey)
  vi.mocked(projectsStorage.watch).mockReturnValue(vi.fn())
}

describe('useSettingsStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(projectsStorage.watch).mockReset().mockReturnValue(vi.fn())
    vi.mocked(activeProjectIdStorage.watch).mockReset().mockReturnValue(vi.fn())
    vi.mocked(apiKeyStorage.watch).mockReset().mockReturnValue(vi.fn())
    useSettingsStore.setState({
      activeProjectId: '',
      apiKey: '',
      isApiKeyLoading: true,
      projects: [],
    })
  })

  it('should have correct initial state', () => {
    const state = useSettingsStore.getState()

    expect(state.projects).toStrictEqual([])
    expect(state.activeProjectId).toBe('')
    expect(state.apiKey).toBe('')
    expect(state.isApiKeyLoading).toBeTruthy()
  })

  it('should initialize with the stored active project', async () => {
    const second = project({ apiKey: 'console-b', id: 'p2', label: 'Project 2' })
    mockStorage([project(), second], 'p2')

    await useSettingsStore.getState().initialize()

    const state = useSettingsStore.getState()

    expect(state.projects).toHaveLength(2)
    expect(state.activeProjectId).toBe('p2')
    expect(state.apiKey).toBe('console-b')
    expect(state.isApiKeyLoading).toBeFalsy()
    expect(apiKeyStorage.setValue).toHaveBeenCalledWith('console-b')
  })

  it('should fall back to the first project when the stored id is unknown', async () => {
    mockStorage([project()], 'missing')

    await useSettingsStore.getState().initialize()

    expect(useSettingsStore.getState().activeProjectId).toBe('p1')
  })

  it('should migrate a legacy single API key into the first project', async () => {
    mockStorage([], '', 'console-legacy')

    await useSettingsStore.getState().initialize()

    const state = useSettingsStore.getState()

    expect(state.projects).toHaveLength(1)
    expect(state.projects[0].apiKey).toBe('console-legacy')
    expect(state.projects[0].label).toBe('Project 1')
    expect(state.apiKey).toBe('console-legacy')
    expect(projectsStorage.setValue).toHaveBeenCalledWith(state.projects)
  })

  it('should stay empty when there is nothing stored', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockStorage([])

    await useSettingsStore.getState().initialize()

    const state = useSettingsStore.getState()

    expect(state.projects).toStrictEqual([])
    expect(state.apiKey).toBe('')
    expect(state.isApiKeyLoading).toBeFalsy()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('keeps a loaded credential when a later initialization fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useSettingsStore.setState({
      activeProjectId: 'p1',
      apiKey: 'console-a',
      isApiKeyLoading: false,
      projects: [project()],
    })
    mockStorage([project()], 'p1', 'console-a')
    vi.mocked(projectsStorage.getValue).mockRejectedValue(new Error('Storage error'))

    await useSettingsStore.getState().initialize()

    expect(useSettingsStore.getState().apiKey).toBe('console-a')
  })

  it('should handle storage errors during initialization', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(projectsStorage.getValue).mockRejectedValue(new Error('Storage error'))
    vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue('')
    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('')
    vi.mocked(projectsStorage.watch).mockReturnValue(vi.fn())

    await useSettingsStore.getState().initialize()

    expect(useSettingsStore.getState().isApiKeyLoading).toBeFalsy()
    expect(errorSpy).toHaveBeenCalledWith('Failed to initialize settings store:', expect.any(Error))
  })

  it('should update state when the projects storage changes externally', async () => {
    mockStorage([project()], 'p1')
    await useSettingsStore.getState().initialize()
    vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ apiKey: 'console-updated' })])
    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-updated')
    vi.mocked(projectsStorage.watch).mock.calls[0][0]([project({ apiKey: 'console-updated' })], [project()])

    await waitFor(() => {
      expect(useSettingsStore.getState().apiKey).toBe('console-updated')
    })
  })

  it('preserves project editors and cache on external metadata-only changes', async () => {
    mockStorage([project()], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    const updated = [project({ label: 'Renamed' })]
    vi.mocked(projectsStorage.getValue).mockResolvedValue(updated)
    useUIStore.setState({ currentItemId: 'selected', isItemSheetOpen: true })
    queryClient.setQueryData(['feature-gates'], 'cached')
    vi.mocked(projectsStorage.watch).mock.calls[0][0](updated, [project()])

    await waitFor(() => {
      expect(useSettingsStore.getState().projects[0].label).toBe('Renamed')
    })

    expect(useSettingsStore.getState().apiKey).toBe('console-a')
    expect(useUIStore.getState().currentItemId).toBe('selected')
    expect(queryClient.getQueryData(['feature-gates'])).toBe('cached')

    queryClient.clear()
  })

  it('waits for an external active id and key mirror to agree without writing back', async () => {
    mockStorage([project(), project({ apiKey: 'console-b', id: 'p2' })], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    const writesBefore = vi.mocked(apiKeyStorage.setValue).mock.calls.length
    vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue('p2')
    vi.mocked(activeProjectIdStorage.watch).mock.calls[0][0]('p2', 'p1')

    await waitFor(() => {
      expect(useSettingsStore.getState().isApiKeyLoading).toBeTruthy()
      expect(useSettingsStore.getState().activeProjectId).toBe('p2')
    })

    expect(useSettingsStore.getState().apiKey).toBe('')

    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-b')
    vi.mocked(apiKeyStorage.watch).mock.calls[0][0]('console-b', 'console-a')

    await waitFor(() => {
      expect(useSettingsStore.getState().apiKey).toBe('console-b')
      expect(useSettingsStore.getState().isApiKeyLoading).toBeFalsy()
    })

    expect(vi.mocked(apiKeyStorage.setValue)).toHaveBeenCalledTimes(writesBefore)
  })

  it('should add a project, activate it and mirror its key', async () => {
    const projectId = await useSettingsStore.getState().addProject('console-new')

    const state = useSettingsStore.getState()

    expect(state.projects).toHaveLength(1)
    expect(state.projects[0].label).toBe('Project 1')
    expect(state.activeProjectId).toBe(projectId)
    expect(state.apiKey).toBe('console-new')
    expect(apiKeyStorage.setValue).toHaveBeenCalledWith('console-new')
  })

  it('should activate the existing project when the key is already configured', async () => {
    useSettingsStore.setState({ activeProjectId: '', projects: [project()] })

    const projectId = await useSettingsStore.getState().addProject('console-a')

    expect(projectId).toBe('p1')
    expect(useSettingsStore.getState().projects).toHaveLength(1)
    expect(useSettingsStore.getState().activeProjectId).toBe('p1')
  })

  describe('key type', () => {
    it('treats a stored project without a key type as write-key on startup', async () => {
      mockStorage([project()], 'p1')

      await useSettingsStore.getState().initialize()

      expect(useSettingsStore.getState().projects[0].apiKeyType).toBeUndefined()
      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('write-key')
    })

    it('mirrors the stored key type of the active project on startup', async () => {
      mockStorage([project({ apiKeyType: 'read-key' })], 'p1')

      await useSettingsStore.getState().initialize()

      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('mirrors the key type before the key', async () => {
      await useSettingsStore.getState().addProject('console-new', 'read-key')

      const [typeOrder] = vi.mocked(apiKeyTypeStorage.setValue).mock.invocationCallOrder
      const [keyOrder] = vi.mocked(apiKeyStorage.setValue).mock.invocationCallOrder

      expect(typeOrder).toBeLessThan(keyOrder)
    })

    it('saves the chosen key type on a new project and mirrors it', async () => {
      await useSettingsStore.getState().addProject('console-new', 'read-key')

      expect(useSettingsStore.getState().projects[0].apiKeyType).toBe('read-key')
      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('saves write-key on a new project without a chosen key type', async () => {
      await useSettingsStore.getState().addProject('console-new')

      expect(useSettingsStore.getState().projects[0].apiKeyType).toBe('write-key')
    })

    it('mirrors the key type of the project that becomes active', async () => {
      useSettingsStore.setState({
        activeProjectId: 'p1',
        projects: [project({ apiKeyType: 'read-key' }), project({ apiKey: 'console-b', id: 'p2' })],
      })

      await useSettingsStore.getState().setActiveProject('p2')

      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('write-key')

      await useSettingsStore.getState().setActiveProject('p1')

      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('mirrors a key type change of the active project', async () => {
      useSettingsStore.setState({ activeProjectId: 'p1', projects: [project()] })

      await useSettingsStore.getState().updateProject('p1', { apiKeyType: 'read-key' })

      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('applies the chosen key type when the key is already configured', async () => {
      useSettingsStore.setState({ activeProjectId: '', projects: [project({ apiKeyType: 'write-key' })] })

      await useSettingsStore.getState().addProject('console-a', 'read-key')

      const state = useSettingsStore.getState()

      expect(state.projects).toHaveLength(1)
      expect(state.projects[0].apiKeyType).toBe('read-key')
      expect(state.activeProjectId).toBe('p1')
      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('keeps the stored key type when the key is added again without one', async () => {
      useSettingsStore.setState({ activeProjectId: '', projects: [project({ apiKeyType: 'read-key' })] })

      await useSettingsStore.getState().addProject('console-a')

      expect(useSettingsStore.getState().projects[0].apiKeyType).toBe('read-key')
      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('read-key')
    })

    it('falls back to write-key when no project is active', async () => {
      useSettingsStore.setState({ activeProjectId: 'p1', projects: [project({ apiKeyType: 'read-key' })] })

      await useSettingsStore.getState().removeProject('p1')

      expect(apiKeyTypeStorage.setValue).toHaveBeenLastCalledWith('write-key')
    })
  })

  it('should pin an origin to the activated project and unpin it elsewhere', async () => {
    useSettingsStore.setState({
      activeProjectId: 'p1',
      projects: [
        project({ origins: ['https://app.example.com', 'https://other.example.com'] }),
        project({ apiKey: 'console-b', id: 'p2', label: 'Project 2' }),
      ],
    })

    await useSettingsStore.getState().setActiveProject('p2', 'https://app.example.com')

    const [first, second] = useSettingsStore.getState().projects

    expect(first.origins).toStrictEqual(['https://other.example.com'])
    expect(second.origins).toStrictEqual(['https://app.example.com'])
    expect(useSettingsStore.getState().apiKey).toBe('console-b')
  })

  it('should ignore activation of an unknown project', async () => {
    useSettingsStore.setState({ activeProjectId: 'p1', projects: [project()] })

    await useSettingsStore.getState().setActiveProject('missing')

    expect(useSettingsStore.getState().activeProjectId).toBe('p1')
  })

  it('should activate the remaining project when the active one is removed', async () => {
    useSettingsStore.setState({
      activeProjectId: 'p1',
      projects: [project(), project({ apiKey: 'console-b', id: 'p2' })],
    })

    await useSettingsStore.getState().removeProject('p1')

    const state = useSettingsStore.getState()

    expect(state.projects).toHaveLength(1)
    expect(state.activeProjectId).toBe('p2')
    expect(state.apiKey).toBe('console-b')
  })

  it('should keep the active project when another one is removed', async () => {
    useSettingsStore.setState({
      activeProjectId: 'p3',
      projects: [project(), project({ apiKey: 'console-b', id: 'p2' }), project({ apiKey: 'console-c', id: 'p3' })],
    })

    await useSettingsStore.getState().removeProject('p1')

    expect(useSettingsStore.getState().activeProjectId).toBe('p3')
  })

  it('should leave no active project when the last one is removed', async () => {
    useSettingsStore.setState({ activeProjectId: 'p1', apiKey: 'console-a', projects: [project()] })

    await useSettingsStore.getState().removeProject('p1')

    expect(useSettingsStore.getState()).toMatchObject({ activeProjectId: '', apiKey: '', projects: [] })
  })

  it('should store the detection data of a project', async () => {
    useSettingsStore.setState({ activeProjectId: 'p1', projects: [project()] })

    useSettingsStore.setState({ projects: [project(), project({ apiKey: 'console-b', id: 'p2' })] })

    await useSettingsStore.getState().updateProject('p1', { clientKeys: ['client-1'], gateHashes: ['123'] })

    expect(useSettingsStore.getState().projects[0]).toMatchObject({
      clientKeys: ['client-1'],
      gateHashes: ['123'],
    })
    expect(useSettingsStore.getState().projects[1]).toMatchObject({ clientKeys: [], gateHashes: [] })
    expect(projectsStorage.setValue).toHaveBeenCalled()
  })

  it('keeps the credential unavailable until the mirror write completes', async () => {
    useSettingsStore.setState({
      activeProjectId: 'p1',
      apiKey: 'console-a',
      isApiKeyLoading: false,
      projects: [project(), project({ apiKey: 'console-b', id: 'p2' })],
    })
    const mirror = Promise.withResolvers<void>()
    vi.mocked(apiKeyStorage.setValue).mockReturnValueOnce(mirror.promise)
    const switching = useSettingsStore.getState().setActiveProject('p2')

    expect(useSettingsStore.getState().apiKey).toBe('')
    expect(useSettingsStore.getState().isApiKeyLoading).toBeTruthy()

    mirror.resolve()
    await switching

    expect(useSettingsStore.getState().apiKey).toBe('console-b')
    expect(useSettingsStore.getState().isApiKeyLoading).toBeFalsy()
  })

  it('does not publish a late earlier activation over a newer choice', async () => {
    useSettingsStore.setState({
      activeProjectId: 'p1',
      apiKey: 'console-a',
      isApiKeyLoading: false,
      projects: [project(), project({ apiKey: 'console-b', id: 'p2' })],
    })
    const firstWrite = Promise.withResolvers<void>()
    vi.mocked(projectsStorage.setValue).mockReturnValueOnce(firstWrite.promise)
    const first = useSettingsStore.getState().setActiveProject('p2')
    const second = useSettingsStore.getState().setActiveProject('p1')
    firstWrite.resolve()
    await first

    expect(useSettingsStore.getState().apiKey).toBe('')

    await second

    expect(useSettingsStore.getState().apiKey).toBe('console-a')
    expect(vi.mocked(apiKeyStorage.setValue).mock.calls.at(-1)?.[0]).toBe('console-a')
  })

  it('does not expose a credential when persistence fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useSettingsStore.setState({
      activeProjectId: 'p1',
      apiKey: 'console-a',
      isApiKeyLoading: false,
      projects: [project(), project({ apiKey: 'console-b', id: 'p2' })],
    })
    vi.mocked(apiKeyStorage.setValue).mockRejectedValueOnce(new Error('Storage failure'))
    // The active id was written, but the key mirror still names the previous project.
    mockStorage(useSettingsStore.getState().projects, 'p2', 'console-a')

    await expect(useSettingsStore.getState().setActiveProject('p2')).rejects.toThrow('Storage failure')
    expect(useSettingsStore.getState().apiKey).toBe('')
    expect(useSettingsStore.getState().isApiKeyLoading).toBeTruthy()
  })

  it('restores the stored project when nothing could be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const stored = [project(), project({ apiKey: 'console-b', id: 'p2' })]
    mockStorage(stored, 'p1', 'console-a')
    useSettingsStore.setState({ activeProjectId: 'p1', apiKey: 'console-a', isApiKeyLoading: false, projects: stored })
    vi.mocked(projectsStorage.setValue).mockRejectedValueOnce(new Error('Storage failure'))

    await expect(useSettingsStore.getState().setActiveProject('p2')).rejects.toThrow('Storage failure')

    const state = useSettingsStore.getState()

    expect(state.activeProjectId).toBe('p1')
    expect(state.apiKey).toBe('console-a')
    expect(state.isApiKeyLoading).toBeFalsy()
  })

  it('runs the next change after a failed write', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const stored = [project(), project({ apiKey: 'console-b', id: 'p2' })]
    mockStorage(stored, 'p1', 'console-a')
    useSettingsStore.setState({ activeProjectId: 'p1', apiKey: 'console-a', isApiKeyLoading: false, projects: stored })
    vi.mocked(projectsStorage.setValue).mockRejectedValueOnce(new Error('Storage failure'))

    const failed = useSettingsStore.getState().setActiveProject('p2')
    const retried = useSettingsStore.getState().setActiveProject('p2')

    await expect(failed).rejects.toThrow('Storage failure')

    await retried

    expect(useSettingsStore.getState().apiKey).toBe('console-b')
    expect(useSettingsStore.getState().isApiKeyLoading).toBeFalsy()
  })

  it('ignores an external change while its own write is pending', async () => {
    mockStorage([project()], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    const write = Promise.withResolvers<void>()
    vi.mocked(projectsStorage.setValue).mockReturnValueOnce(write.promise)
    const adding = useSettingsStore.getState().addProject('console-new')
    vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ apiKey: 'console-other' })])
    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-other')

    vi.mocked(apiKeyStorage.watch).mock.calls[0][0]('console-other', 'console-a')
    write.resolve()
    await adding

    expect(useSettingsStore.getState().apiKey).toBe('console-new')
  })

  it('does not let a slow external read overwrite a newer one', async () => {
    mockStorage([project()], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    const slowRead = Promise.withResolvers<StatsigProject[]>()
    vi.mocked(projectsStorage.getValue)
      .mockReturnValueOnce(slowRead.promise)
      .mockResolvedValueOnce([project({ apiKey: 'console-new' })])
    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-new')
    const [[onApiKeyChange]] = vi.mocked(apiKeyStorage.watch).mock.calls

    onApiKeyChange('console-old', 'console-a')
    onApiKeyChange('console-new', 'console-old')
    await waitFor(() => {
      expect(useSettingsStore.getState().apiKey).toBe('console-new')
    })
    slowRead.resolve([project({ apiKey: 'console-old' })])
    await settle()

    expect(useSettingsStore.getState().apiKey).toBe('console-new')
  })

  it('drops an external read that a local write overtakes while the cache is cleared', async () => {
    mockStorage([project()], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    useSettingsStore.setState({ projects: [project(), project({ apiKey: 'console-b', id: 'p2' })] })
    const cacheCleared = Promise.withResolvers<void>()
    vi.spyOn(queryClient, 'cancelQueries').mockReturnValueOnce(cacheCleared.promise)
    // A metadata-only change from elsewhere whose key mirror disagrees: the store hides the key first.
    vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ label: 'Renamed' })])
    vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-stale')
    vi.mocked(projectsStorage.watch).mock.calls[0][0]([project({ label: 'Renamed' })], [project()])
    await waitFor(() => {
      expect(useSettingsStore.getState().isApiKeyLoading).toBeTruthy()
    })

    const switching = useSettingsStore.getState().setActiveProject('p2')
    cacheCleared.resolve()
    await switching

    expect(useSettingsStore.getState().activeProjectId).toBe('p2')
    expect(useSettingsStore.getState().apiKey).toBe('console-b')
  })

  it('keeps the credential hidden when an external read fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockStorage([project(), project({ apiKey: 'console-b', id: 'p2' })], 'p1', 'console-a')
    await useSettingsStore.getState().initialize()
    vi.mocked(projectsStorage.getValue).mockRejectedValue(new Error('Storage error'))

    vi.mocked(activeProjectIdStorage.watch).mock.calls[0][0]('p2', 'p1')

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith('Failed to read external project settings:', expect.any(Error))
    })

    expect(useSettingsStore.getState().apiKey).toBe('')
    expect(useSettingsStore.getState().isApiKeyLoading).toBeTruthy()
  })

  it('does not let a slow startup read overwrite a project added meanwhile', async () => {
    mockStorage([project()], 'p1', 'console-a')
    const startupRead = Promise.withResolvers<StatsigProject[]>()
    vi.mocked(projectsStorage.getValue).mockReturnValueOnce(startupRead.promise)

    const initializing = useSettingsStore.getState().initialize()
    await useSettingsStore.getState().addProject('console-new')
    startupRead.resolve([project()])
    await initializing

    expect(useSettingsStore.getState().apiKey).toBe('console-new')
  })

  it('keeps one set of storage watchers when initialized twice at once', async () => {
    mockStorage([project()], 'p1', 'console-a')
    const active = new Set<unknown>()
    for (const item of [projectsStorage, activeProjectIdStorage, apiKeyStorage]) {
      vi.mocked(item.watch).mockImplementation((callback) => {
        active.add(callback)
        return () => {
          active.delete(callback)
        }
      })
    }

    // React StrictMode runs the initializing effect twice.
    await Promise.all([useSettingsStore.getState().initialize(), useSettingsStore.getState().initialize()])

    expect(active.size).toBe(3)
  })

  describe('credential and cache handling', () => {
    const twoProjects = [project(), project({ apiKey: 'console-b', id: 'p2' })]

    beforeEach(() => {
      queryClient.clear()
    })

    it('keeps the credential, selection and cache on a metadata-only edit', async () => {
      useSettingsStore.setState({
        activeProjectId: 'p1',
        apiKey: 'console-a',
        isApiKeyLoading: false,
        projects: twoProjects,
      })
      markCachedSelection()

      const renaming = useSettingsStore.getState().updateProject('p1', { label: 'Renamed' })

      expect(useSettingsStore.getState().apiKey).toBe('console-a')

      await renaming

      expect(isCacheCleared()).toBeFalsy()
    })

    it('hides the credential and drops project data, but not the page user, on a project switch', async () => {
      useSettingsStore.setState({
        activeProjectId: 'p1',
        apiKey: 'console-a',
        isApiKeyLoading: false,
        projects: twoProjects,
      })
      markCachedSelection()

      await useSettingsStore.getState().setActiveProject('p2')

      expect(isCacheCleared()).toBeTruthy()
      expect(queryClient.getQueryData(['user-details', 1])).toBe('page user')
    })

    it('hides the credential when the active project gets a new key', () => {
      useSettingsStore.setState({
        activeProjectId: 'p1',
        apiKey: 'console-a',
        isApiKeyLoading: false,
        projects: twoProjects,
      })

      void useSettingsStore.getState().updateProject('p1', { apiKey: 'console-rotated' })

      expect(useSettingsStore.getState().apiKey).toBe('')
    })

    it('drops project data when switching between projects that share a key', async () => {
      const sharedKey = [project(), project({ id: 'p2' })]
      useSettingsStore.setState({
        activeProjectId: 'p1',
        apiKey: 'console-a',
        isApiKeyLoading: false,
        projects: sharedKey,
      })
      markCachedSelection()

      await useSettingsStore.getState().setActiveProject('p2')

      expect(isCacheCleared()).toBeTruthy()
    })

    it('drops project data when the projects are cleared during a pending switch', async () => {
      useSettingsStore.setState({ activeProjectId: '', apiKey: '', isApiKeyLoading: true, projects: [] })
      markCachedSelection()

      await useSettingsStore.getState().clearProjects()

      expect(isCacheCleared()).toBeTruthy()
    })

    it('hides the credential before reading storage when another page changes the active key', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      const read = Promise.withResolvers<StatsigProject[]>()
      vi.mocked(projectsStorage.getValue).mockReturnValueOnce(read.promise)
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-z')

      vi.mocked(projectsStorage.watch).mock.calls[0][0]([project({ apiKey: 'console-z' })], [project()])

      expect(useSettingsStore.getState().apiKey).toBe('')

      read.resolve([project({ apiKey: 'console-z' })])
      await waitFor(() => {
        expect(useSettingsStore.getState().apiKey).toBe('console-z')
      })
    })

    it.each([
      [
        'active id',
        () => {
          vi.mocked(activeProjectIdStorage.watch).mock.calls[0][0]('p1', 'p1')
        },
      ],
      [
        'key mirror',
        () => {
          vi.mocked(apiKeyStorage.watch).mock.calls[0][0]('console-a', 'console-a')
        },
      ],
    ])('keeps the credential while it re-reads an unchanged %s', async (_label, notify) => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()

      notify()

      expect(useSettingsStore.getState().apiKey).toBe('console-a')

      await settle()

      expect(useSettingsStore.getState().apiKey).toBe('console-a')
    })

    it('hides the credential at once when another page changes the key mirror', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()

      vi.mocked(apiKeyStorage.watch).mock.calls[0][0]('console-z', 'console-a')

      expect(useSettingsStore.getState().apiKey).toBe('')

      await settle()
    })

    it('drops project data when a projects change also switched the active project elsewhere', async () => {
      mockStorage(twoProjects, 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      markCachedSelection()
      vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue('p2')
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-b')

      vi.mocked(projectsStorage.watch).mock.calls[0][0](twoProjects, twoProjects)

      await waitFor(() => {
        expect(useSettingsStore.getState()).toMatchObject({ activeProjectId: 'p2', apiKey: 'console-b' })
      })

      expect(useSettingsStore.getState().isApiKeyLoading).toBeFalsy()
      expect(isCacheCleared()).toBeTruthy()
    })

    it('drops project data when another page switches to a project that shares the key', async () => {
      const sharedKey = [project(), project({ id: 'p2' })]
      mockStorage(sharedKey, 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      markCachedSelection()
      vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue('p2')

      vi.mocked(projectsStorage.watch).mock.calls[0][0](sharedKey, sharedKey)

      await waitFor(() => {
        expect(useSettingsStore.getState().activeProjectId).toBe('p2')
      })

      expect(isCacheCleared()).toBeTruthy()
    })

    it('drops project data when a re-read finds a new key for the same project', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      markCachedSelection()
      vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ apiKey: 'console-z' })])
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-z')

      // The id notification carries no change, but storage moved on by the time it is read.
      vi.mocked(activeProjectIdStorage.watch).mock.calls[0][0]('p1', 'p1')

      await waitFor(() => {
        expect(useSettingsStore.getState().apiKey).toBe('console-z')
      })

      expect(isCacheCleared()).toBeTruthy()
    })

    it('publishes a renamed project while the key mirror disagrees', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ label: 'Renamed' })])
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-stale')

      vi.mocked(projectsStorage.watch).mock.calls[0][0]([project({ label: 'Renamed' })], [project()])

      await waitFor(() => {
        expect(useSettingsStore.getState().projects[0].label).toBe('Renamed')
      })

      expect(useSettingsStore.getState()).toMatchObject({ apiKey: '', isApiKeyLoading: true })
    })

    it('waits when another page stores an active id that names no stored project', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockStorage(twoProjects, 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      vi.mocked(activeProjectIdStorage.getValue).mockResolvedValue('missing')
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('')

      vi.mocked(activeProjectIdStorage.watch).mock.calls[0][0]('missing', 'p1')

      await waitFor(() => {
        expect(useSettingsStore.getState().activeProjectId).toBe('missing')
      })

      expect(useSettingsStore.getState()).toMatchObject({ apiKey: '', isApiKeyLoading: true })
      expect(errorSpy).not.toHaveBeenCalled()
    })

    it('settles on an empty store when another page removes every project', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      mockStorage([], '', '')

      vi.mocked(projectsStorage.watch).mock.calls[0][0]([], [project()])

      await waitFor(() => {
        expect(useSettingsStore.getState().projects).toStrictEqual([])
      })

      expect(useSettingsStore.getState()).toMatchObject({ activeProjectId: '', apiKey: '', isApiKeyLoading: false })
    })

    it('does not fail when the changed project list no longer holds the active project', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      mockStorage([], '', '')

      const [[onProjectsChange]] = vi.mocked(projectsStorage.watch).mock.calls

      expect(() => {
        onProjectsChange([], [project()])
      }).not.toThrow()

      await settle()
    })
  })

  describe('concurrent external reads and local writes', () => {
    it('drops an external read whose cache reset outlasts a newer external read', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      const cacheCleared = Promise.withResolvers<void>()
      vi.spyOn(queryClient, 'cancelQueries').mockReturnValueOnce(cacheCleared.promise)
      vi.mocked(projectsStorage.getValue).mockResolvedValue([project({ label: 'Old' })])
      vi.mocked(apiKeyStorage.getValue).mockResolvedValue('console-stale')
      const [[onProjectsChange]] = vi.mocked(projectsStorage.watch).mock.calls

      // The first read finds a stale mirror and hides the key, then waits for the cache reset.
      onProjectsChange([project({ label: 'Old' })], [project()])
      await settle()
      mockStorage([project({ label: 'New' })], 'p1', 'console-a')
      onProjectsChange([project({ label: 'New' })], [project({ label: 'Old' })])
      await waitFor(() => {
        expect(useSettingsStore.getState().projects[0].label).toBe('New')
      })
      cacheCleared.resolve()
      await settle()

      expect(useSettingsStore.getState().projects[0].label).toBe('New')
      expect(useSettingsStore.getState().apiKey).toBe('console-a')
    })

    it('drops a slow external read that started before a local write and a newer read', async () => {
      mockStorage([project()], 'p1', 'console-a')
      await useSettingsStore.getState().initialize()
      const slowRead = Promise.withResolvers<StatsigProject[]>()
      vi.mocked(projectsStorage.getValue).mockReturnValueOnce(slowRead.promise)
      const [[onApiKeyChange]] = vi.mocked(apiKeyStorage.watch).mock.calls

      onApiKeyChange('console-old', 'console-a')
      await useSettingsStore.getState().updateProject('p1', { label: 'Local' })
      mockStorage([project({ label: 'Newest' })], 'p1', 'console-a')
      onApiKeyChange('console-a', 'console-old')
      await waitFor(() => {
        expect(useSettingsStore.getState().projects[0].label).toBe('Newest')
      })
      slowRead.resolve([project({ apiKey: 'console-old', label: 'Stale' })])
      await settle()

      expect(useSettingsStore.getState().projects[0].label).toBe('Newest')
      expect(useSettingsStore.getState().apiKey).toBe('console-a')
    })
  })

  it('should clear every project on logout', async () => {
    useSettingsStore.setState({ activeProjectId: 'p1', apiKey: 'console-a', projects: [project()] })

    await useSettingsStore.getState().clearProjects()

    const state = useSettingsStore.getState()

    expect(state.projects).toStrictEqual([])
    expect(state.activeProjectId).toBe('')
    expect(state.apiKey).toBe('')
    expect(apiKeyStorage.setValue).toHaveBeenCalledWith('')
  })
})
