import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Group } from '@/src/types/statsig'

import { makeExperimentOverride, makeUserIDOverride } from '@/src/tests/fixtures/statsig'
import { renderWithProviders } from '@/src/tests/utils/TestUtils'

import { OverridesList } from './OverridesList'

const groups: Group[] = [
  { id: 'group_z', name: 'Zeta', parameterValues: {}, size: 50 },
  { id: 'group_a', name: 'Alpha', parameterValues: {}, size: 50 },
]

const overridesData = {
  overrides: [
    makeExperimentOverride({ groupID: 'group_z', name: 'gate_in_zeta', type: 'gate' }),
    makeExperimentOverride({ groupID: 'group_a', name: 'gate_in_alpha', type: 'gate' }),
    makeExperimentOverride({ groupID: 'unknown_group', name: 'gate_in_unknown', type: 'segment' }),
  ],
  userIDOverrides: [
    { ...makeUserIDOverride({ groupID: 'group_z', ids: ['user_zeta'] }), isCurrentUser: true },
    { ...makeUserIDOverride({ groupID: 'group_a', ids: ['user_alpha'] }), isCurrentUser: true },
  ],
}

const renderList = (canEdit = true) => {
  const onDeleteOverride = vi.fn()
  const result = renderWithProviders(
    <OverridesList
      canEdit={canEdit}
      groups={groups}
      isPending={false}
      onCreateOverrideClick={vi.fn()}
      onDeleteOverride={onDeleteOverride}
      overridesData={overridesData}
    />,
  )
  return { ...result, onDeleteOverride }
}

const gateTable = () => screen.getByText('Gate/Segment Overrides').parentElement!
const userTable = () => screen.getByText('User Overrides').parentElement!

const columnText = (container: HTMLElement, column: number) =>
  within(container)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[column].textContent)

describe('overridesList', () => {
  it('shows the group name, or the group ID when the group is unknown', () => {
    renderList()

    const row = within(gateTable()).getByText('gate_in_unknown').closest('tr')!

    expect(within(row).getAllByText('unknown_group').length).toBeGreaterThanOrEqual(1)
    expect(within(gateTable()).getByText('Zeta')).toBeInTheDocument()
    expect(within(userTable()).getByText('Alpha')).toBeInTheDocument()
  })

  it('sorts both tables by group name, not by group ID', async () => {
    const { user } = renderList()

    await user.click(within(gateTable()).getByRole('button', { name: 'Group' }))

    expect(columnText(gateTable(), 1)).toStrictEqual(['gate_in_alpha', 'gate_in_unknown', 'gate_in_zeta'])

    await user.click(within(userTable()).getByRole('button', { name: 'Group' }))

    expect(columnText(userTable(), 0)).toStrictEqual(['user_alphaYou', 'user_zetaYou'])
  })

  it('deletes a gate override from its row', async () => {
    const { user, onDeleteOverride } = renderList()

    const row = within(gateTable()).getByText('gate_in_zeta').closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Delete override' }))

    expect(onDeleteOverride).toHaveBeenCalledWith(overridesData.overrides[0])
  })

  it('disables the delete and add buttons for a read-only key', () => {
    renderList(false)

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete override' })

    expect(deleteButtons.length).toBeGreaterThan(0)

    for (const button of deleteButtons) {
      expect(button).toBeDisabled()
    }

    expect(screen.getByRole('button', { name: /Add Manual/iu })).toBeDisabled()
  })

  it('shows empty tables before the overrides load', () => {
    renderWithProviders(
      <OverridesList
        canEdit
        groups={groups}
        isPending={false}
        onCreateOverrideClick={vi.fn()}
        onDeleteOverride={vi.fn()}
        overridesData={undefined}
      />,
    )

    expect(within(gateTable()).getAllByRole('row')).toHaveLength(2)
  })
})
