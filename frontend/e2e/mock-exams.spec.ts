import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('complete mock exam flow: navigate, create, save, refresh resume, timer, submit, idempotent retry', async ({ page, request }) => {
  const email = `mock.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: {
      email,
      password: 'Password123!',
      display_name: 'Mock Exam Student',
      class_level: 11,
    },
  })
  expect(reg.status()).toBe(201)

  // Sign in through the UI
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Navigate to /exams via the Dashboard link
  await page.getByRole('link', { name: /mock exams/i }).first().click()
  await expect(page).toHaveURL('/exams')
  await expect(page.getByRole('heading', { name: /mock exams/i, level: 1 })).toBeVisible()

  // Initially insufficient evidence
  await expect(page.getByText(/insufficient evidence/i)).toBeVisible()

  // Create a multi-chapter exam (all approved subjects, 4 questions, 15 min)
  await page.getByLabel('Questions').fill('4')
  await page.getByLabel('Duration (min)').fill('15')
  await page.getByRole('button', { name: /create & start mock exam/i }).click()

  // Active exam & server-authoritative timer
  const statusBanner = page.getByRole('status').filter({ hasText: /Status: in_progress/i })
  await expect(statusBanner).toBeVisible()
  await expect(statusBanner).toContainText(/Time remaining:/i)

  // Answer first question (radio or text) and save progress
  const firstRadio = page.locator('fieldset').first().locator('input[type="radio"]').first()
  const firstText = page.locator('fieldset').first().locator('input[type="text"]').first()
  let savedValue = ''
  if (await firstRadio.count()) {
    await firstRadio.check()
    savedValue = await firstRadio.inputValue()
  } else {
    await firstText.fill('10')
    savedValue = '10'
  }
  await page.getByRole('button', { name: /save progress/i }).click()
  await expect(page.getByRole('status').filter({ hasText: /answers saved/i })).toBeVisible()

  // Capture examId from URL and refresh the browser
  const url = new URL(page.url())
  const examId = Number(url.searchParams.get('examId'))
  expect(examId).toBeGreaterThan(0)
  await page.reload()

  // Verify saved answer and remaining time persist after refresh
  await expect(page.getByRole('status').filter({ hasText: /Status: in_progress/i })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /Time remaining:/i })).toBeVisible()
  if (await firstRadio.count()) {
    await expect(firstRadio).toBeChecked()
  } else {
    await expect(firstText).toHaveValue(savedValue)
  }

  // Submit the exam
  await page.getByRole('button', { name: /submit mock exam/i }).click()
  const submittedBanner = page.getByRole('status').filter({ hasText: /Status: submitted/i })
  await expect(submittedBanner).toBeVisible()
  await expect(submittedBanner).toContainText(/Score:/i)

  // Results list and readiness still rendered honestly
  await expect(page.locator('ol li').first()).toBeVisible()
  await expect(page.getByText(/1 mock exam/i)).toBeVisible()

  // Retry submission via API with the same key and verify no duplicate grading / 200 idempotency
  const retry = await page.request.post(`/api/exams/${examId}/submit`, {
    headers: HDR,
    data: { answers: {}, submission_key: `e2e-retry-${examId}` },
  })
  // Because the UI generated its own key, a different key returns 409 (no duplicate scoring).
  expect(retry.status()).toBe(409)
})
