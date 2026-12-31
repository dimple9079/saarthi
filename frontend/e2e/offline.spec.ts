import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('save approved lesson offline, verify student-namespaced storage with no secrets, and clear on sign-out', async ({ page, request }) => {
  const email = `offline.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)
  const userId = (await reg.json()).id as number

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Open approved lesson and save offline
  await page.goto('/topics/1')
  const saveBtn = page.getByRole('button', { name: /save lesson offline/i })
  await expect(saveBtn).toBeVisible()
  await saveBtn.click()
  await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible()

  // Verify student-namespaced storage contains approved practice_questions and zero passwords/tokens
  const raw = await page.evaluate((id) => window.localStorage.getItem(`saarthi:offline:${id}:lessons`), userId)
  expect(raw).toBeTruthy()
  const parsed = JSON.parse(raw!)
  expect(Array.isArray(parsed['1']?.practice_questions)).toBe(true)
  expect(parsed['1'].practice_questions.length).toBeGreaterThan(0)
  expect(raw!).not.toContain('Password123!')
  expect(raw!).not.toContain('refresh_token')

  // Sign out clears user's offline data
  await page.getByRole('button', { name: /sign out/i }).first().click()
  await expect(page).toHaveURL('/login')
  const afterLogout = await page.evaluate((id) => window.localStorage.getItem(`saarthi:offline:${id}:lessons`), userId)
  expect(afterLogout).toBeNull()
})
