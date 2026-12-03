import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

type SeededCredentials = { users: { role: string; email: string; password: string }[] }
const credentialsPath = resolve(process.cwd(), 'test-credentials.local.json')
const credentials = existsSync(credentialsPath)
  ? JSON.parse(readFileSync(credentialsPath, 'utf8')) as SeededCredentials
  : null

test('sign-in is available without exposing demo role selection',async({page})=>{
  await page.goto('/login')
  await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.getByText(/admin@edutrack.test/i)).toHaveCount(0)
})

test('public feedback page is independent from the administration shell',async({page})=>{
  await page.goto('/public/feedback/invalid-link')
  await expect(page.getByText(/This link isn’t available/i)).toBeVisible()
  await expect(page.getByRole('navigation',{name:'Main navigation'})).toHaveCount(0)
})

const roleCases = [
  { role: 'admin', label: 'Administrator', forbidden: [] as string[], required: ['Administration', 'Reports'] },
  { role: 'management', label: 'Management', forbidden: ['Administration'], required: ['Reports', 'Courses & batches'] },
  { role: 'trainer', label: 'Trainer', forbidden: ['Administration', 'Settings'], required: ['Attendance', 'Courses & batches'] },
  { role: 'student', label: 'Student', forbidden: ['Administration', 'Settings', 'Reports', 'Courses & batches'], required: ['Attendance', 'Feedback'] },
]

for (const expected of roleCases) {
  test(`${expected.role} can sign in, sees scoped navigation, and signs out`, async ({ page }) => {
    test.skip(!credentials, 'Run the staging seed first to create ignored local test credentials.')
    const account = credentials!.users.find(user => user.role === expected.role)
    expect(account, `Missing seeded ${expected.role} account`).toBeTruthy()
    await page.goto('/login')
    await page.getByLabel('Email address').fill(account!.email)
    await page.getByLabel('Password').fill(account!.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByText(expected.label, { exact: true })).toBeVisible()
    const navigation = page.getByRole('navigation', { name: 'Main navigation' })
    for (const label of expected.required) await expect(navigation.getByText(label, { exact: true })).toBeVisible()
    for (const label of expected.forbidden) await expect(navigation.getByText(label, { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: /sign out/i }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
}
