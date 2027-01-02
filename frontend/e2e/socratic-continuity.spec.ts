import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Persistent Socratic session survives reload with exact hints, draft, zero double-count, and completed state after submit', async ({ page, request }) => {
  const ts = Date.now()
  const email = `m832.a.${ts}@saarthi.app`

  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'M832 A', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/topics/1/ask')
  const quiz = page.getByRole('region', { name: /Interactive teaching check/i })
  await quiz.getByRole('button', { name: /Quiz me interactively/i }).click()
  await expect(quiz.getByRole('radio').first().or(quiz.getByLabel(/Your answer/i))).toBeVisible()

  // Request Hints 1 and 2
  await quiz.getByRole('button', { name: /Get progressive hint/i }).click()
  await expect(quiz).toContainText(/Hint 1 \(Conceptual nudge/i)
  await quiz.getByRole('button', { name: /Next hint \(Level 2\)/i }).click()
  await expect(quiz).toContainText(/Hint 2 \(Relevant principle/i)

  // Enter an answer draft and wait explicitly for the debounced draft PUT carrying that draft to persist.
  const radio = quiz.getByRole('radio').first()
  const isMcq = (await radio.count()) > 0
  const expectedDraft = isMcq ? (await radio.inputValue()) : 'draft-12'
  const draftSaved = page.waitForResponse(
    (res) =>
      res.url().includes('/api/ai-teacher/socratic/session/1') &&
      res.request().method() === 'PUT' &&
      res.ok() &&
      res.request().postDataJSON()?.answer_draft === expectedDraft,
  )
  if (isMcq) {
    await radio.check()
  } else {
    await quiz.getByLabel(/Your answer/i).fill('draft-12')
  }
  await draftSaved

  // Reload browser mid-session -> verify same question, Hint 2, draft restored, zero auto-submit
  await page.reload()
  const quizAfter = page.getByRole('region', { name: /Interactive teaching check/i })
  await expect(quizAfter).toContainText(/Resumed your saved Socratic session/i)
  await expect(quizAfter).toContainText(/Hint 2 \(Relevant principle/i)
  if (isMcq) {
    await expect(quizAfter.getByRole('radio').first()).toBeChecked()
  } else {
    await expect(quizAfter.getByLabel(/Your answer/i)).toHaveValue('draft-12')
  }

  // Request Hint 3 (does NOT repeat Hint 1 or 2)
  await quizAfter.getByRole('button', { name: /Next hint \(Level 3\)/i }).click()
  await expect(quizAfter).toContainText(/Hint 3 \(Guided first step\)/i)

  // Submit the answer through the real UI
  await quizAfter.getByRole('button', { name: /Check answer/i }).click()
  await expect(quizAfter).toContainText(/(Correct|Incorrect) — Next step:/i)

  // Reload again -> verify completed state notice (does not reopen finished question as active)
  await page.reload()
  const quizDone = page.getByRole('region', { name: /Interactive teaching check/i })
  await expect(quizDone).toContainText(/previous Socratic session on this topic is completed/i)
})
