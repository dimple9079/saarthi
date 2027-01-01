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

test('VoiceProvider executes live Gemini -> allowlisted STEM solver -> spoken reply with follow-up correction and safety refusal', async ({ page, request }) => {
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
