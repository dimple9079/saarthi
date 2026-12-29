import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const REVIEWER = { email: 'demo.reviewer@saarthi.app', password: 'saarthi-demo-2026' }
const HDR = { 'X-Requested-With': 'saarthi' }

test('reviewer workflow page: topics table, answer keys, validation error by keyboard, no axe violations', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: REVIEWER, headers: HDR })
  await page.goto('/review')
  await expect(page.getByRole('heading', { level: 1, name: 'Content review' })).toBeVisible()
  await expect(page.getByRole('table')).toContainText('20 lesson versions, 120 latest questions')
  let r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze()
  expect(r.violations.map((v) => v.id)).toEqual([])
  // Use a currently seeded Biology topic instead of the retired Monohybrid Cross fixture.
  await page.getByRole('link', { name: /population attributes and growth curves/i }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Review: .*population attributes and growth curves/i })).toBeVisible()
  await expect(page.getByText('(answer key)').first()).toBeVisible()
  // Keyboard only: request changes without notes -> focused, announced error; nothing is saved.
  await page.getByRole('radio', { name: 'Changes requested' }).focus()
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Save review' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#rv-error')).toBeFocused()
  await expect(page.getByLabel('Notes')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('#rv-error')).toHaveText(/explaining what needs to change/)
  r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze()
  expect(r.violations.map((v) => v.id)).toEqual([])
})

test('students do not get the review link or review data', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: { email: 'demo.student@saarthi.app', password: 'saarthi-demo-2026' }, headers: HDR })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Content review' })).toHaveCount(0)
  await page.goto('/review')
  await expect(page.getByText('only for reviewer accounts')).toBeVisible()
  expect((await page.request.get('/api/review/topics')).status()).toBe(403)
})
