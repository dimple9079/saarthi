import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Snap-to-STEM accessible flow: upload, verification badge, audio graph, diagram keys, Braille, zero axe violations', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  const page = await context.newPage()
  try {
    const email = `e2e.snap.${Date.now()}@example.com`
    const reg = await page.request.post('/api/auth/register', {
      headers: HDR,
      data: { email, password: 'e2e-password-1', display_name: 'Snap Student', class_level: 11 },
    })
    expect(reg.status()).toBe(201)

    let brailleRequested = false
    await page.route('**/api/snap-to-stem/analyze', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Velocity Time Graph Scan',
          subject: 'physics',
          language: 'en',
          reading_level: 'standard',
          plain_summary: 'Constant acceleration motion from 0 to 4 seconds.',
          spoken_equations: [{ raw: 'a = (v - u) / t', spoken_text: 'a equals v minus u divided by t' }],
          graph_data: {
            title: 'Velocity vs Time',
            x_label: 'Time',
            x_unit: 's',
            y_label: 'Velocity',
            y_unit: 'm/s',
            points: [{ x: 0, y: 0 }, { x: 2, y: 10 }, { x: 4, y: 20 }],
            trend_summary: 'Straight upward slope.',
          },
          diagram_nodes: [
            { id: 'd1', label: 'Start Point', spatial_position: 'bottom left', role: 'zero velocity', connections: ['End Point'] },
            { id: 'd2', label: 'End Point', spatial_position: 'top right', role: '20 m/s velocity', connections: ['Start Point'] },
          ],
          practice_question: {
            prompt: 'What physical quantity equals the slope of a velocity-time graph?',
            options: ['Acceleration', 'Distance'],
            answer: 'Acceleration',
            explanation: 'Change in velocity divided by time equals acceleration.',
            socratic_hint: 'Check what quantity measures how quickly velocity changes with time.',
          },
          verification_status: 'solver_verified',
          verification_note: 'Verified by SAARTHI deterministic solver (physics_kinematics).',
          verified_solution: {
            problem_type: 'physics_kinematics',
            answer: '5 m/s²',
            summary: 'Acceleration is constant at 5 m/s².',
            units: 'm/s²',
            steps: [{ step: 1, title: 'Slope', detail: '(20 - 0) / 4 = 5 m/s².' }],
            verified: true,
          },
          quality_warning: null,
          image_info: { mime_type: 'image/png', size_bytes: 1024, width: 640, height: 480 },
          provider: 'mock:e2e',
        }),
      })
    })
    await page.route('**/api/snap-to-stem/braille', async (route) => {
      brailleRequested = true
      await route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        headers: { 'Content-Disposition': 'attachment; filename="saarthi-snap-stem.brf"' },
        body: ' ,SAARTHI ,SNAP\n',
      })
    })

    await page.goto('/snap-to-stem')
    await expect(page.getByRole('heading', { level: 1, name: 'Snap-to-STEM' })).toBeVisible()

    // Axe check before upload
    const axeBefore = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
    expect(axeBefore.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])

    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])
    await page.getByLabel(/STEM image file/i).setInputFiles({ name: 'graph.png', mimeType: 'image/png', buffer: pngHeader })
    await page.getByRole('button', { name: /Analyze image/i }).click()

    await expect(page.getByText(/Verified by Deterministic STEM Solver/i)).toBeVisible()
    await expect(page.getByText(/a equals v minus u divided by t/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /Play audio graph/i }).or(page.getByRole('button', { name: /Play graph/i })).or(page.getByText(/Audio graph exploration/i)).first()).toBeVisible()

    // Axe check with full multi-sensory result rendered (settled state, before click/hover transition)
    const axeAfter = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
    expect(axeAfter.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])

    // Keyboard spatial diagram explorer
    await expect(page.getByText(/Part 1 of 2: Start Point/i)).toBeVisible()
    await page.getByRole('button', { name: /Next part/i }).click()
    await expect(page.getByText(/Part 2 of 2: End Point/i)).toBeVisible()

    // Braille export
    await page.getByRole('button', { name: /Download Braille/i }).click()
    await expect.poll(() => brailleRequested).toBe(true)
    await expect(page.getByRole('button', { name: /Download Braille/i })).toBeEnabled()
  } finally {
    await context.close()
  }
})
