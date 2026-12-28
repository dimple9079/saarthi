import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`), `axe violations on ${label}`).toEqual([])
}

/**
 * Headless Chromium has no speech engine. This fake speechSynthesis plays queued utterances one at a time,
 * firing onstart and onend asynchronously like a real engine (each utterance "lasts" window.__ttsMs ms).
 * It verifies the player's wiring and state, not audible output.
 */
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    type U = { text: string; lang: string; onstart?: () => void; onend?: () => void; onerror?: () => void }
    const w = window as unknown as Record<string, unknown>
    w.__spoken = [] as string[]
    w.__ttsMs = 150
    let queue: U[] = []
    let current: U | null = null
    let timer: number | undefined
    const next = () => {
      current = queue.shift() ?? null
      if (!current) return
      const u = current
      setTimeout(() => {
        if (current !== u) return
        ;(w.__spoken as string[]).push(u.text)
        u.onstart?.()
        timer = window.setTimeout(() => { if (current !== u) return; current = null; u.onend?.(); next() }, Number(w.__ttsMs))
      }, 5)
    }
    const synth = {
      get speaking() { return current !== null || queue.length > 0 },
      get pending() { return queue.length > 0 },
      get paused() { return false },
      speak(u: U) { queue.push(u); if (!current) next() },
      cancel() { queue = []; current = null; window.clearTimeout(timer) },
      pause() {}, resume() {}, getVoices() { return [] },
      addEventListener() {}, removeEventListener() {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
  })
}

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)

async function openFirstPhysicsTopic(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: /Class XI Physics/ }).click()
  await page.getByRole('link', { name: /Motion in a Straight Line/ }).click()
  await page.getByRole('link', { name: 'Position and displacement', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeFocused()
}

test('journey A + E: register in the UI, play the lesson, pause, continue, and resume after reload', async ({ page }) => {
  test.setTimeout(120_000)
  await fakeSpeech(page)
  const email = `e2e.learn.${Date.now()}@example.com`
  await page.goto('/register')
  await page.getByLabel('Name').fill('Learner A')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('e2e-password-1')
  await page.getByLabel('Class').selectOption('11')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()

  await openFirstPhysicsTopic(page)
  const controls = page.getByRole('group', { name: 'Lesson narration controls' })
  await axe(page, 'lesson with narration controls')

  // Slow the engine so the player can be paused while a section is being spoken.
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 1500 })
  await controls.getByRole('button', { name: 'Play from the start' }).click()
  const toggle = controls.getByRole('button', { name: 'Pause' })
  await expect(toggle).toBeVisible()
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(0)
  expect((await spoken(page))[0]).toContain('Position and displacement')
  await toggle.click()
  await expect(controls.getByRole('button', { name: 'Continue' })).toBeVisible()
  await expect(page.locator('#listen-position')).toContainText('Paused at')
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 100 })
  await controls.getByRole('button', { name: 'Continue' }).click()
  // The player advances by itself into numbered sections.
  await expect.poll(async () => (await spoken(page)).some((t) => /Section 2 of \d+/.test(t)), { timeout: 20_000 }).toBe(true)
  await controls.getByRole('button', { name: /^(Pause|Continue)$/ }).click()
  await controls.getByRole('button', { name: 'Stop' }).click().catch(() => {})
  await expect(controls.getByRole('button', { name: 'Play from the start' })).toBeVisible()
  const resumeName = await controls.getByRole('button', { name: /^Resume from section \d+$/ }).textContent()
  expect(resumeName).toMatch(/Resume from section ([2-9]|\d\d)/)

  // Journey E: the session and the server-saved lesson position survive a reload.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  await expect(controls.getByRole('button', { name: resumeName! })).toBeVisible()
  const before = (await spoken(page)).length
  await controls.getByRole('button', { name: resumeName! }).click()
  const n = resumeName!.match(/\d+/)![0]
  await expect.poll(async () => (await spoken(page)).slice(before).some((t) => t.startsWith(`Section ${n} of`))).toBe(true)
  await controls.getByRole('button', { name: 'Stop' }).click()

  // An expired access cookie is renewed through the refresh cookie without signing in again.
  const cookies = await page.context().cookies()
  expect(cookies.find((c) => c.name === 'saarthi_refresh')?.path).toBe('/api/auth')
  await page.context().clearCookies({ name: 'saarthi_session' })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  expect((await page.context().cookies()).some((c) => c.name === 'saarthi_session')).toBe(true)
})

test('journey F: answers typed while offline stay on screen, are saved when back online, and survive reload', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `e2e.offline.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Offline', class_level: 11 }, headers: HDR })).status()).toBe(201)
  await openFirstPhysicsTopic(page)
  await page.getByRole('navigation', { name: 'Lesson tools' }).getByRole('link', { name: /Take the assessment/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Assessment: Position and displacement/ })).toBeFocused()
  const form = page.getByRole('form', { name: /Assessment for/ })
  const items = form.getByRole('listitem').filter({ hasText: /^Question \d/ })
  await expect(items).toHaveCount(5)

  const answerItem = async (i: number) => {
    const item = items.nth(i)
    if ((await item.getByRole('radio').count()) > 0) {
      await item.getByRole('radio').first().check()
      return (await item.getByRole('radio').first().getAttribute('value'))!
    }
    await item.getByRole('textbox').fill('42')
    return '42'
  }

  const expectAnswered = async (i: number) => {
    const item = items.nth(i)
    if ((await item.getByRole('radio').count()) > 0) await expect(item.getByRole('radio').first()).toBeChecked()
    else await expect(item.getByRole('textbox')).toHaveValue('42')
  }

  await page.context().setOffline(true)
  await answerItem(0)
  await answerItem(1)
  // The failed save is reported once, visibly, and the form (with the answers) stays on screen.
  await expect(page.getByRole('heading', { name: 'Answers not saved to the server yet' })).toBeVisible({ timeout: 15_000 })
  await expect(form).toBeVisible()
  await expectAnswered(0)
  await expectAnswered(1)
  await axe(page, 'assessment with unsaved notice')

  await page.context().setOffline(false)
  await expect(page.getByRole('heading', { name: 'Answers not saved to the server yet' })).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByTestId('announcer')).toContainText('saved again')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: /Assessment: Position and displacement/ })).toBeVisible()
  await expect(items).toHaveCount(5)
  await expectAnswered(0)
  await expectAnswered(1)

  // An answer whose save failed is kept in this device's copy; reopening the page restores it and saves it.
  await page.context().setOffline(true)
  await answerItem(2)
  await expect(page.getByRole('heading', { name: 'Answers not saved to the server yet' })).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes('draft')))).toBe(true)
  // Block draft saves at the network layer so only the device copy can bring the answer back.
  await page.route('**/assessment/draft', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()))
  await page.context().setOffline(false)
  await page.reload()
  await expect(items).toHaveCount(5)
  await expectAnswered(2)
  await expect(page.getByTestId('announcer')).toContainText('Restored answers from this device')
  await page.unroute('**/assessment/draft')
})
