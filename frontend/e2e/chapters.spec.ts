import { test, expect, type Page, type Locator } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const HDR = { 'X-Requested-With': 'saarthi' }

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`), `axe violations on ${label}`).toEqual([])
}

const CHAPTERS = [
  { subject: 'Class XI Physics', chapter: /Motion in a Straight Line/, topics: ['Position and displacement', 'Speed and velocity', 'Acceleration', 'Equations of motion', 'Motion graphs'] },
  { subject: 'Class XII Biology', chapter: /Organisms and Populations/, topics: ['Population attributes and growth curves', 'Species interactions and age structure'] },
  { subject: 'Class XII Mathematics', chapter: /Applications of Derivatives/, topics: ['Rates of change and tangent slope', 'Increasing, decreasing and extrema'] },
  { subject: 'Class XII Chemistry', chapter: /Chemical Kinetics/, topics: ['Rate laws, integrated equations and graphs', 'Arrhenius equation and activation energy'] },
]

async function answer(scope: Locator, correct: string) {
  if ((await scope.getByRole('radio').count()) > 0) await scope.getByRole('radio', { name: correct, exact: true }).check()
  else await scope.getByRole('textbox').fill(correct.match(/-?\d+(\.\d+)?/)![0])
}

test('all four showcase chapters: practice and assessment work end to end, progress saved', async ({ page }) => {
  test.setTimeout(240_000)
  const email = `e2e.all.${Date.now()}@example.com`
  const password = 'e2e-password-1'
  expect((await page.request.post('/api/auth/register', { data: { email, password, display_name: 'All Chapters', class_level: 12 }, headers: HDR })).status()).toBe(201)

  let passed = 0
  for (const ch of CHAPTERS) {
    for (const [ti, topic] of ch.topics.entries()) {
      await page.goto('/')
      await page.getByRole('link', { name: new RegExp(ch.subject) }).click()
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(ch.subject) })).toBeVisible()
      await page.getByRole('link', { name: ch.chapter }).click()
      await page.getByRole('link', { name: topic, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(topic) })).toBeFocused()

      // Practice: one checked answer gives graded feedback with an explanation.
      await page.getByRole('navigation', { name: 'Lesson tools' }).getByRole('link', { name: /Practice questions \(3\)/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: `Practice: ${topic}` })).toBeFocused()
      const q1 = page.getByRole('form', { name: 'Practice question 1' })
      if ((await q1.getByRole('radio').count()) > 0) await q1.getByRole('radio').first().check()
      else await q1.getByRole('textbox').fill('99999')
      await q1.getByRole('button', { name: /Check answer/ }).click()
      await expect(q1).toContainText('Explanation:')
      await expect(page.getByTestId('announcer')).toContainText('Question 1:')
      if (ti === 0) await axe(page, `${topic} practice`)

      // Assessment: blank submission → review reveals answers → retake and pass 5/5.
      await page.getByRole('link', { name: /Go to the assessment/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: `Assessment: ${topic}` })).toBeFocused()
      await page.getByRole('button', { name: 'Submit assessment' }).click()
      await page.getByRole('button', { name: 'Submit anyway' }).click()
      await expect(page.getByRole('heading', { level: 2, name: /Your result: 0 out of 5/ })).toBeFocused()
      const corrects = await page.getByTestId('correct-answer').allTextContents()
      expect(corrects).toHaveLength(5)
      if (ti === 0) await axe(page, `${topic} result`)
      await page.getByRole('button', { name: 'Take the assessment again' }).click()
      const items = page.getByRole('form', { name: /Assessment for/ }).getByRole('listitem').filter({ hasText: /^Question \d/ })
      await expect(items).toHaveCount(5)
      for (let i = 0; i < 5; i++) await answer(items.nth(i), corrects[i])
      await page.getByRole('button', { name: 'Submit assessment' }).click()
      await expect(page.getByRole('heading', { level: 2, name: /Your result: 5 out of 5 \(100 percent\)\. Passed\./ })).toBeFocused()
      passed++
    }
  }
  expect(passed).toBe(11)

  // Sign out and in: all 11 topics completed, best scores listed for every subject.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(/You have completed 11 of 11 available topics/)).toBeVisible()
  const results = page.getByRole('heading', { name: 'Assessment results' }).locator('xpath=following-sibling::ul[1]').getByRole('listitem')
  await expect(results).toHaveCount(11)
  for (const t of ['Species interactions and age structure', 'Increasing, decreasing and extrema', 'Arrhenius equation and activation energy', 'Motion graphs'])
    await expect(results.filter({ hasText: t })).toContainText('best score 5 out of 5, passed, 2 attempts')
  await axe(page, 'dashboard with all results')
})
