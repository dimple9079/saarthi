import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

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

  // Automated WCAG 2.2 AA axe scan on /stem (complementary to, NOT a substitute for, manual NVDA testing)
  const axeInitial = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(axeInitial.violations, JSON.stringify(axeInitial.violations, null, 2)).toEqual([])

  const resultStatus = page.locator('section[aria-labelledby="stem-result-heading"]').getByRole('status')

  // 1. Mathematics: quadratic equation + step navigation
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/x = 3, 2/i)
  await page.getByRole('button', { name: /next step/i }).click()
  await expect(page.locator('li[aria-current="step"]')).toContainText(/Step 2/i)
  await page.getByRole('button', { name: /previous step/i }).click()
  await expect(page.locator('li[aria-current="step"]')).toContainText(/Step 1/i)

  // 1b. Mathematics: Matrix multiplication + dot-product steps + dimension validation
  await page.getByLabel('Problem type').selectOption('matrix_multiply')
  await page.getByLabel(/Matrix A/i).fill('1, 2, 3; 4, 5, 6')
  await page.getByLabel(/Matrix B/i).fill('7, 8; 9, 10; 11, 12')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/\[\[58, 64\]; \[139, 154\]\]/)
  await expect(page.locator('section[aria-labelledby="stem-result-heading"]')).toContainText(/2 by 2 matrix/i)
  await expect(page.locator('section[aria-labelledby="stem-result-heading"]')).toContainText(/Entry C\[1,1\]/)
  await page.getByRole('button', { name: /next step/i }).click()
  await expect(page.locator('li[aria-current="step"]')).toContainText(/Step 2/i)
  // Incompatible dimensions -> accessible alert (never invents values)
  await page.getByLabel(/Matrix A/i).fill('1, 2, 3')
  await page.getByLabel(/Matrix B/i).fill('5, 6; 7, 8')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(page.locator('div.notice-bad[role="alert"]')).toContainText(/columns of A \(3\) must equal rows of B \(2\)/i)

  // 2. Physics: Ohm's Law + validation check
  await page.getByLabel('Problem type').selectOption('physics_ohms_law')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(resultStatus).toContainText(/I = 3 A/i)
  // Missing a required input shows an accessible alert (never invents values)
  await page.getByLabel('Resistance (Ω)').fill('')
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  await expect(page.locator('div.notice-bad[role="alert"]')).toBeVisible()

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

  // 6. Interactive Experiment Designer: all 4 showcase models, prediction, accessible table, parameter change
  const expSection = page.getByRole('region', { name: /Interactive experiment designer/i })
  await expSection.getByLabel(/Experiment model/i).selectOption('physics_motion')
  await expSection.getByLabel(/Your prediction/i).fill('v will be 10 m/s')
  await expSection.getByRole('button', { name: /Run experiment/i }).click()
  await expect(expSection.getByRole('status')).toContainText(/x = 25 m, v = 10 m\/s/i)
  await expect(expSection.getByRole('region', { name: /Experiment simulation data table/i })).toContainText('Generated data series')

  // Parameter change produces distinct verified result
  await expSection.getByLabel(/a \(m\/s²\)/i).fill('4')
  await expSection.getByRole('button', { name: /Run experiment/i }).click()
  await expect(expSection.getByRole('status')).toContainText(/x = 50 m, v = 20 m\/s/i)

  // Mathematics XII derivative & tangent
  await expSection.getByLabel(/Experiment model/i).selectOption('math_derivative_tangent')
  await expSection.getByRole('button', { name: /Run experiment/i }).click()
  await expect(expSection.getByRole('status')).toContainText(/increasing/i)

  // Chemistry XII first-order kinetics
  await expSection.getByLabel(/Experiment model/i).selectOption('chemistry_kinetics')
  await expSection.getByRole('button', { name: /Run experiment/i }).click()
  await expect(expSection.getByRole('status')).toContainText(/Order 1:/i)

  // Biology XII logistic population growth
  await expSection.getByLabel(/Experiment model/i).selectOption('biology_population')
  await expSection.getByRole('button', { name: /Run experiment/i }).click()
  await expect(expSection.getByRole('status')).toContainText(/Logistic model:/i)

  // 7. Real browser verification of the 8 recent + 7 new STEM solvers (Mathematics & Rotational Mechanics)
  const solveBtn = page.getByRole('button', { name: /solve deterministically/i })
  const typeSelect = page.getByLabel('Problem type')

  await typeSelect.selectOption('math_ellipse')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/e = 0.8/i)

  await typeSelect.selectOption('math_hyperbola')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/asymptotes/i)

  await typeSelect.selectOption('math_integral')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/definite \[0, 2\]/i)

  await typeSelect.selectOption('math_plane_distance')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/distance = 3 units/i)

  await typeSelect.selectOption('physics_work_energy')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/W = 100 J/i)

  await typeSelect.selectOption('physics_circular_motion')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/F_c =/i)

  await typeSelect.selectOption('physics_gravitation')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/U = -/i)

  await typeSelect.selectOption('physics_atwood')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/T =/i)
  await expect(page.getByRole('region', { name: /Free-body forces/i })).toBeVisible()

  await typeSelect.selectOption('math_limit')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/limit = 1/i)

  await typeSelect.selectOption('math_continuity')
  await page.getByLabel(/Expression f\(x\)/i).fill('(x**2-1)/(x-1)')
  await page.getByLabel(/Point x₀/i).fill('1')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/removable discontinuity/i)

  await typeSelect.selectOption('math_3d_plane')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/= 0/i)

  await typeSelect.selectOption('math_3d_line_plane')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/angle =/i)

  await typeSelect.selectOption('physics_torque_angular')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/τ = 10 N·m/i)

  await typeSelect.selectOption('physics_moment_of_inertia')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/I =/i)

  await typeSelect.selectOption('physics_angular_conservation')
  await solveBtn.click()
  await expect(resultStatus).toContainText(/ω2 = 10 rad\/s/i)

  const axeWithResult = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(axeWithResult.violations, JSON.stringify(axeWithResult.violations, null, 2)).toEqual([])
})
