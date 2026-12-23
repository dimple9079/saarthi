import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
async function login(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('demo.student@saarthi.app')
  await page.getByLabel('Password').fill('saarthi-demo-2026')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('heading', { level: 1, name: /Welcome/ }).waitFor()
}
const pages: [string, string][] = [['dashboard', '/'], ['subject', '/class/11/physics'], ['chapter', '/chapters/1'], ['topic', '/topics/4'], ['practice', '/topics/4/practice'], ['assessment', '/topics/4/assessment'], ['ask', '/topics/4/ask'], ['formats', '/topics/4/formats'], ['settings', '/settings']]
const widths = [375, 768, 1024, 1280, 1440]

for (const theme of ['light', 'dark'] as const)
// Layout and accessibility checks for the redesign: 5 viewport widths x 2 themes, no horizontal overflow, axe clean.
test(`viewports + overflow + axe (${theme})`, async ({ page }) => {
  test.setTimeout(300000)
  await page.emulateMedia({ colorScheme: theme })
  const problems: string[] = []
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/login'); await page.waitForTimeout(600)
  for (const w of widths) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200)
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (o > 0) problems.push(`login@${w} overflow ${o}px`)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  for (const [name, url] of pages) {
    await page.goto(url); await page.waitForTimeout(700)
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200)
      const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (o > 0) problems.push(`${name}@${w} overflow ${o}px`)
      // elements wider than viewport (hidden by body overflow-x:hidden)
      const wide = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.table-wrap') }).slice(0, 3).map((e) => e.tagName + '.' + (e as HTMLElement).className.toString().slice(0, 40)))
      if (wide.length) problems.push(`${name}@${w} wide: ${wide.join(' | ')}`)
    }
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(700)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze()
    for (const v of r.violations) problems.push(`axe ${name}: ${v.id} ${v.nodes[0]?.target} ${(v.nodes[0]?.any[0]?.message || '').slice(0, 120)}`)
  }
  expect(problems, `layout/axe problems (${theme})`).toEqual([])
})

test('mobile menu dialog: keyboard open, Escape, focus return, nav works', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await login(page)
  const menu = page.getByRole('button', { name: 'Menu' })
  await menu.focus(); await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog')
  await expect(dlg).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  await expect(menu).toBeFocused()
  await page.keyboard.press('Enter')
  await dlg.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(dlg).toBeHidden()
  // background inert while open
  await menu.click()
  const outsideFocusable = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return !!d && (document.activeElement ? d.contains(document.activeElement) : false) })
  expect(outsideFocusable).toBe(true)
})

test('theme toggle persists and is a pressed toggle', async ({ page }) => {
  await login(page)
  const t = page.getByRole('button', { name: 'Dark theme' })
  await expect(t).toHaveAttribute('aria-pressed', /true|false/)
  const before = await page.evaluate(() => document.documentElement.dataset.theme)
  await t.click()
  const after = await page.evaluate(() => document.documentElement.dataset.theme)
  expect(after).not.toBe(before)
  await page.reload(); await page.waitForLoadState('domcontentloaded')
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after)
})

test('reduced motion: no running animations or transitions on content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await login(page)
  await page.goto('/topics/4'); await page.waitForTimeout(300)
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSAnimation).animationName || 'transition'))
  expect(anims).toEqual([])
})

test('topic "On this page" jump moves focus to the section heading', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page)
  await page.goto('/topics/4'); await page.waitForTimeout(500)
  const toc = page.getByRole('navigation', { name: 'On this page' })
  const links = toc.getByRole('link')
  const n = await links.count(); expect(n).toBeGreaterThan(2)
  const label = (await links.nth(2).textContent())!.trim()
  const urlBefore = page.url()
  await links.nth(2).focus(); await page.keyboard.press('Enter')
  const focused = await page.evaluate(() => document.activeElement?.id)
  expect(focused).toBe('block-1')
  expect(page.url()).toBe(urlBefore)
  expect(label.length).toBeGreaterThan(0)
})
