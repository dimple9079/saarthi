import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const DEMO = { email: 'demo.student@saarthi.app', password: 'saarthi-demo-2026' }

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice']).analyze()
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} nodes — ${v.nodes[0]?.target}`)
  expect(summary, `axe violations on ${label}`).toEqual([])
}

async function keyboardLogin(page: Page, email: string, password: string) {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // Focus starts on the page heading inside main, so the next Tab reaches the email field.
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Email')).toBeFocused()
  await page.keyboard.type(email)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Password')).toBeFocused()
  await page.keyboard.type(password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible()
}

/** Activate a link using only the keyboard: Tab until it has focus, then Enter. */
async function tabTo(page: Page, name: RegExp | string, max = 80) {
  const target = page.getByRole('link', { name })
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return target
  }
  throw new Error(`Could not reach link ${name} by keyboard`)
}

test('skip link is the first focusable element and moves focus to main', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // From the heading, Shift+Tab back through the header (home link, theme toggle) reaches the skip link.
  const skip = page.getByRole('link', { name: 'Skip to main content' })
  for (let i = 0; i < 4 && !(await skip.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Shift+Tab')
  await expect(skip).toBeFocused()
  // It is the first focusable element: nothing in the page comes before it in tab order.
  const before = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0)
    return all.indexOf(document.activeElement as HTMLElement)
  })
  expect(before).toBe(0)
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
})

test('unauthenticated users are redirected to sign in', async ({ page }) => {
  await page.goto('/topics/1')
  await expect(page).toHaveURL(/\/login$/)
})

test('login errors are announced and focused', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(DEMO.email)
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  const alert = page.getByRole('alert').filter({ hasText: 'Sign in problem' })
  await expect(alert).toContainText('Email or password is incorrect.')
  await expect(alert).toBeFocused()
  await axe(page, 'login with error')
})

test('keyboard-only journey: login → class → subject → chapter → topic, with axe checks', async ({ page }) => {
  await keyboardLogin(page, DEMO.email, DEMO.password)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await axe(page, 'dashboard')

  await (await tabTo(page, /Class XI Physics/)).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Class XI Physics' })).toBeFocused()
  await expect(page.getByText('Chapter 4: Laws of Motion — Coming soon')).toBeVisible()
  await axe(page, 'subject page')

  await (await tabTo(page, /Chapter 2: Motion in a Straight Line/)).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Motion in a Straight Line/ })).toBeFocused()
  await axe(page, 'chapter page')

  await (await tabTo(page, 'Equations of motion')).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Topic 4: Equations of motion' })).toBeFocused()
  await expect(page.getByText('v squared equals u squared plus 2 a s.').first()).toBeVisible()
  await axe(page, 'topic page')

  // Topic-to-topic navigation by keyboard
  await (await tabTo(page, /Next topic: Motion graphs/, 200)).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Topic 5: Motion graphs' })).toBeFocused()
  await expect(page.getByRole('table', { name: /Data points for: Velocity–time graph of the three-stage/ })).toBeVisible()
})

test('no keyboard trap on the longest lesson page', async ({ page }) => {
  await keyboardLogin(page, DEMO.email, DEMO.password)
  await page.goto('/')
  await page.getByRole('link', { name: /Class XI Physics/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Class XI Physics' })).toBeVisible()
  await page.getByRole('link', { name: /Motion in a Straight Line/ }).click()
  await page.getByRole('link', { name: 'Motion graphs' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  const seen = new Set<string>()
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    seen.add(await page.evaluate(() => (document.activeElement?.textContent ?? '') + document.activeElement?.tagName))
  }
  // Focus must keep moving through distinct elements rather than being stuck.
  expect(seen.size).toBeGreaterThan(10)
})

test('all 11 showcase topics render approved content with no axe violations', async ({ page }) => {
  await keyboardLogin(page, DEMO.email, DEMO.password)
  const chapters = [
    ['/class/11/physics', /Motion in a Straight Line/, 5],
    ['/class/12/biology', /Organisms and Populations/, 2],
    ['/class/12/mathematics', /Applications of Derivatives/, 2],
    ['/class/12/chemistry', /Chemical Kinetics/, 2],
  ] as const
  let count = 0
  for (const [path, chapter, n] of chapters) {
    await page.goto(path)
    await page.getByRole('link', { name: chapter }).click()
    const links = page.getByRole('list', { name: 'Topics' }).getByRole('link')
    await expect(links).toHaveCount(n)
    const hrefs = await links.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute('href')))
    for (const href of hrefs) {
      await page.goto(href!)
      await expect(page.getByRole('heading', { level: 2, name: 'Overview' })).toBeVisible()
      await expect(page.getByText('status approved')).toBeVisible()
      await axe(page, href!)
      count++
    }
  }
  expect(count).toBe(11)
})

test('unreviewed Hindi draft is not shown; English fallback is announced', async ({ page }) => {
  await keyboardLogin(page, DEMO.email, DEMO.password)
  await page.goto('/class/11/physics')
  await page.getByRole('link', { name: /Motion in a Straight Line/ }).click()
  await page.getByRole('link', { name: 'Position and displacement' }).click()
  await page.getByRole('radio', { name: /Hindi/ }).check()
  await expect(page.getByText(/reviewed Hindi version of this lesson is not available yet/).first()).toBeVisible()
  await expect(page.getByText('स्थिति (Position)')).toHaveCount(0)
  await page.getByRole('radio', { name: 'English' }).check()
})

test('progress persists after sign out and sign in', async ({ page, request }) => {
  const email = `e2e.${Date.now()}@example.com`
  const reg = await request.post('/api/auth/register', {
    data: { email, password: 'e2e-password-1', display_name: 'E2E Student', class_level: 12 },
    headers: { 'X-Requested-With': 'saarthi' },
  })
  expect(reg.status()).toBe(201)
  await keyboardLogin(page, email, 'e2e-password-1')
  await expect(page.getByText('You have not opened any lessons yet.')).toBeVisible()
  await page.getByRole('link', { name: /Class XII Biology/ }).click()
  await page.getByRole('link', { name: /Organisms and Populations/ }).click()
  await page.getByRole('link', { name: "Population attributes and growth curves" }).click()
  await page.getByRole('button', { name: 'Mark this lesson as completed' }).press('Enter')
  await expect(page.getByTestId('announcer')).toContainText('marked as completed')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await keyboardLogin(page, email, 'e2e-password-1')
  await expect(page.getByText(/You have completed 1 of 11 available topics/)).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Continue learning' })
      .getByRole('listitem')
      .filter({ hasText: "Population attributes and growth curves" }),
  ).toContainText('Completed.')
})

/** Tab until an element matching role+name has focus. */
async function tabToRole(page: Page, role: 'button' | 'radio' | 'textbox' | 'link', name: RegExp | string, max = 120) {
  const target = page.getByRole(role, { name }).first()
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return target
  }
  throw new Error(`Could not reach ${role} ${name} by keyboard`)
}

test('keyboard-only practice, assessment submission, results and formats page', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `e2e.kbd.${Date.now()}@example.com`
  expect((await page.request.post('/api/auth/register', { data: { email, password: 'e2e-password-1', display_name: 'Keyboard', class_level: 12 }, headers: { 'X-Requested-With': 'saarthi' } })).status()).toBe(201)
  await page.context().clearCookies()
  await keyboardLogin(page, email, 'e2e-password-1')

  await (await tabTo(page, /Class XII Biology/)).press('Enter')
  await (await tabTo(page, /Organisms and Populations/)).press('Enter')
  await (await tabTo(page, "Population attributes and growth curves")).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Population attributes and growth curves/ })).toBeFocused()

  // Visible focus indicator: a focused link has a 3px outline (not colour alone).
  const link = await tabTo(page, /Practice questions/)
  expect(await link.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('3px')
  await link.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Practice:/ })).toBeFocused()

  // Practice question 1 by keyboard: Tab into the radio group, arrow to choose, Tab to Check answer, Enter.
  const q1 = page.getByRole('form', { name: 'Practice question 1' })
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    if (await q1.getByRole('radio').first().evaluate((el) => el === document.activeElement || (el as HTMLInputElement).form?.contains(document.activeElement)).catch(() => false)) break
  }
  await page.keyboard.press('ArrowDown')
  expect(await q1.getByRole('radio', { checked: true }).count()).toBe(1)
  await (await tabToRole(page, 'button', /Check answer/)).press('Enter')
  await expect(q1).toContainText('Explanation:')

  // Assessment: submit blank by keyboard → focused warning → Submit anyway → focused result.
  await (await tabTo(page, /Go to the assessment/)).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Assessment:/ })).toBeFocused()
  await (await tabToRole(page, 'button', 'Submit assessment')).press('Enter')
  const warn = page.getByTestId('unanswered-warning')
  await expect(warn).toBeFocused()
  await (await tabToRole(page, 'button', 'Submit anyway')).press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: /Your result: 0 out of 5/ })).toBeFocused()

  // Formats page reachable by keyboard; radio options operable with arrow keys.
  await page.goto('/')
  await (await tabTo(page, /Class XII Biology/)).press('Enter')
  await (await tabTo(page, /Organisms and Populations/)).press('Enter')
  await (await tabTo(page, 'Species interactions and age structure')).press('Enter')
  await (await tabTo(page, 'Braille file and tactile diagrams')).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /Braille and tactile formats/ })).toBeFocused()
  await (await tabToRole(page, 'radio', /Unified English Braille technical/)).press('ArrowDown')
  await expect(page.getByRole('radio', { name: /Nemeth/ })).toBeChecked()
  await expect(page.getByText(/Mathematics: Nemeth Code, EXPERIMENTAL/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Download braille ready file/ })).toHaveAttribute('href', /code=nemeth/)
})
