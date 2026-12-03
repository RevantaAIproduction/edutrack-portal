import { createContext, useContext, useEffect, useMemo, useState } from 'react'

export type Theme = 'light' | 'dark'
type ThemeContextValue = { theme: Theme; setTheme: (theme: Theme) => void }
const ThemeContext = createContext<ThemeContextValue>({ theme: 'light', setTheme: () => {} })

export function UserThemeProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light')
  useEffect(() => {
    const saved = localStorage.getItem(`edutrack.theme.${userId}`)
    const next: Theme = saved === 'dark' ? 'dark' : 'light'
    setThemeState(next)
    document.documentElement.dataset.theme = next
  }, [userId])
  const setTheme = (next: Theme) => {
    setThemeState(next)
    localStorage.setItem(`edutrack.theme.${userId}`, next)
    document.documentElement.dataset.theme = next
  }
  const value = useMemo(() => ({ theme, setTheme }), [theme, userId])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useUserTheme = () => useContext(ThemeContext)
