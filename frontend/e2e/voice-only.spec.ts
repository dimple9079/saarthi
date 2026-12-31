import { test, expect, type Page } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

/**
 * A student who cannot see the screen completes lesson → practice → assessment → progress using only the
 * keyboard shortcut to start listening and spoken commands. No clicks, no typing into the page.
 *
 * Headless Chromium has no microphone or speech engine, so both are simulated: the fake recogniser behaves
 * like Chrome's continuous recognition (it is aborted while SAARTHI speaks and restarted afterwards), and the
 * fake synthesiser plays utterances one at a time with async start/end events. This proves the voice wiring
 * and flow, not recognition accuracy or audio quality.
 */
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
    // Deliver a final transcript only when the microphone is actually open (not held while SAARTHI speaks).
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
        timer = window.setTimeout(() => { if (current !== u) return; current = null; u.onend?.(); next() }, Number(w.__ttsMs ?? 60))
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

const allSpoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.join(' \n'))

/** Say a command once the microphone is open, then wait for SAARTHI's spoken reply to contain `expected`. */
async function say(page: Page, text: string, expected?: RegExp) {
  const before = (await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.length))
  await expect.poll(() => page.evaluate((t) => (window as unknown as { __hear: (t: string) => boolean }).__hear(t), text), { message: `microphone open for "${text}"`, timeout: 15_000 }).toBe(true)
  if (expected) {
    try {
      await expect.poll(async () => (await page.evaluate((b) => (window as unknown as { __spoken: string[] }).__spoken.slice(b).join(' \n'), before)), { message: `spoken reply to "${text}"`, timeout: 15_000 }).toMatch(expected)
    } catch (e) {
      console.log('FULL TRANSCRIPT:\n' + (await allSpoken(page)).slice(-3000))
      throw e
    }
  }
}

test('voice only: lesson, practice, assessment and progress without touching the screen', async ({ page }) => {
  test.setTimeout(180_000)
  await fakeVoice(page)
  const email = `e2e.voiceonly.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Voice Only', class_level: 11 }, headers: HDR })).status()).toBe(201)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()

  // Start the hands-free session with the keyboard shortcut only.
  await page.keyboard.press('Alt+Shift+V')
  await say(page, 'help', /.+/i)

  await say(page, 'physics kholo', /Physics/i)
  await expect(page.getByRole('heading', { level: 1, name: 'Class XI Physics' })).toBeVisible()
  // Chapter navigation uses syllabus numbers and must not open unapproved chapters.
  await say(page, 'list chapters', /Chapter 2: Motion in a Straight Line/i)
  await say(page, 'open chapter 2', /Opening chapter 2: Motion in a Straight Line/i)
  await expect(page.getByRole('heading', { level: 1, name: /Motion in a Straight Line/ })).toBeVisible()
  await say(page, 'open chapter 1', /Chapter 1 is not available/i)
  await expect(page.getByRole('heading', { level: 1, name: /Motion in a Straight Line/ })).toBeVisible()
  await say(page, 'topics', /5 topics[\s\S]*1\. Position and displacement/i)
  await say(page, 'open topic 1', /Opening Position and displacement/i)
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  // Chapter navigation must remain available from a topic route, not only the chapter page.
  await say(page, 'open chapter 2', /Opening chapter 2: Motion in a Straight Line/i)
  await expect(page.getByRole('heading', { level: 1, name: /Motion in a Straight Line/ })).toBeVisible()
  await say(page, 'open topic 1', /Opening Position and displacement/i)
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()

  // Lesson by voice: start, pause between sections, resume, stop.
  await say(page, 'start lesson', /Overview/i)
  await say(page, 'pause')
  await expect(page.locator('#listen-position')).toContainText(/Paused at|Saved position/)
  // Paused in the gap after the overview, so resuming moves on to section 1 instead of repeating the overview.
  await say(page, 'resume lesson', /^(?:(?!Overview)[\s\S])*Section 1 of \d+/i)
  await say(page, 'stop')
  await say(page, 'mark complete', /complete/i)

  // Practice by voice.
  await say(page, 'practice', /Practice/i)
  await expect(page.getByRole('heading', { level: 1, name: /Practice: Position and displacement/ })).toBeVisible()
  await say(page, 'repeat', /Question 1/i)
  const practiceCount = await page.getByRole('form', { name: /^Practice question \d+$/ }).count()
  for (let i = 1; i <= practiceCount; i++) {
    const form = page.getByRole('form', { name: `Practice question ${i}` })
    // The test looks at the page only to pick a valid spoken answer form (option or number).
    const mcq = (await form.getByRole('radio').count()) > 0
    await say(page, mcq ? 'option A' : 'my answer is 20', /I heard/i)
    await say(page, i === 1 ? 'haan' : 'yes', /Entered/i)
    if (mcq) await expect(form.getByRole('radio').first()).toBeChecked()
    else await expect(form.getByRole('textbox')).toHaveValue('20')
    if (i < practiceCount) {
      await say(page, 'check answer', new RegExp(`Question ${i}: (Correct|Not correct)[\\s\\S]*Say next question to continue`, 'i'))
      await say(page, 'next question', new RegExp(`Question ${i + 1}`, 'i'))
    } else {
      // Journey C completion: the last check ends with a spoken summary and what to do next.
      await say(page, 'check answer', /Practice complete\.\s+You\s+got\s+\d\s+of\s+\d+\s+correct\.\s+Say\s+take\s+the\s+assessment/i)
      await say(page, 'next question', /Practice complete/i)
    }
  }

  // Assessment by voice: answer, change, review, confirm submission, hear the result.
  await say(page, 'assessment', /Assessment/i)
  await expect(page.getByRole('heading', { level: 1, name: /Assessment: Position and displacement/ })).toBeVisible()
  await say(page, 'repeat', /Question 1/i)
  await say(page, 'option A', /I heard option a/i)
  await say(page, 'yes', /Entered/i)
  // Change the answer by voice, then decline a mistaken dictation with "no".
  await say(page, 'change answer', /.+/)
  await say(page, 'option B', /I heard option b/i)
  await say(page, 'confirm answer', /Entered/i)
  await say(page, 'option C', /I heard option c/i)
  await say(page, 'nahi', /Discarded/i)
  const q1 = page.getByRole('form', { name: /Assessment for/ }).getByRole('listitem').filter({ hasText: /^Question 1/ })
  await expect(q1.getByRole('radio').nth(1)).toBeChecked()
  // One spoken confirmation names the unanswered questions; "no" cancels, "yes" submits.
  await say(page, 'submit', /Questions 2, 3, 4, 5 are unanswered\. Say yes to submit anyway/i)
  await say(page, 'no', /cancel/i)
  await expect(page.getByRole('heading', { level: 2, name: /Your result/ })).toHaveCount(0)
  await say(page, 'submit', /unanswered/i)
  await say(page, 'yes', /result|out of 5/i)
  await expect(page.getByRole('heading', { level: 2, name: /Your result: \d out of 5/ })).toBeVisible()
  // The result review remains navigable without sight: each voice command reads and focuses one entry.
  await say(page, 'next question', /Question 1 of 5\./i)
  await expect(page.getByRole('listitem', { name: 'Question 1 result' })).toBeFocused()
  await say(page, 'repeat', /Question 1 of 5\./i)
  await say(page, 'next question', /Question 2 of 5\./i)
  await expect(page.getByRole('listitem', { name: 'Question 2 result' })).toBeFocused()
  await say(page, 'previous question', /Question 1 of 5\./i)
  await expect(page.getByRole('listitem', { name: 'Question 1 result' })).toBeFocused()

  await say(page, 'meri progress batao', /topic|complete|progress/i)

  // Journey B by voice: back to the lesson from the dashboard, ask the AI Teacher, hear the grounded answer.
  await say(page, 'dashboard', /dashboard/i)
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Continue learning/ })).toBeVisible()
  await say(page, 'continue lesson', /Opening Position and displacement/i)
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  await say(page, 'ask the teacher', /teacher/i)
  await say(page, 'my question is what is displacement', /.+/)
  await expect(page.getByLabel(/question/i).first()).toHaveValue(/what is displacement/i)
  await say(page, 'send question', /source|lesson|not verified|AI/i)

  // Signing out is confirmed by voice too.
  await say(page, 'sign out', /sign out|log out/i)
  await say(page, 'yes', /signed out|logged out/i)
  await expect(page.getByRole('heading', { level: 1, name: /Sign in/i })).toBeVisible()

  // Nothing was clicked: the journey above ran on voice alone. Keep the transcript for diagnosis.
  test.info().annotations.push({ type: 'spoken', description: (await allSpoken(page)).slice(0, 4000) })
})

test('headphone mode: "ruko" interrupts SAARTHI while it is speaking, and is off by default', async ({ page }) => {
  test.setTimeout(120_000)
  await fakeVoice(page)
  const email = `e2e.bargein.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Barge In', class_level: 11 }, headers: HDR })).status()).toBe(201)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
  await page.keyboard.press('Alt+Shift+V')
  await say(page, 'open position and displacement', /Opening Position and displacement/i)
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  const hear = (t: string) => page.evaluate((x) => (window as unknown as { __hear: (t: string) => boolean }).__hear(x), t)
  const position = page.locator('#listen-position')

  // Off by default: while a long section is being spoken the microphone is closed, so "ruko" is not heard.
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 4000 })
  await say(page, 'start lesson', /Overview/i)
  await expect(position).toContainText('Playing')
  await page.waitForTimeout(400)
  expect(await hear('ruko')).toBe(false)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('group', { name: 'Lesson narration controls' }).getByRole('button', { name: 'Play from the start' })).toBeVisible()

  // Turn it on by voice; the reply warns that headphones are needed.
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 60 })
  await say(page, 'headphone mode on', /Headphone mode is on.*headphones/i)
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 4000 })
  await say(page, 'start lesson', /Overview/i)
  await expect(position).toContainText('Playing')
  // Narration that the microphone picks up is ignored; only a short interrupt command acts.
  await expect.poll(() => hear('to describe motion along a straight line we choose an origin')).toBe(true)
  await expect(position).toContainText('Playing')
  await expect.poll(() => hear('ruko')).toBe(true)
  await expect(position).toContainText('Paused at')
  await expect(page.getByRole('group', { name: 'Lesson narration controls' }).getByRole('button', { name: 'Continue' })).toBeVisible()

  // The setting is visible and operable on the Settings page too.
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).__ttsMs = 60 })
  await page.keyboard.press('Escape')
  await say(page, 'settings', /settings/i)
  const box = page.getByRole('checkbox', { name: /Headphone mode/ })
  await expect(box).toBeChecked()
  await say(page, 'headphone mode band karo', /Headphone mode is off/i)
  await expect(box).not.toBeChecked()
})

test('Hindi voice replies: lesson, practice and submit prompts are spoken in Hindi, and "second option" selects B', async ({ page }) => {
  test.setTimeout(120_000)
  await fakeVoice(page)
  const email = `e2e.hindivoice.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Hindi Voice', class_level: 11 }, headers: HDR })).status()).toBe(201)
  expect((await page.request.patch('/api/auth/me', { data: { voice_response_language: 'hi', voice_command_language: 'hinglish' }, headers: HDR })).status()).toBe(200)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
  await page.keyboard.press('Alt+Shift+V')

  await say(page, 'open position and displacement', /खोल रहे हैं/)
  await expect(page.getByRole('heading', { level: 1, name: /Position and displacement/ })).toBeVisible()
  // Regression: "lesson shuru karo" used to search for a topic called "shuru".
  await say(page, 'lesson shuru karo', /सारांश/)
  await say(page, 'stop')

  await say(page, 'abhyas shuru karo', /खोल रहे हैं/)
  await expect(page.getByRole('heading', { level: 1, name: /Practice: Position and displacement/ })).toBeVisible()
  await say(page, 'pichla sawal', /यह पहला प्रश्न है/)
  const first = page.getByRole('form', { name: 'Practice question 1' })
  if ((await first.getByRole('radio').count()) > 1) {
    // Regression: "second option" selected D (the "d" at the end of "second").
    await say(page, 'second option', /विकल्प B/)
    await say(page, 'haan', /.+/)
    await expect(first.getByRole('radio').nth(1)).toBeChecked()
  } else {
    await say(page, 'my answer is 20', /सुना|ऐकले|heard/i)
    await say(page, 'haan', /.+/)
  }
  await say(page, 'answer check karo', /प्रश्न 1: (सही नहीं|सही)[\s\S]*अगला प्रश्न बोलिए/)

  await say(page, 'test shuru karo', /खोल रहे हैं/)
  await expect(page.getByRole('heading', { level: 1, name: /Assessment: Position and displacement/ })).toBeVisible()
  await say(page, 'jama karo', /का उत्तर नहीं दिया गया है[\s\S]*हाँ/)
  await say(page, 'nahi', /रद्द/)
  await expect(page.getByRole('heading', { name: /Your result/ })).toHaveCount(0)
})
