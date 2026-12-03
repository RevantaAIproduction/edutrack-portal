import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  maybeSingle: vi.fn(),
  callbacks: [] as Array<(event: string, session: unknown) => void>,
}))

vi.mock('./supabase', () => ({ supabase: { auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange }, from: mocks.from } }))

import { AuthProvider, useAuth } from './auth'

const session = { user: { id: 'user-1' }, access_token: 'test-token' }
const profile = { id: 'user-1', email: 'admin@edutrack.test', full_name: 'Test Admin', role: 'admin', is_active: true }
function Probe() {
  const { session: active, profile: current, loading, authError } = useAuth()
  return <output>{JSON.stringify({ id: active?.user.id ?? null, role: current?.role ?? null, loading, authError })}</output>
}

describe('authentication bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.callbacks.length = 0
    mocks.onAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
      mocks.callbacks.push(callback)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: mocks.maybeSingle }) }) })
    mocks.maybeSingle.mockResolvedValue({ data: profile, error: null })
  })

  it('restores the stored session and linked profile before resolving protected routes', async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null })
    render(<AuthProvider><Probe /></AuthProvider>)
    await waitFor(() => expect(screen.getByText(/"role":"admin"/)).toBeTruthy())
    expect(screen.getByText(/"loading":false/)).toBeTruthy()
  })

  it('does not let a stale initial session result overwrite a newer sign-in event', async () => {
    let resolveInitial!: (value: { data: { session: null }; error: null }) => void
    mocks.getSession.mockReturnValue(new Promise(resolve => { resolveInitial = resolve }))
    render(<AuthProvider><Probe /></AuthProvider>)
    await act(async () => { mocks.callbacks[0]('SIGNED_IN', session) })
    await waitFor(() => expect(screen.getByText(/"id":"user-1","role":"admin"/)).toBeTruthy())
    await act(async () => { resolveInitial({ data: { session: null }, error: null }) })
    await waitFor(() => expect(screen.getByText(/"id":"user-1","role":"admin"/)).toBeTruthy())
  })
})
