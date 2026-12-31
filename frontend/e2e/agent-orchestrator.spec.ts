import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('chromium multi-turn orchestrator E2E: sequential execution, reload without auto-run, status check, completion', async ({ page, request }) => {
  const email = `m731.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'M731 E2E', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Persist a 4-step plan in PostgreSQL
  const createRes = await page.request.post('/api/agent/executions', {
    headers: HDR,
    data: {
      request_key: `e2e-orch-${Date.now()}`,
      original_request: 'Physics ka Motion lesson kholo, explain karo, practice karao aur mock exams kholo',
      steps: [
        { tool: 'open_topic', args: { topic_id: 1 } },
        { tool: 'ask_teacher', args: { topic_id: 1, question: 'Explain simply.' } },
        { tool: 'open_practice', args: { topic_id: 1 } },
        { tool: 'open_exams', args: {} },
      ],
    },
  })
  expect(createRes.status()).toBe(201)
  const exId = (await createRes.json()).id as number

  const cmdInput = page.getByRole('textbox', { name: /command|type a command/i }).first()
  const runBtn = page.getByRole('button', { name: /^Run$|^Send$/i }).first()

  // Step 1: open_topic -> /topics/1
  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1', { timeout: 10_000 })

  // Step 2: ask_teacher -> /topics/1/ask
  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1/ask', { timeout: 10_000 })

  // Reload the real browser — MUST NOT auto-execute Steps 3 or 4!
  await page.reload()
  await expect(page).toHaveURL('/topics/1/ask')

  const midState = await (await page.request.get(`/api/agent/executions/${exId}`)).json()
  expect(midState.completed_count).toBe(2)
  expect(midState.remaining_count).toBe(2)
  expect(midState.status).toBe('partial')

  // Inspect completed & remaining via natural command
  await cmdInput.fill('What has been completed')
  await runBtn.click()
  await expect(
    page.locator('[role="status"], [aria-live="polite"]').filter({ hasText: /Completed \(2\).*Remaining \(2\)/i }).first(),
  ).toBeAttached({ timeout: 10_000 })

  // Explicitly run remaining steps 3 & 4
  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1/practice', { timeout: 10_000 })

  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/exams', { timeout: 10_000 })

  const finalState = await (await page.request.get(`/api/agent/executions/${exId}`)).json()
  expect(finalState.status).toBe('completed')
  expect(finalState.completed_count).toBe(4)
  expect(finalState.remaining_count).toBe(0)
  expect(finalState.steps.every((s: { attempts: number }) => s.attempts === 1)).toBe(true)
})
