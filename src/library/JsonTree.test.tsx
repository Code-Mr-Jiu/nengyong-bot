import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { JsonTree } from './JsonTree'

afterEach(cleanup)

it('lays out a folded branch only once it is opened', async () => {
  render(<JsonTree value={{ outer: { folded: { leaf: 'inside' } } }} />)
  expect(screen.queryByText('"inside"')).not.toBeInTheDocument()
  await userEvent.click(screen.getByText('folded:'))
  expect(screen.getByText('"inside"')).toBeInTheDocument()
})
