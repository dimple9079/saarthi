import { test, expect, type Page } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

async function fakeVoice(page: Page) {
  await page.addInitScript(() => {
    type U = { text: string; onstart?: () => void; onend?: () => void }
    type Rec = { onresult: ((e: unknown) => void) | null; onend: (() => void) | null; onerror: ((e: unknown) => void) | null; startedAt: number; live: boolean }
    const w = window as unknown as Record<string, unknown>
    const spoken: string[] = []
    w.__spoken = spoken
    let rec: Rec | null = null
    class FakeRec {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      startedAt = 0; live = false
      start() { this.live = true; this.startedAt = Date.now(); rec = this as unknown as Rec }
      private end() { if (!this.live) return; this.live = false; if (rec === (this as unknown as Rec)) rec = null; setTimeout(() => this.onend?.(), 10) }
      stop() { this.end() }
      abort() { this.end() }
    }
    w.webkitSpeechRecognition = FakeRec
    w.SpeechRecognition = FakeRec
    w.__hear = (text: string) => {
      if (!rec || !rec.live || Date.now() - rec.startedAt < 150) return false
      rec.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] })
      return true
    }
    let queue: U[] = []
    let current: U | null = null
    let timer: number | undefined
    const next = () => {
      current = queue.shift() ?? null
      if (!current) return
      const u = current
      setTimeout(() => {
        if (current !== u) return
        spoken.push(u.text)
        u.onstart?.()
        timer = window.setTimeout(() => { if (current !== u) return; current = null; u.onend?.(); next() }, 40)
      }, 5)
    }
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        get speaking() { return current !== null || queue.length > 0 },
        get pending() { return queue.length > 0 },
        paused: false,
        speak(u: U) { queue.push(u); if (!current) next() },
        cancel() { queue = []; current = null; window.clearTimeout(timer) },
        pause() {}, resume() {}, getVoices() { return [] },
        addEventListener() {}, removeEventListener() {},
      },
    })
  })
}

async function say(page: Page, text: string, expected: RegExp) {
  const before = await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.length)
  await expect.poll(
    () => page.evaluate((t) => (window as unknown as { __hear: (t: string) => boolean }).__hear(t), text),
    { message: `microphone open for "${text}"`, timeout: 15_000 },
  ).toBe(true)
  await expect.poll(
    async () => page.evaluate((b) => (window as unknown as { __spoken: string[] }).__spoken.slice(b).join(' '), before),
    { message: `spoken reply to "${text}"`, timeout: 15_000 },
  ).toMatch(expected)
}

test('audio graph intelligence voice exploration on a real approved lesson', async ({ page }) => {
  test.setTimeout(30_000)
  await fakeVoice(page)
  const email = `e2e.graph.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Graph Explorer', class_level: 11 }, headers: HDR })).status()).toBe(201)

  const topicsRes = await page.request.get('/api/available-topics')
  expect(topicsRes.status()).toBe(200)
  const topics = await topicsRes.json() as { id: number; title: string }[]
  const graphTopic = topics.find((t) => /graph/i.test(t.title)) ?? topics[0]
  expect(graphTopic).toBeTruthy()

  await page.goto(`/topics/${graphTopic.id}`)
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(graphTopic.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') })).toBeVisible()
  await expect(page.getByText(/Audio analysis ready:/i).first()).toBeVisible()

  await page.keyboard.press('Alt+Shift+V')
  await say(page, 'explain this graph', /1\. What it represents:[\s\S]*2\. Axes and units:[\s\S]*7\. Quick check:/i)
  await say(page, 'describe the axes', /Horizontal axis \(x\):[\s\S]*Vertical axis \(y\):/i)
  await say(page, 'read the next point', /Point 2 of \d+/i)
  await say(page, 'what is the slope here', /slope/i)
  await say(page, 'go to the previous point', /Point 1 of \d+/i)
  await say(page, 'repeat', /Point 1 of \d+/i)
  await say(page, 'find the maximum', /global maximum/i)
  await say(page, 'explain it more simply', /In simple words:/i)
  await say(page, 'go back to the starting point', /Point 1 of \d+/i)

  // Verify accessible Web Audio sonification controls on the approved lesson graph
  const sonifyRegion = page.getByRole('region', { name: /Audio sonification for/i }).first()
  await expect(sonifyRegion).toBeVisible()
  await sonifyRegion.getByLabel(/Sonification playback speed/i).selectOption('0.5')
  await sonifyRegion.getByRole('button', { name: /Play sound graph|Replay sound graph/i }).click()
  await expect(sonifyRegion.locator('p[role="status"]').first()).toContainText(/Point \d+ of \d+:.*Hz/i)
  const pauseBtn = sonifyRegion.getByRole('button', { name: /Pause sound/i })
  if (await pauseBtn.isVisible()) {
    await pauseBtn.click()
    await sonifyRegion.getByRole('button', { name: /Resume sound/i }).click()
  }
  const stopBtn1 = sonifyRegion.getByRole('button', { name: /Stop sound/i })
  if (await stopBtn1.isVisible()) await stopBtn1.click()

  // Phase 2: Point navigation & deterministic interval secant slope calculation
  await sonifyRegion.getByLabel(/Select graph point/i).selectOption('0')
  await expect(sonifyRegion.locator('p[role="status"]').first()).toContainText(/Point 1 of \d+/i)
  await sonifyRegion.getByRole('button', { name: /Next point/i }).click()
  await expect(sonifyRegion.locator('p[role="status"]').first()).toContainText(/Point 2 of \d+/i)
  await sonifyRegion.getByRole('button', { name: /Previous point/i }).click()
  await expect(sonifyRegion.locator('p[role="status"]').first()).toContainText(/Point 1 of \d+/i)
  await sonifyRegion.getByRole('button', { name: /Calculate interval slope/i }).click()
  await expect(sonifyRegion).toContainText(/average \(secant\) slope/i)
  await sonifyRegion.getByRole('button', { name: /Play selected interval/i }).click()
  await expect(sonifyRegion.locator('p[role="status"]').first()).toContainText(/Point \d+ of \d+:.*Hz/i)
  const stopBtn2 = sonifyRegion.getByRole('button', { name: /Stop sound/i })
  if (await stopBtn2.isVisible()) await stopBtn2.click()
})
