import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { usePageProject } from '@/src/hooks/use-page-project'

import { ProjectDetectionNotice } from './ProjectDetectionNotice'

const pageProject = vi.hoisted(() => ({ current: {} as ReturnType<typeof usePageProject> }))

vi.mock('@/src/hooks/use-page-project', () => ({
  usePageProject: () => pageProject.current,
}))

const setPageProject = (value: Partial<ReturnType<typeof usePageProject>>) => {
  pageProject.current = {
    activeLabel: undefined,
    detectedKey: undefined,
    hasProjects: true,
    reason: undefined,
    status: 'matched',
    ...value,
  }
}

describe('projectDetectionNotice', () => {
  beforeEach(() => {
    setPageProject({})
  })

  it('shows nothing without projects or while detection is pending', () => {
    setPageProject({ hasProjects: false })
    const { container, rerender } = render(<ProjectDetectionNotice />)

    expect(container).toBeEmptyDOMElement()

    setPageProject({ status: 'pending' })
    rerender(<ProjectDetectionNotice />)

    expect(container).toBeEmptyDOMElement()
  })

  it('names the active project and the signal that matched it', () => {
    setPageProject({ activeLabel: 'Shop', reason: 'origin' })
    render(<ProjectDetectionNotice />)

    expect(screen.getByText('Shop')).toBeInTheDocument()
    expect(screen.getByText(/pinned to this site\./u)).toBeInTheDocument()
  })

  it('falls back to a generic project name and no reason', () => {
    render(<ProjectDetectionNotice />)

    expect(screen.getByText('the active project')).toBeInTheDocument()
    expect(screen.getByText(/This page belongs to/u)).toHaveTextContent(/^This page belongs to the active project\.$/u)
  })

  it('shows the unknown SDK key, or a generic phrase when the key is missing', () => {
    setPageProject({ detectedKey: 'client-abc', status: 'unknown-project' })
    const { rerender } = render(<ProjectDetectionNotice />)

    expect(screen.getByText('client-abc')).toBeInTheDocument()

    setPageProject({ status: 'unknown-project' })
    rerender(<ProjectDetectionNotice />)

    expect(screen.getByText(/This page uses a Statsig SDK key, which none/u)).toBeInTheDocument()
  })

  it('explains an unverifiable page and a page without Statsig', () => {
    setPageProject({ status: 'unverifiable' })
    const { rerender } = render(<ProjectDetectionNotice />)

    expect(screen.getByText(/the page cannot be checked/u)).toBeInTheDocument()

    setPageProject({ status: 'no-statsig' })
    rerender(<ProjectDetectionNotice />)

    expect(screen.getByText(/No Statsig SDK was detected/u)).toBeInTheDocument()
  })
})
