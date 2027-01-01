import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Curriculum Readiness Dashboard shows 105 chapters, 8-cell showcase tracker, filters, and gates review-only chapters', async ({ page, request }) => {
  const ts = Date.now()
  const email = `m902.ui.${ts}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'M902 UI', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/readiness')
  await expect(page.getByRole('heading', { name: /Curriculum Readiness/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /All chapters \(105\)/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Eight-chapter showcase tracker/i })).toBeVisible()

  // Approved chapter is navigable; review_required chapter is plain text (not a link)
  await expect(page.getByRole('table').getByRole('link', { name: 'Motion in a Straight Line' })).toHaveAttribute('href', '/chapters/2')
  await expect(page.getByRole('table').getByRole('link', { name: 'Current Electricity' })).toHaveCount(0)

  // Filter by Physics + Class XII
  await page.getByLabel('Subject').selectOption('physics')
  await page.getByLabel('Class').selectOption('12')
  await expect(page.getByRole('heading', { name: /All chapters \(14\)/i })).toBeVisible()
  await expect(page.getByRole('table')).toContainText('Current Electricity')
  await expect(page.getByRole('table')).toContainText('Review required')

  // Reload recovers cleanly
  await page.reload()
  await expect(page.getByRole('heading', { name: /All chapters \(105\)/i })).toBeVisible()
})
