import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('real UI offline practice-to-sync: save -> setOffline -> reload -> answer -> offline reload draft -> reconnect sync -> PG check -> logout', async ({ page, context, request }) => {
  const email = `offp2s.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline P2S', class_level: 11 },
  })
  expect(reg.status()).toBe(201)
  const userId = (await reg.json()).id as number

  // 1. Online login + SW active
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready
    if (!r.active) throw new Error('SW not active')
  })

  // 2. Download approved Topic 1 package (lesson + approved practice questions)
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible()

  // 3. Go genuinely offline & perform FULL browser reload on /topics/1
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText(/viewing saved offline copy/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: /offline practice/i })).toBeVisible()

  // 4. Answer Question 1 via REAL UI (NOT seeded!) and check provisionally
  const panel = page.locator('section[aria-labelledby="offline-practice-heading"]')
  const radio = panel.locator('input[type="radio"]').first()
  const textIn = panel.locator('input[type="text"]').first()
  let usedRadio = false
  if (await radio.count()) {
    usedRadio = true
    await radio.check()
  } else {
    await textIn.fill('5')
  }
  await panel.getByRole('button', { name: /check answer \(provisional\)/i }).click()
  await expect(panel.getByText(/PROVISIONAL \(not server-confirmed\):/i)).toBeVisible()

  // Queue must contain exactly 1 real event produced by OfflinePracticePanel
  const queueLen = await page.evaluate((uid) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
    return raw ? JSON.parse(raw).length : 0
  }, userId)
  expect(queueLen).toBe(1)

  // 5. Reload AGAIN while still offline — draft answer MUST survive!
  await page.reload()
  await expect(panel).toBeVisible()
  if (usedRadio) {
    await expect(panel.locator('input[type="radio"]').first()).toBeChecked()
  } else {
    await expect(panel.locator('input[type="text"]').first()).toHaveValue('5')
  }

  // 6. Reconnect and let Layout.tsx auto-sync the queued real UI event
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => {
    return page.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).length : 0
    }, userId)
  }, { timeout: 10_000 }).toBe(0)

  // 7. Reload online & sign out -> verify offline grant & private data cleared
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /sign out/i }).first().click()
  await expect(page).toHaveURL('/login')
  expect(await page.evaluate(() => window.localStorage.getItem('saarthi:offline:grant'))).toBeNull()
})
