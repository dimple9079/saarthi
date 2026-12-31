import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('offline narration toolbar: real reload, actual localService voice check, rate persistence, controls, zero cloud requests', async ({ page, context, request }) => {
  const email = `offtts.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline TTS', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  // 1. Login online, ensure SW active, download Topic 1
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready
    if (!r.active) throw new Error('SW not active')
  })
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /saved offline/i })).toBeVisible()

  // 2. Disable network & perform FULL reload on /topics/1
  const outboundWhileOffline: string[] = []
  page.on('request', (req) => {
    if (req.url().startsWith('http') && !req.url().startsWith('http://127.0.0.1:8000/assets/')) {
      outboundWhileOffline.push(req.url())
    }
  })
  await context.setOffline(true)
  await page.reload()

  const toolbar = page.locator('section[aria-label="Offline narration controls"]')
  await expect(toolbar).toBeVisible()
  await expect(toolbar.getByRole('button', { name: /read lesson aloud/i })).toBeVisible()

  // 3. Inspect ACTUAL browser voices (never fabricated)
  const voiceInfo = await page.evaluate(() => {
    const synth = window.speechSynthesis
    if (!synth || typeof synth.getVoices !== 'function') return { supported: false, total: 0, localCount: 0, sample: [] }
    const vs = synth.getVoices()
    const locals = vs.filter((v) => v.localService === true)
    return {
      supported: true,
      total: vs.length,
      localCount: locals.length,
      sample: locals.slice(0, 3).map((v) => ({ name: v.name, lang: v.lang, localService: v.localService })),
    }
  })
  console.log('CHROMIUM_VOICE_REPORT:', JSON.stringify(voiceInfo))

  // 4. Test persistent speaking rate across full offline reload
  await toolbar.getByLabel('Speed').selectOption('1.25')
  await page.reload()
  await expect(page.locator('section[aria-label="Offline narration controls"]').getByLabel('Speed')).toHaveValue('1.25')

  // 5. Exercise Read / Pause / Resume / Stop and assert truthful status text
  const tbar = page.locator('section[aria-label="Offline narration controls"]')
  await tbar.getByRole('button', { name: /read lesson aloud/i }).click()
  const statusText = await tbar.getByRole('status').textContent()
  if (voiceInfo.localCount > 0) {
    expect(statusText).toMatch(/reading offline lesson with local voice/i)
  } else {
    expect(statusText).toMatch(/no local offline voice|unavailable|screen reader/i)
  }
  await tbar.getByRole('button', { name: /^pause$/i }).click()
  await expect(tbar.getByRole('status')).toContainText(/paused/i)
  await tbar.getByRole('button', { name: /^resume$/i }).click()
  await expect(tbar.getByRole('status')).toContainText(/resumed/i)
  await tbar.getByRole('button', { name: /^stop$/i }).click()
  await expect(tbar.getByRole('status')).toContainText(/stopped/i)

  // 6. Verify ZERO external cloud TTS/STT requests occurred while offline
  const cloudHits = outboundWhileOffline.filter((u) => !u.startsWith('http://127.0.0.1:8000'))
  expect(cloudHits).toEqual([])

  // Restore online cleanly
  await context.setOffline(false)
})
