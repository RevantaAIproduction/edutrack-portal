import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { UserThemeProvider, useUserTheme } from './theme'

function ThemeProbe() {
  const { theme, setTheme } = useUserTheme()
  return <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme}</button>
}

describe('per-user appearance preference', () => {
  beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.theme })

  it('saves dark mode for the current account and applies it to the document', () => {
    render(<UserThemeProvider userId="student-1"><ThemeProbe /></UserThemeProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'light' }))
    expect(screen.getByRole('button', { name: 'dark' })).toBeTruthy()
    expect(localStorage.getItem('edutrack.theme.student-1')).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('loads only the signed-in user’s saved theme', () => {
    localStorage.setItem('edutrack.theme.student-2', 'dark')
    render(<UserThemeProvider userId="student-1"><ThemeProbe /></UserThemeProvider>)
    expect(screen.getByRole('button', { name: 'light' })).toBeTruthy()
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
