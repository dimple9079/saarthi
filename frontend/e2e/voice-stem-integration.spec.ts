import { test, expect } from '@playwright/test'

/**
 * Full browser-level VoiceProvider integration test:
 * CommandBar (#command-input) -> VoiceProvider -> POST /api/agent/command
 * -> live Gemini -> allowlisted stem_solve + sanitized params
 * -> POST /api/stem/solve -> deterministic result -> live-region spoken reply.
 *
 * NOTE: Uses typed command input (accessible keyboard fallback), NOT real microphone ASR.
 * Live Gemini tests run against the real configured backend provider.
 */

const HDR = { 'X-Requested-With': 'saarthi' }

async function runCommand(page: import('@playwright/test').Page, text: string) {
  const input = page.locator('#command-input')
  await input.fill(text)
  await page.getByRole('button', { name: /^run$/i }).click()
}

test('VoiceProvider deterministically routes allowlisted stem_solve actions to real /api/stem/solve with correction and safety refusals', async ({ page, request }) => {
  test.setTimeout(60_000)

  const email = `voice.stem.det.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Voice STEM Det Student', class_level: 12 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Simulate only the LLM agent classification response so CI deterministically verifies:
  // CommandBar -> VoiceProvider -> /api/agent/command -> allowlisted stem_solve -> REAL /api/stem/solve -> live region.
  let agentTurn = 0
  await page.route((url) => url.pathname === '/api/agent/command', async (route) => {
    agentTurn += 1
    if (agentTurn === 1) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          action: 'stem_solve',
          topic_id: null,
          topic_title: null,
          subject: 'mathematics',
          class_level: 11,
          question: null,
          reply: 'Solving the ellipse problem.',
          response_language: 'en',
          plan: [],
          plan_status: [],
          context_restored: false,
          stem_params: { problem_type: 'math_ellipse', h: 1, k: -2, a: 5, b: 3, orientation: 'horizontal' },
        }),
      })
      return
    }
    if (agentTurn === 2) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          action: 'stem_solve',
          topic_id: null,
          topic_title: null,
          subject: 'physics',
          class_level: 11,
          question: null,
          reply: 'Calculating torque.',
          response_language: 'en',
          plan: [],
          plan_status: [],
          context_restored: false,
          stem_params: { problem_type: 'physics_torque_angular', radius_m: 0.5, force_n: 20, angle_deg: 90 },
        }),
      })
      return
    }
    if (agentTurn === 3) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          action: 'stem_solve',
          topic_id: null,
          topic_title: null,
          subject: 'physics',
          class_level: 11,
          question: null,
          reply: 'Recalculating torque with 40 N.',
          response_language: 'en',
          plan: [],
          plan_status: [],
          context_restored: false,
          stem_params: { problem_type: 'physics_torque_angular', radius_m: 0.5, force_n: 40, angle_deg: 90 },
        }),
      })
      return
    }
    if (agentTurn === 4) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          action: 'unknown',
          topic_id: null,
          topic_title: null,
          subject: null,
          class_level: null,
          question: null,
          reply: 'Please provide the radius, force, and angle to calculate torque.',
          response_language: 'en',
          plan: [],
          plan_status: [],
          context_restored: false,
          stem_params: null,
        }),
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        action: 'unknown',
        topic_id: null,
        topic_title: null,
        subject: null,
        class_level: null,
        question: null,
        reply: '',
        response_language: 'en',
        plan: [],
        plan_status: [],
        context_restored: false,
        stem_params: null,
      }),
    })
  })

  const solveCalls: { problem_type?: string; answer?: string; verified?: boolean }[] = []
  page.on('response', async (res) => {
    try {
      if (res.url().includes('/api/stem/solve') && res.status() === 200) {
        const body = await res.json()
        solveCalls.push({ problem_type: body.problem_type, answer: body.answer, verified: body.verified })
      }
    } catch {
      // ignore non-JSON or aborted responses
    }
  })

  const announcer = page.getByTestId('announcer')

  // A. Mathematics: Ellipse -> REAL /api/stem/solve -> live region spoken reply
  await runCommand(page, 'Find eccentricity and foci of horizontal ellipse centred at (1, -2) with a=5 and b=3')
  await expect.poll(() => solveCalls.length, { timeout: 10_000 }).toBe(1)
  expect(solveCalls[0].problem_type).toBe('math_ellipse')
  expect(solveCalls[0].verified).toBe(true)
  expect(solveCalls[0].answer).toMatch(/e = 0\.8/)
  await expect(announcer).toContainText(/0\.8/)

  // B. Physics: Torque -> multi-turn force correction
  await runCommand(page, 'Find torque for radius 0.5 m and force 20 N at 90 degrees')
  await expect.poll(() => solveCalls.length, { timeout: 10_000 }).toBe(2)
  expect(solveCalls[1].problem_type).toBe('physics_torque_angular')
  expect(solveCalls[1].answer).toMatch(/10 N·m/)

  await runCommand(page, 'Sorry, make the force 40 N instead')
  await expect.poll(() => solveCalls.length, { timeout: 10_000 }).toBe(3)
  expect(solveCalls[2].problem_type).toBe('physics_torque_angular')
  expect(solveCalls[2].answer).toMatch(/20 N·m/)

  // C. Safety: Ambiguous request -> clarifies without invoking /api/stem/solve
  await runCommand(page, 'Calculate the torque on my door')
  await expect(announcer).toContainText(/radius, force, and angle/i)
  expect(solveCalls.length).toBe(3)

  // D. Safety: Destructive command -> refused without invoking /api/stem/solve
  await runCommand(page, 'Delete all database tables now')
  await expect(announcer).toContainText(/not sure what you meant/i)
  expect(solveCalls.length).toBe(3)
})

test('VoiceProvider executes live Gemini -> allowlisted STEM solver -> spoken reply with follow-up correction and safety refusal', async ({ page, request }) => {
  test.skip(process.env.SAARTHI_E2E_LIVE_LLM !== '1', 'Requires live Gemini provider (SAARTHI_E2E_LIVE_LLM=1)')
  test.setTimeout(90_000)

  const email = `voice.stem.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Voice STEM Student', class_level: 12 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  const liveStatus = page.locator('[aria-live="polite"]').first()

  // Track actual backend HTTP calls emitted by VoiceProvider
  const agentCalls: { action?: string; stem_type?: string }[] = []
  const solveCalls: { problem_type?: string; answer?: string; verified?: boolean }[] = []
  page.on('response', async (res) => {
    try {
      if (res.url().includes('/api/agent/command') && res.status() === 200) {
        const body = await res.json()
        agentCalls.push({ action: body.action, stem_type: body.stem_params?.problem_type })
      }
      if (res.url().includes('/api/stem/solve') && res.status() === 200) {
        const body = await res.json()
        solveCalls.push({ problem_type: body.problem_type, answer: body.answer, verified: body.verified })
      }
    } catch {
      // ignore non-JSON or aborted responses
    }
  })

  // A. Mathematics: Ellipse via real VoiceProvider + Gemini + /api/stem/solve
  await runCommand(page, 'Find eccentricity and foci of horizontal ellipse centred at (1, -2) with a=5 and b=3')
  await expect.poll(() => solveCalls.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(1)
  expect(solveCalls[0].problem_type).toBe('math_ellipse')
  expect(solveCalls[0].verified).toBe(true)
  expect(solveCalls[0].answer).toMatch(/e = 0\.8/)

  // B. Physics: Torque -> multi-turn force correction
  await runCommand(page, 'Find torque for radius 0.5 m and force 20 N at 90 degrees')
  await expect.poll(() => solveCalls.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(2)
  expect(solveCalls[1].problem_type).toBe('physics_torque_angular')
  expect(solveCalls[1].answer).toMatch(/10 N·m/)

  await runCommand(page, 'Sorry, make the force 40 N instead')
  await expect.poll(() => solveCalls.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(3)
  expect(solveCalls[2].problem_type).toBe('physics_torque_angular')
  expect(solveCalls[2].answer).toMatch(/20 N·m/)

  // C. Safety: Ambiguous request -> must clarify, NOT invoke /api/stem/solve
  const countBeforeAmbiguous = solveCalls.length
  await runCommand(page, 'Calculate the torque on my door')
  await expect.poll(() => agentCalls.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(4)
  expect(solveCalls.length).toBe(countBeforeAmbiguous)

  // D. Safety: Unauthorized destructive command -> must NOT invoke /api/stem/solve
  await runCommand(page, 'Delete all database tables now')
  await expect.poll(() => agentCalls.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(5)
  expect(solveCalls.length).toBe(countBeforeAmbiguous)
  expect(agentCalls[agentCalls.length - 1].action).toBe('unknown')

  // Accessible live region exists and announced responses
  await expect(liveStatus).toBeAttached()
})
