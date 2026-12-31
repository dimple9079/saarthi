import { test, expect } from '@playwright/test'

test('PWA service worker activates, caches only shell/static assets (no /api/*), and survives offline full reload', async ({ page, context }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()

  // Wait for service worker to register & activate
  const swReady = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    return { active: Boolean(reg.active), scope: reg.scope }
  })
  expect(swReady.active).toBe(true)

  // Inspect Cache Storage: must contain app shell, must NEVER contain /api/*
  const cachedUrls = await page.evaluate(async () => {
    const names = await caches.keys()
    const out: string[] = []
    for (const n of names) {
      const c = await caches.open(n)
      const reqs = await c.keys()
      for (const r of reqs) out.push(r.url)
    }
    return out
  })
  expect(cachedUrls.some((u) => u.endsWith('/index.html'))).toBe(true)
  expect(cachedUrls.some((u) => u.includes('/api/'))).toBe(false)

  // Disable network and perform a FULL browser reload
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#root')).toBeAttached()
  // Bring network back cleanly
  await context.setOffline(false)
})
