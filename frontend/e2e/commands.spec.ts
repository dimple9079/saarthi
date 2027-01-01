import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

async function newStudent(page: Page) {
  const email = `e2e.cmd.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`
  const password = 'e2e-password-1'
  expect((await page.request.post('/api/auth/register', { data: { email, password, display_name: 'Cmd Student', class_level: 12 }, headers: HDR })).status()).toBe(201)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
  return { email, password }
}

async function command(page: Page, text: string) {
  const box = page.getByRole('search', { name: 'Commands' }).getByLabel('Command')
  await box.fill(text)
  await box.press('Enter')
}

test('settings: four language settings are independent and persist', async ({ page }) => {
  await newStudent(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused()
  await expect(page.getByLabel('Lesson language').locator('option')).toHaveText(['English', 'Hindi'])
  await page.getByLabel('AI Teacher explanation language').selectOption('hinglish')
  await expect(page.getByTestId('announcer')).toContainText('AI Teacher explanation language set to Hinglish')
  await page.getByLabel('Voice command language').selectOption('hi')
  await expect(page.getByTestId('announcer')).toContainText('Voice command language set to Hindi')
  await page.getByLabel('Voice response language').selectOption('hinglish')
  await expect(page.getByTestId('announcer')).toContainText('Voice response language set to Hinglish')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.failureSummary).join(' | ')}`)).toEqual([])
  await page.reload()
  await expect(page.getByLabel('Lesson language')).toHaveValue('en')
  await expect(page.getByLabel('AI Teacher explanation language')).toHaveValue('hinglish')
  await expect(page.getByLabel('Voice command language')).toHaveValue('hi')
  await expect(page.getByLabel('Voice response language')).toHaveValue('hinglish')
  // Replies follow the voice response language (Hinglish), not the lesson language.
  await command(page, 'physics kholo')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XI Physics' })).toBeVisible()
  await expect(page.getByTestId('announcer')).toContainText('khol rahe hain')
})

test('typed commands drive the full journey in English, Hinglish and Hindi', async ({ page }) => {
  await newStudent(page)
  await command(page, 'open physics')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XI Physics' })).toBeVisible()
  await command(page, 'open acceleration')
  await expect(page.getByRole('heading', { level: 1, name: 'Topic 3: Acceleration' })).toBeVisible()
  await command(page, 'repeat')
  await expect(page.getByTestId('announcer')).toContainText('Acceleration.')
  await command(page, 'agla topic')
  await expect(page.getByRole('heading', { level: 1, name: 'Topic 4: Equations of motion' })).toBeVisible()
  await command(page, 'practice shuru karo')
  await expect(page.getByRole('heading', { level: 1, name: 'Practice: Equations of motion' })).toBeVisible()

  // The first "next question" on a fresh page reads question 1; the next one moves to question 2.
  await command(page, 'agla sawal')
  await expect(page.locator('#practice-item-0')).toBeFocused()
  await command(page, 'agla sawal')
  await expect(page.locator('#practice-item-1')).toBeFocused()
  await command(page, 'पिछला प्रश्न')
  await expect(page.locator('#practice-item-0')).toBeFocused()
  await command(page, 'repeat the question')
  await expect(page.getByTestId('announcer')).toContainText('Question 1:')
  const firstPractice = page.locator('#practice-item-0')
  if ((await firstPractice.getByRole('radio').count()) > 0) {
    await firstPractice.getByRole('radio').first().check()
    await command(page, 'check answer')
    await expect(firstPractice).toContainText('Explanation:')
  } else {
    await firstPractice.getByRole('textbox').fill('15')
    await command(page, 'check answer')
    await expect(firstPractice).toContainText('Correct.')
  }

  await command(page, 'test shuru karo')
  await expect(page.getByRole('heading', { level: 1, name: 'Assessment: Equations of motion' })).toBeVisible()
  await expect(page.locator('#assess-item-0')).toBeVisible()
  await command(page, 'next question')
  await expect(page.locator('#assess-item-0')).toBeFocused()
  await command(page, 'next question')
  await expect(page.locator('#assess-item-1')).toBeFocused()
  // Submission is consequential: a command asks for confirmation; "nahi" cancels, "haan" confirms.
  await command(page, 'submit kar do')
  await expect(page.getByTestId('announcer')).toContainText('Questions 1, 2, 3, 4, 5 are unanswered. Say yes to submit anyway')
  await command(page, 'nahi')
  await expect(page.getByTestId('announcer')).toContainText('Cancelled. Nothing was submitted.')
  await expect(page.getByRole('heading', { level: 2, name: /Your result/ })).toHaveCount(0)
  await command(page, 'haan')
  await expect(page.getByTestId('announcer')).toContainText('There is nothing waiting for confirmation.')
  // One spoken confirmation (which already named the unanswered questions) is enough to submit.
  await command(page, 'जमा करो')
  await command(page, 'हाँ')
  await expect(page.getByRole('heading', { level: 2, name: /Your result: 0 out of 5/ })).toBeVisible()
  await command(page, 'dobara bolo')
  await expect(page.getByTestId('announcer')).toContainText('Your result: 0 out of 5')

  await command(page, 'गणित खोलो')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XII Mathematics' })).toBeVisible()
  await command(page, 'topics batao')
  await expect(page.getByTestId('announcer')).toContainText('Rates of change and tangent slope')
  await expect(page.getByTestId('announcer')).toContainText('Increasing, decreasing and extrema')
  await command(page, 'open topic number two')
  await expect(page.getByRole('heading', { level: 1, name: /Increasing, decreasing and extrema/ })).toBeVisible()
  await command(page, 'dashboard')
  await command(page, 'गणित खोलो')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XII Mathematics' })).toBeVisible()
  await command(page, 'rate kholo')
  await expect(page.getByTestId('announcer')).toContainText('More than one topic matches')
  await expect(page.getByTestId('announcer')).toContainText('Rate laws, integrated equations and graphs')
  await command(page, 'rate laws kholo')
  await expect(page.getByRole('heading', { level: 1, name: /Rate laws, integrated equations and graphs/ })).toBeVisible()
  await command(page, 'next question')
  await expect(page.getByTestId('announcer')).toContainText('Next question is not available on this page')
  await command(page, 'what is the weather')
  await expect(page.getByTestId('announcer')).toContainText(/did not understand|only help with|not sure what you meant/i)
  await command(page, 'dashboard')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
})

test('spoken command path with a simulated recogniser: transcript is executed and the reply is spoken', async ({ page }) => {
  // Headless Chromium has no microphone or speech service, so the recogniser is simulated.
  // This verifies the wiring (language passed, transcript executed, reply spoken), not recognition accuracy.
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.__spoken = [] as { text: string; lang: string }[]
    w.__recLang = ''
    class FakeRec {
      lang = ''; interimResults = false; maxAlternatives = 1
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {
        w.__recLang = this.lang
        setTimeout(() => { this.onresult?.({ results: [[{ transcript: String(w.__nextTranscript ?? '') }]] }); this.onend?.() }, 50)
      }
      stop() { this.onend?.() }
    }
    w.webkitSpeechRecognition = FakeRec
    w.SpeechRecognition = FakeRec
    Object.defineProperty(window, 'speechSynthesis', {
      value: { cancel() {}, speak(u: { text: string; lang: string }) { (w.__spoken as unknown[]).push({ text: u.text, lang: u.lang }) } },
    })
  })
  await newStudent(page)
  await page.request.patch('/api/auth/me', { data: { voice_command_language: 'hi', voice_response_language: 'hi' }, headers: HDR })
  await page.reload()
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__nextTranscript = 'रसायन खोलो' })
  await page.getByRole('button', { name: 'Speak a command' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Class XII Chemistry' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__recLang)).toBe('hi-IN')
  const spoken = await page.evaluate(() => (window as unknown as Record<string, unknown>).__spoken as { text: string; lang: string }[])
  expect(spoken.at(-1)).toEqual({ text: expect.stringContaining('खोल रहे हैं'), lang: 'hi-IN' })
})

test('microphone permission denied and no-speech errors give clear spoken-language messages', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    class FakeRec {
      lang = ''; interimResults = false; maxAlternatives = 1
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() { setTimeout(() => { this.onerror?.({ error: String(w.__nextError) }); this.onend?.() }, 30) }
      stop() { this.onend?.() }
    }
    w.webkitSpeechRecognition = FakeRec
    w.SpeechRecognition = FakeRec
  })
  await newStudent(page)
  // The same toggle button is named "Speak a command" or "Stop listening" depending on state.
  const speak = page.getByRole('search', { name: 'Commands' }).locator('button[aria-keyshortcuts="Alt+Shift+V"]')
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__nextError = 'not-allowed' })
  await speak.click()
  // The message is visible text (not only speech) and focus moves to the typed command box fallback.
  await expect(page.getByRole('alert').filter({ hasText: 'Microphone permission is blocked' })).toBeVisible()
  await expect(speak).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('search', { name: 'Commands' }).getByLabel('Command')).toBeFocused()
  // The typed fallback keeps working after a denied microphone.
  await page.getByRole('search', { name: 'Commands' }).getByLabel('Command').fill('open biology')
  await page.getByRole('search', { name: 'Commands' }).getByLabel('Command').press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XII Biology' })).toBeVisible()
  // "no-speech" is ordinary silence: the session keeps listening instead of failing.
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__nextError = 'no-speech' })
  await speak.click()
  await expect(speak).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(1500)
  await expect(speak).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('alert').filter({ hasText: 'Microphone permission is blocked' })).toHaveCount(0)
  await speak.click()
  await expect(speak).toHaveAttribute('aria-pressed', 'false')
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__nextError = 'audio-capture' })
  await speak.click()
  await expect(page.getByRole('alert').filter({ hasText: 'No microphone was found' })).toBeVisible()
})
