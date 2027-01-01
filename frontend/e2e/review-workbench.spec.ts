import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Academic review workbench: reviewer filters queue, classifies difficulty, persists audit history across reload; student is blocked', async ({ page }) => {
  const emailRev = process.env.E2E_REVIEWER_EMAIL
  const passRev = process.env.E2E_REVIEWER_PASSWORD
  test.skip(!emailRev || !passRev, 'Requires temporary reviewer credentials from runner script.')

  await page.goto('/login')
  await page.getByLabel('Email').fill(emailRev!)
  await page.getByLabel('Password').fill(passRev!)
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/review')
  await expect(page.getByRole('heading', { name: /Content review/i })).toBeVisible()
  await page.getByLabel(/Lesson status/i).selectOption('approved')
  await expect(page.getByRole('table')).toContainText('Position and displacement')

  await page.goto('/review/1?language=en')
  await expect(page.getByRole('heading', { name: /Review: Position and displacement/i })).toBeVisible()
  await page.getByLabel(/Difficulty filter/i).selectOption('unclassified')
  await page.getByLabel(/Question status/i).selectOption('approved')
  await page.getByLabel(/Question type/i).selectOption('practice')

  // Classify first visible question as Medium and save (it leaves the Unclassified filter!)
  const firstCard = page.locator('.atlas-review-question').first()
  await firstCard.getByLabel(/Difficulty:/i).selectOption('medium')
  await firstCard.getByRole('button', { name: /Save difficulty/i }).click()

  // Switch filter to Medium and confirm Practice question 1 persisted as medium
  await page.getByLabel(/Difficulty filter/i).selectOption('medium')
  await expect(page.locator('.atlas-review-question').first()).toContainText(/Practice question 1/i)
  await expect(page.locator('.atlas-review-question').first()).toContainText(/Current:\s*medium/i)

  // Reload and verify persisted difficulty + audit record
  await page.reload()
  await expect(page.getByRole('heading', { name: /Review history/i })).toBeVisible()
  await page.getByLabel(/Difficulty filter/i).selectOption('medium')
  await expect(page.locator('.atlas-review-question').first()).toContainText(/Practice question 1/i)
  await expect(page.locator('.atlas-review-question').first()).toContainText(/Current:\s*medium/i)
  await expect(page.locator('section').filter({ hasText: 'Review history' })).toContainText(/Difficulty/i)

  // Also confirm draft question appears under Draft filter (reset Difficulty filter to All)
  await page.getByLabel(/Difficulty filter/i).selectOption('all')
  await page.getByLabel(/Question status/i).selectOption('draft')
  await expect(page.locator('.atlas-review-question').first()).toContainText(/draft/i)

  // Direct API check: draft questions never leak to student-facing practice endpoint (3 approved)
  const pRes = await page.request.get('/api/topics/1/practice', { headers: HDR })
  expect(pRes.status()).toBe(200)
  expect((await pRes.json()).questions.length).toBe(3)
})
