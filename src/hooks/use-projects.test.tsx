import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useContextStore } from '@/src/store/use-context-store'
import { renderHook, renderInAct, waitFor } from '@/src/tests/utils/TestUtils'

import { useAddProject, useBackfillProjectFingerprints, useRefreshProject, useSwitchProject } from './use-projects'

const { addProjectMock, fetchProjectFingerprintMock, getActiveTabOriginMock, setActiveProjectMock, updateProjectMock } =
  vi.hoisted(() => ({
    addProjectMock: vi.fn(),
    fetchProjectFingerprintMock: vi.fn(),
    getActiveTabOriginMock: vi.fn(),
    setActiveProjectMock: vi.fn(),
    updateProjectMock: vi.fn(),
  }))

vi.mock('@/src/handlers/project-fingerprint', () => ({
  fetchProjectFingerprint: fetchProjectFingerprintMock,
}))

vi.mock('@/src/lib/tabs', () => ({
  getActiveTabOrigin: getActiveTabOriginMock,
}))

const settingsState: Record<string, unknown> = {}

vi.mock('@/src/store/use-settings-store', () => ({
  useSettingsStore: (selector: (state: unknown) => unknown) => selector(settingsState),
}))

const project = (overrides: Record<string, unknown> = {}) => ({
  apiKey: 'console-a',
  clientKeys: [],
  gateHashes: [],
  id: 'p1',
  label: 'Project 1',
  origins: [],
  ...overrides,
})

describe('project hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getActiveTabOriginMock.mockResolvedValue('https://app.example.com')
    addProjectMock.mockResolvedValue('p1')
    updateProjectMock.mockImplementation(async () => {})
    setActiveProjectMock.mockImplementation(async () => {})
    fetchProjectFingerprintMock.mockResolvedValue({ clientKeys: ['client-a'], gateHashes: [] })
    useContextStore.getState().reset()
    settingsState.addProject = addProjectMock
    settingsState.projects = []
    settingsState.setActiveProject = setActiveProjectMock
    settingsState.updateProject = updateProjectMock
  })

  it('stores the detection data of a newly added project', async () => {
    const { result } = await renderInAct(() => renderHook(() => useAddProject()))

    await expect(result.current('console-a')).resolves.toBe('p1')

    expect(addProjectMock).toHaveBeenCalledWith('console-a', undefined)
    expect(fetchProjectFingerprintMock).toHaveBeenCalledWith('console-a')
    expect(updateProjectMock).toHaveBeenCalledWith('p1', { clientKeys: ['client-a'], gateHashes: [] })
    expect(setActiveProjectMock).not.toHaveBeenCalled()
  })

  it('pins the inspected site to a project added for it', async () => {
    const { result } = await renderInAct(() => renderHook(() => useAddProject()))

    await result.current('console-a', true)

    expect(setActiveProjectMock).toHaveBeenCalledWith('p1', 'https://app.example.com')
  })

  it('re-reads the detection data of an existing project', async () => {
    const { result } = renderHook(() => useRefreshProject())

    await result.current('p2', 'console-b')

    expect(fetchProjectFingerprintMock).toHaveBeenCalledWith('console-b')
    expect(updateProjectMock).toHaveBeenCalledWith('p2', { clientKeys: ['client-a'], gateHashes: [] })
  })

  it('re-reads through the latest store action', async () => {
    const { rerender, result } = renderHook(() => useRefreshProject())
    const nextUpdateProject = vi.fn(async () => {})
    settingsState.updateProject = nextUpdateProject
    rerender()

    await result.current('p2', 'console-b')

    expect(nextUpdateProject).toHaveBeenCalledWith('p2', { clientKeys: ['client-a'], gateHashes: [] })
  })

  it('pins the current origin when the project is picked manually', async () => {
    const activation = Promise.withResolvers<void>()
    setActiveProjectMock.mockReturnValue(activation.promise)
    // RenderInAct lets the active tab origin resolve before the manual switch pins it
    const { result } = await renderInAct(() => renderHook(() => useSwitchProject()))
    const switching = result.current('p2', true)

    expect(setActiveProjectMock).toHaveBeenCalledWith('p2', 'https://app.example.com')

    activation.resolve()
    await switching
  })

  it('clears the popup-only manual choice when Settings pins another project', async () => {
    useContextStore.getState().setManualProject('p1')
    const { result } = await renderInAct(() => renderHook(() => useSwitchProject()))

    await result.current('p2', true)

    expect(useContextStore.getState().manualProjectId).toBeUndefined()
  })

  it('preserves the popup-only choice when the project picker activates it', async () => {
    useContextStore.getState().setManualProject('p2')
    const { result } = await renderInAct(() => renderHook(() => useSwitchProject()))

    await result.current('p2')

    expect(useContextStore.getState().manualProjectId).toBe('p2')
  })

  it('does not pin the origin when the switch is automatic', async () => {
    const { result } = await renderInAct(() => renderHook(() => useSwitchProject()))

    await result.current('p2')

    expect(setActiveProjectMock).toHaveBeenCalledWith('p2', undefined)
  })
})

describe('useBackfillProjectFingerprints', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchProjectFingerprintMock.mockResolvedValue({ clientKeys: ['client-a'], gateHashes: [] })
    settingsState.projects = []
    settingsState.updateProject = updateProjectMock
  })

  it('looks up the identifiers of projects that have none', async () => {
    settingsState.projects = [project({ apiKey: 'console-backfill', id: 'p-backfill' })]

    await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
      }),
    )

    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalledWith('p-backfill', { clientKeys: ['client-a'], gateHashes: [] })
    })

    expect(fetchProjectFingerprintMock).toHaveBeenCalledWith('console-backfill')
  })

  it('stores a lookup that finds only gate hashes', async () => {
    fetchProjectFingerprintMock.mockResolvedValue({ clientKeys: [], gateHashes: ['1'] })
    settingsState.projects = [project({ apiKey: 'console-hashes', id: 'p-hashes' })]

    await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
      }),
    )

    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalledWith('p-hashes', { clientKeys: [], gateHashes: ['1'] })
    })
  })

  it('looks up a project that appears after the first render', async () => {
    const { rerender } = await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
      }),
    )
    settingsState.projects = [project({ apiKey: 'console-later', id: 'p-later' })]
    rerender()

    await waitFor(() => {
      expect(fetchProjectFingerprintMock).toHaveBeenCalledWith('console-later')
    })
  })

  it('leaves projects that already know their identifiers alone', async () => {
    settingsState.projects = [project({ clientKeys: ['client-a'] }), project({ gateHashes: ['1'], id: 'p2' })]

    await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
      }),
    )

    expect(fetchProjectFingerprintMock).not.toHaveBeenCalled()
  })

  it('does not store an empty lookup and does not retry it in the same session', async () => {
    fetchProjectFingerprintMock.mockResolvedValue({ clientKeys: [], gateHashes: [] })
    settingsState.projects = [project({ apiKey: 'console-empty', id: 'p-empty' })]

    const { rerender } = await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
      }),
    )

    await waitFor(() => {
      expect(fetchProjectFingerprintMock).toHaveBeenCalledTimes(1)
    })
    // The store publishes a new list on every change, even when the project stays the same.
    settingsState.projects = [project({ apiKey: 'console-empty', id: 'p-empty' })]
    rerender()

    expect(updateProjectMock).not.toHaveBeenCalled()
    expect(fetchProjectFingerprintMock).toHaveBeenCalledTimes(1)
  })
})

describe('adding a project while the backfill runs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getActiveTabOriginMock.mockResolvedValue('https://app.example.com')
    fetchProjectFingerprintMock.mockResolvedValue({ clientKeys: ['client-new'], gateHashes: [] })
    settingsState.projects = []
    settingsState.setActiveProject = setActiveProjectMock
    settingsState.updateProject = updateProjectMock
  })

  it('looks up the identifiers of the new project only once', async () => {
    const view: { rerender?: () => void } = {}
    // Like the store, publish the new project and re-render before the save finishes.
    settingsState.addProject = async (apiKey: string) => {
      settingsState.projects = [project({ apiKey, id: 'p-new' })]
      view.rerender?.()
      await Promise.resolve()
      return 'p-new'
    }
    const { rerender, result } = await renderInAct(() =>
      renderHook(() => {
        useBackfillProjectFingerprints()
        return useAddProject()
      }),
    )
    view.rerender = rerender

    await result.current('console-new')

    await waitFor(() => {
      expect(updateProjectMock).toHaveBeenCalledWith('p-new', { clientKeys: ['client-new'], gateHashes: [] })
    })

    expect(fetchProjectFingerprintMock.mock.calls).toStrictEqual([['console-new']])
  })
})
