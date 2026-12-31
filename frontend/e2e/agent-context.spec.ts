import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('persistent agent context auto-restores after reload without auto-executing, answers what-were-we-doing, resumes, and cancels', async ({ page, request }) => {
  const email = `agentctx.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Agent Context E2E', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Persist a genuine multi-step learning plan in PostgreSQL via PUT /api/agent/context
  const putRes = await page.request.put('/api/agent/context', {
    headers: HDR,
    data: {
      subject: 'physics',
      topic_id: 1,
      activity: 'lesson',
      last_action: 'open_topic',
      last_result_summary: 'Position and displacement revision plan',
      pending_plan: ['open_topic', 'open_practice', 'open_assessment'],
      plan_index: 0,
    },
  })
  expect(putRes.status()).toBe(200)

  // Reload the entire app — context MUST auto-restore WITHOUT auto-navigating!
  await page.reload()
  await expect(page).toHaveURL('/')
  await expect(
    page.locator('[role="status"]').filter({ hasText: /Restored your previous learning plan \(3 steps\)/i }).first(),
  ).toBeAttached({ timeout: 10_000 })

  const cmdInput = page.getByRole('textbox', { name: /command|type a command/i }).first()
  const runBtn = page.getByRole('button', { name: /^Run$|^Send$/i }).first()

  // 1) Ask "What were we doing?"
  await cmdInput.fill('What were we doing?')
  await runBtn.click()
  await expect(page.locator('[role="status"], [aria-live="polite"]').filter({ hasText: /Step 1 of 3/i }).first()).toBeAttached({ timeout: 10_000 })
  await expect(page).toHaveURL('/')

  // 2) Explicitly continue previous task -> navigates to /topics/1
  await cmdInput.fill('Continue my previous task')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1', { timeout: 10_000 })

  // 3) Explicitly cancel task -> clears persisted backend context in PostgreSQL
  await cmdInput.fill('Cancel that task')
  await runBtn.click()
  await expect(page.locator('[role="status"], [aria-live="polite"]').filter({ hasText: /Stopped the plan/i }).first()).toBeAttached({ timeout: 10_000 })

  const cleared = await (await page.request.get('/api/agent/context')).json()
  expect(cleared.topic_id).toBeNull()
  expect(cleared.pending_plan).toEqual([])
})
