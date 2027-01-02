import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

test('braille and tactile formats page: options, downloads, honest status, no axe violations', async ({ page }) => {
  const email = `e2e.formats.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Formats', class_level: 12 }, headers: HDR })).status()).toBe(201)
  await page.goto('/')
  await page.getByRole('link', { name: /Class XII Chemistry/ }).click()
  await page.getByRole('link', { name: /Chemical Kinetics/ }).click()
  await page.getByRole('link', { name: 'Rate laws, integrated equations and graphs', exact: true }).click()
  await page.getByRole('navigation', { name: 'Lesson tools' }).getByRole('link', { name: 'Braille file and tactile diagrams' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Braille and tactile formats: Rate laws, integrated equations and graphs/ })).toBeFocused()

  await expect(page.getByText(/have not yet been checked by a certified braille transcriber/)).toBeVisible()
  await expect(page.getByText(/No unsupported symbols were found|Unsupported symbols, written as/)).toBeVisible()
  const brf = page.getByRole('link', { name: /Download braille ready file/ })
  await expect(brf).toHaveAttribute('href', /code=ueb&contracted=true&lang=en&format=brf/)

  await page.getByRole('radio', { name: /Nemeth Code/ }).check()
  await page.getByRole('radio', { name: /Uncontracted/ }).check()
  await expect(page.getByText(/Mathematics: Nemeth Code, EXPERIMENTAL/)).toBeVisible()
  await expect(brf).toHaveAttribute('href', /code=nemeth&contracted=false/)
  const graph = page.getByRole('article', { name: 'Zero-order concentration versus time' })
  await expect(graph.getByRole('heading', { name: 'How to explore it by touch' })).toBeVisible()
  await expect(graph).toContainText('The data line starts at')
  await expect(graph.getByRole('link', { name: 'Download Zero-order concentration versus time as SVG' })).toBeVisible()

  // Run axe on the settled page before clicking the download link (avoids mid-hover CSS transition contrast flake)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])

  const dl = page.waitForEvent('download')
  await brf.click()
  const file = await dl
  expect(file.suggestedFilename()).toBe('rate-laws-and-graphs-en-nemeth-g1.brf')
})
