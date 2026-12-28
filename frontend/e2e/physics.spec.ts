import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }
const NO_CONTENT =
  'I cannot answer this reliably using the currently available approved learning material. Please try a question from the available topic content.'

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} nodes — ${v.nodes[0]?.target}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

async function newStudent(page: Page) {
  const email = `e2e.phys.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`
  const password = 'e2e-password-1'
  const r = await page.request.post('/api/auth/register', { data: { email, password, display_name: 'Physics Student', class_level: 11 }, headers: HDR })
  expect(r.status()).toBe(201)
  await page.request.post('/api/auth/logout', { headers: HDR }) // registration signs in; start from the login page
  return { email, password }
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
}

async function openTopic(page: Page, title: string) {
  await page.getByRole('link', { name: /Class XI Physics/ }).click()
  await page.getByRole('link', { name: /Motion in a Straight Line/ }).click()
  await page.getByRole('link', { name: title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(title) })).toBeFocused()
}

/** Answer a rendered question (inside `scope`) with an answer text: an MCQ option label or a numeric value. */
async function answer(scope: ReturnType<Page['locator']>, correct: string) {
  const radios = scope.getByRole('radio')
  if ((await radios.count()) > 0) {
    await scope.getByRole('radio', { name: correct, exact: true }).check()
  } else {
    const n = correct.match(/-?\d+(\.\d+)?/)![0]
    await scope.getByRole('textbox').fill(n)
  }
}

test('full Physics journey: lesson → practice → assessment → result → saved progress', async ({ page }) => {
  const s = await newStudent(page)
  await login(page, s.email, s.password)
  await openTopic(page, 'Acceleration')

  // Lesson tools are reachable from the lesson.
  const tools = page.getByRole('navigation', { name: 'Lesson tools' })
  await tools.getByRole('link', { name: /Practice questions/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Practice: Acceleration' })).toBeFocused()
  await axe(page, 'practice page')

  // Practice: check with no answer → error; then a wrong answer gives feedback with the correct answer.
  const q1 = page.getByRole('form', { name: 'Practice question 1' })
  await q1.getByRole('button', { name: /Check answer to question 1/ }).click()
  await expect(q1).toContainText('Question 1: please give an answer before checking.')
  const radios = q1.getByRole('radio')
  if ((await radios.count()) > 0) await radios.first().check()
  else await q1.getByRole('textbox').fill('99999')
  await q1.getByRole('button', { name: /Check answer to question 1/ }).press('Enter')
  await expect(page.getByTestId('announcer')).toContainText('Question 1:')
  await expect(q1).toContainText('Explanation:')
  await axe(page, 'practice page with feedback')

  // Assessment: submitting with blanks first warns, then "Submit anyway" gives a failing result.
  await page.getByRole('link', { name: /Go to the assessment/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Assessment: Acceleration' })).toBeFocused()
  await axe(page, 'assessment page')
  await page.getByRole('button', { name: 'Submit assessment' }).click()
  await expect(page.getByTestId('unanswered-warning')).toBeFocused()
  await page.getByRole('button', { name: 'Submit anyway' }).click()
  const result = page.getByRole('heading', { level: 2, name: /Your result: 0 out of 5/ })
  await expect(result).toBeFocused()
  await expect(result).toContainText('Not passed yet.')
  await axe(page, 'assessment result')

  // Use the per-question review (the student's feedback) to retake and pass.
  const corrects = await page.locator('li', { hasText: 'Correct answer:' }).evaluateAll((els) =>
    els.map((el) => (el.textContent ?? '').match(/Correct answer: (.*?)\.Explanation/)?.[1] ?? ''),
  )
  expect(corrects).toHaveLength(5)
  await page.getByRole('button', { name: 'Take the assessment again' }).click()
  await expect(page.getByText(/0 out of 5, not passed/)).toBeVisible()
  const items = page.getByRole('form', { name: /Assessment for/ }).getByRole('listitem').filter({ hasText: /^Question \d/ })
  for (let i = 0; i < 5; i++) await answer(items.nth(i), corrects[i])
  await page.getByRole('button', { name: 'Submit assessment' }).click()
  await expect(page.getByRole('heading', { level: 2, name: /Your result: 5 out of 5 \(100 percent\)\. Passed\./ })).toBeFocused()
  await expect(page.getByText('This topic is now marked as completed')).toBeVisible()

  // Sign out and back in: results and completion are persisted.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await login(page, s.email, s.password)
  await expect(page.getByText(/You have completed 1 of 11 available topics/)).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'best score 5 out of 5' })).toContainText('passed, 2 attempts')
  await axe(page, 'dashboard with results')
})

test('AI Teacher: out-of-scope question gets the exact no-content message', async ({ page }) => {
  const s = await newStudent(page)
  await login(page, s.email, s.password)
  await openTopic(page, 'Speed and velocity')
  await page.getByRole('navigation', { name: 'Lesson tools' }).getByRole('link', { name: /Ask the AI Teacher/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Ask the AI Teacher: Speed and velocity/ })).toBeFocused()
  await axe(page, 'AI Teacher page')
  await page.getByLabel('Your question').fill('Explain photosynthesis in plants')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'No reliable answer' })).toBeFocused()
  await expect(page.locator('#main').getByText(NO_CONTENT, { exact: true })).toBeVisible()
})

test('AI Teacher: in-scope question returns a grounded answer or the unavailable fallback with lesson passages', async ({ page }) => {
  test.setTimeout(150_000)
  const s = await newStudent(page)
  await login(page, s.email, s.password)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'AI Teacher' }).click()
  await page.getByLabel('Your question').fill('What is the difference between speed and velocity?')
  await page.getByLabel('Explain in').selectOption('en')
  await page.getByRole('button', { name: 'Ask' }).click()
  const h = page.getByRole('heading', { level: 2, name: /^(Answer|AI Teacher unavailable)$/ })
  await expect(h).toBeFocused({ timeout: 120_000 })
  if ((await h.textContent()) === 'Answer') {
    await expect(page.getByRole('heading', { name: 'Based on these lesson sections' })).toBeVisible()
    await expect(page.getByText('generated by AI from your approved lessons')).toBeVisible()
    // The announced/spoken result states the AI notice and its lesson sources.
    await expect(page.getByTestId('announcer')).toContainText('Sources: Speed and velocity')
  } else {
    await expect(page.getByRole('heading', { name: 'Matching passages from your approved lessons' })).toBeVisible()
    await expect(page.getByTestId('announcer')).toContainText('From your approved lesson Speed and velocity')
  }
  await axe(page, 'AI Teacher result')
  // Lessons keep working regardless of AI status.
  await page.getByRole('link', { name: 'Dashboard' }).first().click()
  await openTopic(page, 'Speed and velocity')
})
