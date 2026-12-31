import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('offline journey: download package, SW cache check, offline practice & provisional grading, reload, cleanup', async ({ page, context, request }) => {
  const email = `offj.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline Journey', class_level: 11 },
  })
  expect(reg.status()).toBe(201)
  const userId = (await reg.json()).id as number

  // 1. Authenticate online
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Ensure SW is active for offline app-shell reload
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready
    if (!r.active) throw new Error('SW not active')
  })

  // 2–3. Open approved Topic 1 and download offline package (lesson + approved practice_questions)
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible()

  // 4. Verify saved package in student-namespaced storage + zero secrets
  const pkg = await page.evaluate((id) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${id}:lessons`)
    return raw ? JSON.parse(raw) : null
  }, userId)
  expect(pkg?.['1']?.practice_questions?.length).toBeGreaterThan(0)
  const rawStr = JSON.stringify(pkg)
  expect(rawStr).not.toContain('Password123!')
  expect(rawStr).not.toContain('refresh_token')

  // Security: verify zero /api/* entries in shared Cache Storage
  const apiCached = await page.evaluate(async () => {
    const names = await caches.keys()
    for (const n of names) {
      const c = await caches.open(n)
      for (const r of await c.keys()) {
        if (r.url.includes('/api/')) return true
      }
    }
    return false
  })
  expect(apiCached).toBe(false)

  // 5–7. Abort ONLY /api/topics/1 to simulate offline lesson fetch while keeping authenticated session
  await page.route('**/api/topics/1**', (route) => route.abort('internetdisconnected'))
  await page.goto('/topics/1')
  await expect(page.getByText(/viewing saved offline copy/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: /offline practice/i })).toBeVisible()

  // 8–10. Answer first question offline and verify PROVISIONAL grading
  const firstRadio = page.locator('section[aria-labelledby="offline-practice-heading"] input[type="radio"]').first()
  const firstInput = page.locator('section[aria-labelledby="offline-practice-heading"] input[type="text"]').first()
  if (await firstRadio.count()) {
    await firstRadio.check()
  } else {
    await firstInput.fill('5')
  }
  await page.getByRole('button', { name: /check answer \(provisional\)/i }).click()
  await expect(page.getByText(/PROVISIONAL \(not server-confirmed\):/i)).toBeVisible()

  // Verify draft and idempotent pending queue persisted in student-namespaced storage
  const queueLen = await page.evaluate((id) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${id}:queue`)
    return raw ? JSON.parse(raw).length : 0
  }, userId)
  expect(queueLen).toBe(1)

  // 11. Reconnect and verify logout clears student-scoped data cleanly
  await page.unroute('**/api/topics/1**')
  await page.getByRole('button', { name: /sign out/i }).first().click()
  await expect(page).toHaveURL('/login')
  const afterLogout = await page.evaluate((id) => ({
    lessons: window.localStorage.getItem(`saarthi:offline:${id}:lessons`),
    queue: window.localStorage.getItem(`saarthi:offline:${id}:queue`),
    practice: window.localStorage.getItem(`saarthi:offline:${id}:practice`),
  }), userId)
  expect(afterLogout).toEqual({ lessons: null, queue: null, practice: null })

  // Keep context online check clean
  await context.setOffline(false)
})
