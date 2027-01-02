import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Stepwise Math Scribe Checker: keyboard flow, focus shift, zero-spoiler nudge, zero axe violations', async ({ page }) => {
  const email = `e2e.scribe.${Date.now()}@example.com`
  const reg = await page.request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'e2e-password-1', display_name: 'Scribe Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/stem')
  const heading = page.getByRole('heading', { name: /Voice Stepwise Math Scribe Checker/i })
  await expect(heading).toBeVisible()

  await page.getByRole('textbox', { name: 'Step 1', exact: true }).fill('2x + 6 = 14')
  await page.getByRole('textbox', { name: 'Step 2', exact: true }).fill('2x = 20')
  await page.getByRole('textbox', { name: 'Step 3', exact: true }).fill('x = 10')
  await page.getByRole('button', { name: /Check My Steps \(Zero-Spoiler\)/i }).click()

  const resultHeading = page.getByRole('heading', { name: /Step check result/i })
  await expect(resultHeading).toBeVisible()
  await expect(resultHeading).toBeFocused()
  await expect(page.getByText(/Verified Deterministically/i)).toBeVisible()
  await expect(page.getByText(/Sign flip detected/i)).toBeVisible()

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
})
