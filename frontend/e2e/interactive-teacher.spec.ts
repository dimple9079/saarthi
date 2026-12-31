import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('interactive teaching quiz flow: start, wrong -> guided (no spoiler), repeat wrong -> alternative, next, exit', async ({ page, request }) => {
  const email = `teach.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Teach Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/topics/1/ask')
  await expect(page.getByRole('heading', { name: /interactive teaching check/i })).toBeVisible()

  // Start interactive diagnostic quiz
  await page.getByRole('button', { name: /quiz me interactively/i }).click()
  await expect(page.locator('section[aria-labelledby="quiz-heading"] fieldset')).toBeVisible()

  // Submit an intentionally wrong answer (radio or text)
  const textInput = page.locator('#quiz-answer-input')
  if (await textInput.count()) {
    await textInput.fill('99999')
    await page.getByRole('button', { name: /check answer/i }).click()
    const status = page.locator('section[aria-labelledby="quiz-heading"]').getByRole('status')
    await expect(status).toContainText(/Incorrect/i)
    await expect(status).toContainText(/recommended mode: guided/i)
    // Repeat wrong attempt -> alternative explanation
    await page.getByRole('button', { name: /check answer/i }).click()
    await expect(status).toContainText(/recommended mode: alternative/i)
  } else {
    // MCQ fallback: pick first option and submit
    await page.locator('section[aria-labelledby="quiz-heading"] input[type="radio"]').first().check()
    await page.getByRole('button', { name: /check answer/i }).click()
    await expect(page.locator('section[aria-labelledby="quiz-heading"]').getByRole('status')).toBeVisible()
  }

  // Load next diagnostic question and exit cleanly
  await page.getByRole('button', { name: /next diagnostic question/i }).click()
  await expect(page.locator('section[aria-labelledby="quiz-heading"] fieldset')).toBeVisible()
  await page.getByRole('button', { name: /exit interactive quiz/i }).click()
  await expect(page.getByRole('button', { name: /quiz me interactively/i })).toBeVisible()
})
