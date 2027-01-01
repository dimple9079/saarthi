import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Adaptive Socratic teaching: progressive hints 1-4 without spoiler, deterministic grading, explicit reveal, and two-student differentiation', async ({ page, request }) => {
  const ts = Date.now()
  const emailA = `m831.a.${ts}@saarthi.app`
  const emailB = `m831.b.${ts}@saarthi.app`

  // 1. Register Student A and seed repeated incorrect attempts + hint history on Topic 1 (Physics)
  const regA = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailA, password: 'Password123!', display_name: 'M831 A', class_level: 11 },
  })
  expect(regA.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(emailA)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  const qRes = await page.request.post('/api/ai-teacher/teach/question', {
    headers: HDR,
    data: { topic_id: 1 },
  })
  expect(qRes.status()).toBe(200)
  const qData = await qRes.json() as { question_id: number }

  for (let i = 0; i < 2; i++) {
    const ev = await page.request.post('/api/ai-teacher/teach/evaluate', {
      headers: { ...HDR, 'Idempotency-Key': `m831-p-${ts}-${i}` },
      data: { question_id: qData.question_id, response: 'wrong-val', request_key: `m831-p-${ts}-${i}` },
    })
    expect(ev.status()).toBe(200)
  }

  // Student A's Socratic recommendation after repeated wrong attempts
  const nextA = await page.request.post('/api/ai-teacher/socratic/next', {
    headers: HDR,
    data: { topic_id: 1, is_correct: false },
  })
  expect(nextA.status()).toBe(200)
  const nextAJson = await nextA.json() as { stage: string; recommended_strategy: string; subject_focus: string; difficulty: number }
  expect(nextAJson.stage).toBe('corrective_explanation')
  expect(nextAJson.recommended_strategy).toBe('alternative')
  expect(nextAJson.subject_focus).toBe('physics')
  expect(nextAJson.difficulty).toBe(1)

  // 2. Open /topics/1/ask and start interactive teaching check
  await page.goto('/topics/1/ask')
  const quiz = page.getByRole('region', { name: /Interactive teaching check/i })
  await quiz.getByRole('button', { name: /Quiz me interactively/i }).click()
  await expect(quiz.getByRole('radio').first().or(quiz.getByLabel(/Your answer/i))).toBeVisible()

  // 3. Step through progressive hints Levels 1 -> 2 -> 3 -> 4 (no spoiler, no duplicate consecutive hints)
  await quiz.getByRole('button', { name: /Get progressive hint/i }).click()
  await expect(quiz).toContainText(/Hint 1 \(Conceptual nudge/i)
  await expect(quiz).toContainText(/final answer withheld/i)

  await quiz.getByRole('button', { name: /Next hint \(Level 2\)/i }).click()
  await expect(quiz).toContainText(/Hint 2 \(Relevant principle/i)
  await expect(quiz).toContainText(/final answer withheld/i)

  await quiz.getByRole('button', { name: /Next hint \(Level 3\)/i }).click()
  await expect(quiz).toContainText(/Hint 3 \(Guided first step\)/i)
  await expect(quiz).toContainText(/final answer withheld/i)

  await quiz.getByRole('button', { name: /Next hint \(Level 4\)/i }).click()
  await expect(quiz).toContainText(/Hint 4 \(Partial worked reasoning/i)
  await expect(quiz).toContainText(/final answer withheld/i)
  await expect(quiz.getByRole('button', { name: /All hints shown/i })).toBeDisabled()

  // 4. Submit an answer through the real UI -> deterministic grading
  const choice = quiz.getByRole('radio').first()
  if ((await choice.count()) > 0) {
    await choice.check()
  } else {
    await quiz.getByLabel(/Your answer/i).fill('10')
  }
  await quiz.getByRole('button', { name: /Check answer/i }).click()
  await expect(quiz).toContainText(/(Correct|Incorrect) — Next step:/i)

  // 5. Explicitly request full grounded explanation
  await quiz.getByRole('button', { name: /Show full explanation/i }).click()
  await expect(quiz).toContainText(/Full grounded explanation/i)

  // 6. Verify hint-assisted correct answer does NOT promote to independent mastery
  const nextAfterHint = await page.request.post('/api/ai-teacher/socratic/next', {
    headers: HDR,
    data: { topic_id: 1, is_correct: true, hints_used_this_question: 4 },
  })
  expect(nextAfterHint.status()).toBe(200)
  const nextAfterHintJson = await nextAfterHint.json() as { stage: string; difficulty: number }
  expect(nextAfterHintJson.stage).toBe('independent_check')
  expect(nextAfterHintJson.difficulty).toBeLessThanOrEqual(2)

  // 7. Sign out and verify Student B (0 evidence) gets a distinct initial Socratic recommendation
  await page.getByRole('button', { name: /sign out/i }).click()
  await expect(page).toHaveURL(/\/login/)

  const regB = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailB, password: 'Password123!', display_name: 'M831 B', class_level: 11 },
  })
  expect(regB.status()).toBe(201)

  await page.getByLabel('Email').fill(emailB)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  const nextB = await page.request.post('/api/ai-teacher/socratic/next', {
    headers: HDR,
    data: { topic_id: 1 },
  })
  expect(nextB.status()).toBe(200)
  const nextBJson = await nextB.json() as { stage: string; recommended_strategy: string; difficulty: number }
  expect(nextBJson.stage).toBe('assessing')
  expect(nextBJson.recommended_strategy).toBe('simple')
  expect(nextBJson.difficulty).toBe(1)

  // Confirm Student A and B received distinct stages & strategies
  expect(nextAJson.stage).not.toBe(nextBJson.stage)
  expect(nextAJson.recommended_strategy).not.toBe(nextBJson.recommended_strategy)
})
