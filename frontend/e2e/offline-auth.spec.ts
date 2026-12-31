import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('offline auth: real setOffline(true) full reload on /topics/1 opens cached lesson & practice, expired grant denies, reconnect restores', async ({ page, context, request }) => {
  const email = `offauth.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline Auth Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)
  const userId = (await reg.json()).id as number

  // 1. Authenticate online & ensure Service Worker is active
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready
    if (!r.active) throw new Error('SW not active')
  })

  // 2. Download approved Topic 1 package online
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible()

  // 3. Verify offline grant created with NO credentials/tokens
  const grantRaw = await page.evaluate(() => window.localStorage.getItem('saarthi:offline:grant'))
  expect(grantRaw).toBeTruthy()
  const grant = JSON.parse(grantRaw!)
  expect(grant.user_id).toBe(userId)
  expect(grantRaw!).not.toContain('Password123!')
  expect(grantRaw!).not.toContain('refresh_token')
  expect(grantRaw!).not.toContain('email')

  // 4. Disable REAL browser network and perform FULL page reload on /topics/1
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText(/viewing saved offline copy/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: /offline practice/i })).toBeVisible()

  // 5. Expired grant must deny offline access on reload
  await page.evaluate((uid) => {
    window.localStorage.setItem('saarthi:offline:grant', JSON.stringify({
      user_id: uid,
      display_name: 'Offline Auth Student',
      class_level: 11,
      expires_at: Date.now() - 1000,
    }))
  }, userId)
  await page.reload()
  await expect(page).toHaveURL('/login')

  // 6. Reconnect and verify normal server authentication restores seamlessly
  await context.setOffline(false)
  await page.goto('/topics/1')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Logout clears grant and student data
  await page.getByRole('button', { name: /sign out/i }).first().click()
  await expect(page).toHaveURL('/login')
  expect(await page.evaluate(() => window.localStorage.getItem('saarthi:offline:grant'))).toBeNull()
})
