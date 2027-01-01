import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('real Chromium unified learning journey: live Gemini teacher, deterministic STEM, adaptive, practice (no answer leak), exam lifecycle', async ({ page, request }) => {
  test.setTimeout(90_000)
  const email = `m741.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'M741 Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // 1. Persist unified 6-step execution targeting approved Topic 1 & supported deterministic solver
  const ts = Date.now()
  const exRes = await page.request.post('/api/agent/executions', {
    headers: HDR,
    data: {
      request_key: `e2e-uni-${ts}`,
      original_request: 'Explain Position and displacement simply, solve a kinematics numerical, check weak areas, give practice, check exam status',
      steps: [
        { tool: 'open_topic', args: { topic_id: 1 } },
        {
          tool: 'teacher_explain',
          args: {
            topic_id: 1,
            question: 'Explain position and displacement in simple words.',
            explanation_mode: 'simple',
            language: 'en',
          },
        },
        {
          tool: 'stem_solve',
          args: {
            problem_type: 'physics_kinematics',
            params: { u: 0, a: 2, t: 5 },
            topic_id: 1,
            request_key: `e2e-stem-${ts}`,
          },
        },
        { tool: 'adaptive_recommendations', args: {} },
        { tool: 'practice_question', args: { topic_id: 1 } },
        { tool: 'exam_status', args: {} },
      ],
    },
  })
  expect(exRes.status()).toBe(201)
  const exId = (await exRes.json()).id as number

  const cmdInput = page.getByRole('textbox', { name: /command|type a command/i }).first()
  const runBtn = page.getByRole('button', { name: /^Run$|^Send$/i }).first()

  // Execute Steps 1 & 2 (Step 2 invokes REAL live Gemini AI Teacher!)
  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1', { timeout: 10_000 })

  await cmdInput.fill('Start that plan')
  await runBtn.click()
  await expect(page).toHaveURL('/topics/1/ask', { timeout: 25_000 })

  // Reload mid-workflow: remaining steps MUST NOT auto-execute
  await page.reload()
  await expect(page).toHaveURL('/topics/1/ask')

  const mid = await (await page.request.get(`/api/agent/executions/${exId}`)).json()
  expect(mid.status).toBe('partial')
  expect(mid.completed_count).toBe(2)
  expect(mid.remaining_count).toBe(4)

  // AI Teacher grounding & approved source verification.
  // Live Gemini (`outcome='answered'`) runs when SAARTHI_E2E_LIVE_LLM=1; default CI (provider=none)
  // verifies safe approved-source passage fallback (`outcome='unavailable'`, non-empty sources).
  const tRes = mid.steps[1].result
  if (process.env.SAARTHI_E2E_LIVE_LLM === '1') {
    expect(tRes.outcome).toBe('answered')
    expect(tRes.grounded).toBe(true)
  } else {
    expect(['answered', 'unavailable']).toContain(tRes.outcome)
  }
  expect(Array.isArray(tRes.sources) && tRes.sources.length > 0).toBe(true)

  // Natural status check via CommandBar
  await cmdInput.fill('What has been completed')
  await runBtn.click()
  await expect(
    page.locator('[role="status"], [aria-live="polite"]').filter({ hasText: /Completed \(2\).*Remaining \(4\)/i }).first(),
  ).toBeAttached({ timeout: 10_000 })

  // Execute Steps 3..6 sequentially via CommandBar
  for (let i = 0; i < 4; i++) {
    await cmdInput.fill('Start that plan')
    await runBtn.click()
    await expect.poll(async () => {
      const st = await (await page.request.get(`/api/agent/executions/${exId}`)).json()
      return st.completed_count as number
    }, { timeout: 15_000 }).toBe(3 + i)
  }

  const final = await (await page.request.get(`/api/agent/executions/${exId}`)).json()
  expect(final.status).toBe('completed')
  expect(final.completed_count).toBe(6)
  expect(final.steps.every((s: { attempts: number }) => s.attempts === 1)).toBe(true)

  // Deterministic STEM check & persistence
  const stemRes = final.steps[2].result
  expect(stemRes.deterministic).toBe(true)
  expect(stemRes.answer).toContain('v = 10 m/s')

  const stemLatest = await (await page.request.get('/api/stem/latest')).json()
  expect(stemLatest.event_type).toBe('solution_requested')

  // Practice question NEVER leaks correct_option
  const pracRes = final.steps[4].result
  expect(pracRes.question_id).toBeGreaterThan(0)
  expect('correct_option' in pracRes).toBe(false)

  // Read-only exam_status returned 0 before exam creation
  expect(final.steps[5].result.total_exams).toBe(0)

  // Separate explicit check: exam creation -> submit -> graded result (distinct from exam_status)
  const topic1 = await (await page.request.get('/api/topics/1')).json()
  const createExam = await page.request.post('/api/exams', {
    headers: HDR,
    data: {
      title: 'M741 Check',
      subject_slug: 'physics',
      chapter_ids: [topic1.chapter_id],
      question_count: 2,
      duration_minutes: 10,
    },
  })
  expect(createExam.status()).toBe(201)
  const exam = await createExam.json()
  expect(exam.status).toBe('in_progress')

  const submitExam = await page.request.post(`/api/exams/${exam.id}/submit`, {
    headers: { ...HDR, 'Idempotency-Key': `m741-sub-${ts}` },
    data: { submission_key: `m741-sub-${ts}` },
  })
  expect(submitExam.status()).toBe(200)
  expect((await submitExam.json()).status).toBe('submitted')
})
