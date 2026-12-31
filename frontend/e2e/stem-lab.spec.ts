import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('STEM Lab solves all 5 deterministic domains with accessible step navigation and validation', async ({ page, request }) => {
  const email = `stem.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'STEM Student', class_level: 12 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Navigate to STEM Lab via header nav
  await page.getByRole('link', { name: /stem lab/i }).first().click()
  await expect(page).toHaveURL('/stem')
  await expect(page.getByRole('heading', { name: /stem lab/i, level: 1 })).toBeVisible()

  const resultStatus = page.locator('section[aria-labelledby="stem-result-heading"]').getByRole('status')

  // 1. Mathematics: quadratic equation + step navigation
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/x = 3, 2/i)
  await page.getByRole('button', { name: /next step/i }).click()
  await expect(page.locator('li[aria-current="step"]')).toContainText(/Step 2/i)
  await page.getByRole('button', { name: /previous step/i }).click()
  await expect(page.locator('li[aria-current="step"]')).toContainText(/Step 1/i)

  // 2. Physics: Ohm's Law + validation check
  await page.getByLabel('Problem type').selectOption('physics_ohms_law')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/I = 3 A/i)
  // Missing a required input shows an accessible alert (never invents values)
  await page.getByLabel('Resistance (Ω)').fill('')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  // 3. Chemistry: nested chemical equation balancing
  await page.getByLabel('Problem type').selectOption('chemistry_balance')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/3Ca\(OH\)2 \+ 2H3PO4 -> Ca3\(PO4\)2 \+ 6H2O/)

  // 4. Biology: Mendelian monohybrid Punnett square
  await page.getByLabel('Problem type').selectOption('biology_punnett')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/Dominant \(T_\): 3\/4/)

  // 5. Graph Intelligence: point-series trend/extrema/slope
  await page.getByLabel('Problem type').selectOption('graph_analyze')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/strictly increasing/i)
})
