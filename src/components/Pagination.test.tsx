import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Pagination } from './Pagination'

describe('Pagination', () => {
  it('announces the visible range and advances pages accessibly', () => {
    const onPageChange = vi.fn()
    render(<Pagination count={61} page={0} pageSize={25} label="Student records" onPageChange={onPageChange} />)

    expect(screen.getByRole('navigation', { name: 'Student records pagination' })).toBeTruthy()
    expect(screen.getByText('Showing 1–25 of 61')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('hides controls when the list fits on one page', () => {
    const { container } = render(<Pagination count={12} page={0} pageSize={25} label="Trainer records" onPageChange={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })
})
