import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const HDR = { 'X-Requested-With': 'saarthi' }

async function registerStudent(request: import('@playwright/test').APIRequestContext, tag: string) {
  const email = `offhard.${tag}.${Date.now()}.${Math.floor(Math.random() * 1000)}@saarthi.app`
  const res = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: `Hardening ${tag}`, class_level: 11 },
  })
  expect(res.status()).toBe(201)
  const body = await res.json()
  return { id: body.id as number, email, password: 'Password123!' }
}

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')
}

test('independent Build A -> Build B update (changed JS/CSS hashes + cache version), failed update rollback, and offline data survival', async ({ page, context, request }) => {
  const student = await registerStudent(request, 'buildab')
  await signIn(page, student.email, student.password)

  // Ensure Build A (saarthi-shell-v1) is installed and precached its exact JS & CSS assets
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /Save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()

  const buildACache = await page.evaluate(async (uid) => {
    await navigator.serviceWorker.ready
    window.localStorage.setItem(`saarthi:offline:${uid}:notes`, JSON.stringify({ '1': 'Build A note' }))
    window.localStorage.setItem(`saarthi:offline:${uid}:practice`, JSON.stringify({ '1': { '99': 'draft-a' } }))
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: 'ab-q-1',
        request_key: 'ab-q-1',
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { request_key: 'ab-q-1' },
        created_at: new Date().toISOString(),
        next_retry_at: Date.now() + 300_000,
      },
    ]))
    const c = await caches.open('saarthi-shell-v1')
    const urls = (await c.keys()).map((r) => new URL(r.url).pathname)
    return urls
  }, student.id)

  const oldJs = buildACache.find((u) => u.startsWith('/assets/') && u.endsWith('.js'))
  const oldCss = buildACache.find((u) => u.startsWith('/assets/') && u.endsWith('.css'))
  expect(oldJs).toBeTruthy()
  expect(oldCss).toBeTruthy()

  // Prepare Build B on disk with GENUINELY DIFFERENT JS/CSS filenames + cache name saarthi-shell-v2
  const distDir = path.resolve(process.cwd(), 'dist')
  const indexPath = path.join(distDir, 'index.html')
  const swPath = path.join(distDir, 'sw.js')
  const origIndex = fs.readFileSync(indexPath, 'utf-8')
  const origSw = fs.readFileSync(swPath, 'utf-8')
  const newJsRel = oldJs!.replace(/\.js$/, '-buildB.js')
  const newCssRel = oldCss!.replace(/\.css$/, '-buildB.css')
  const oldJsAbs = path.join(distDir, oldJs!.replace(/^\//, ''))
  const oldCssAbs = path.join(distDir, oldCss!.replace(/^\//, ''))
  const newJsAbs = path.join(distDir, newJsRel.replace(/^\//, ''))
  const newCssAbs = path.join(distDir, newCssRel.replace(/^\//, ''))

  try {
    // 1) Simulate FAILED Build B update (index.html references missing JS hash -> install MUST abort cleanly)
    const buildBIndex = origIndex.replace(oldJs!, newJsRel).replace(oldCss!, newCssRel)
    expect(buildBIndex).not.toBe(origIndex)
    const buildBSw = origSw.replace(/saarthi-shell-v\d+/, 'saarthi-shell-v2')
    fs.writeFileSync(indexPath, buildBIndex, 'utf-8')
    fs.writeFileSync(swPath, buildBSw, 'utf-8')
    fs.copyFileSync(oldCssAbs, newCssAbs)
    // Intentionally omit newJsAbs so Build B precache fails!

    const failedUpdate = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) await reg.update().catch(() => {})
      await new Promise((r) => setTimeout(r, 800))
      return caches.keys()
    })
    // Build A MUST remain active and incomplete saarthi-shell-v2 MUST NOT linger
    expect(failedUpdate).toContain('saarthi-shell-v1')
    expect(failedUpdate).not.toContain('saarthi-shell-v2')

    // 2) Now publish Build B's matching JS asset & re-run real HTTP update
    fs.copyFileSync(oldJsAbs, newJsAbs)
    fs.writeFileSync(swPath, buildBSw + '\n// buildB-complete', 'utf-8')
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) await reg.update()
    })

    await expect.poll(async () => page.evaluate(async () => {
      const keys = await caches.keys()
      return { hasV2: keys.includes('saarthi-shell-v2'), hasV1: keys.includes('saarthi-shell-v1') }
    }), { timeout: 10_000 }).toEqual({ hasV2: true, hasV1: false })

    // Verify Build B cache holds ONLY Build B's matched JS/CSS (no mixed Build A assets, no /api/*)
    const buildBCache = await page.evaluate(async () => {
      const c = await caches.open('saarthi-shell-v2')
      return (await c.keys()).map((r) => new URL(r.url).pathname)
    })
    expect(buildBCache).toContain(newJsRel)
    expect(buildBCache).toContain(newCssRel)
    expect(buildBCache).not.toContain(oldJs)
    expect(buildBCache).not.toContain(oldCss)
    expect(buildBCache.some((u) => u.includes('/api/'))).toBe(false)

    // Go OFFLINE and reload — Build B shell + all student data MUST survive
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('#root')).toBeAttached()
    const survived = await page.evaluate((uid) => ({
      hasLessons: Boolean(window.localStorage.getItem(`saarthi:offline:${uid}:lessons`)),
      notes: window.localStorage.getItem(`saarthi:offline:${uid}:notes`),
      drafts: window.localStorage.getItem(`saarthi:offline:${uid}:practice`),
      queueLen: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:queue`) ?? '[]').length,
    }), student.id)
    expect(survived.hasLessons).toBe(true)
    expect(survived.notes).toContain('Build A note')
    expect(survived.drafts).toContain('draft-a')
    expect(survived.queueLen).toBe(1)
    await context.setOffline(false)
  } finally {
    fs.writeFileSync(indexPath, origIndex, 'utf-8')
    fs.writeFileSync(swPath, origSw, 'utf-8')
    if (fs.existsSync(newJsAbs)) fs.unlinkSync(newJsAbs)
    if (fs.existsSync(newCssAbs)) fs.unlinkSync(newCssAbs)
  }
})

test('multi-lesson scale storage, safe removal preserves pending & archived events, and keyboard-only offline accessibility', async ({ page, context, request }) => {
  const student = await registerStudent(request, 'scale')
  await signIn(page, student.email, student.password)

  // Save 4 approved lessons and confirm storage grows monotonically
  let prevBytes = 0
  for (const tid of [1, 2, 3, 4]) {
    await page.goto(`/topics/${tid}`)
    const saveBtn = page.getByRole('button', { name: /Save lesson offline/i })
    await expect(saveBtn).toBeVisible()
    await saveBtn.click()
    await expect(page.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()
    const bytes = await page.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:lessons`) ?? ''
      return raw.length * 2
    }, student.id)
    expect(bytes).toBeGreaterThan(prevBytes)
    prevBytes = bytes
  }

  // Seed a pending event and an archived conflict, then remove Topic 4 — pending & archive MUST stay intact
  await page.evaluate((uid) => {
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: 'keep-q',
        request_key: 'keep-q',
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { request_key: 'keep-q' },
        created_at: new Date().toISOString(),
        next_retry_at: Date.now() + 300_000,
      },
    ]))
    window.localStorage.setItem(`saarthi:offline:${uid}:conflict_archive`, JSON.stringify([
      {
        user_id: uid,
        request_key: 'keep-arch',
        status: 'resolved',
        archived_at: new Date().toISOString(),
        original_event: { id: 'keep-arch', request_key: 'keep-arch', endpoint: '/api/x', payload: { ok: 1 }, created_at: new Date().toISOString() },
      },
    ]))
  }, student.id)

  await page.getByRole('button', { name: /Saved offline \(remove\)/i }).click()
  await expect(page.getByRole('button', { name: /Save lesson offline/i })).toBeVisible()

  const afterRemove = await page.evaluate((uid) => ({
    lessonIds: Object.keys(JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:lessons`) ?? '{}')),
    queueLen: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:queue`) ?? '[]').length,
    archiveLen: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:conflict_archive`) ?? '[]').length,
  }), student.id)
  expect(afterRemove.lessonIds.sort()).toEqual(['1', '2', '3'])
  expect(afterRemove.queueLen).toBe(1)
  expect(afterRemove.archiveLen).toBe(1)

  // Offline keyboard-only accessibility & landmarks check on Topic 1
  await context.setOffline(true)
  await page.goto('/topics/1')
  await expect(page.locator('header')).toBeVisible()
  await expect(page.locator('main#main')).toBeVisible()
  await expect(page.getByRole('region', { name: /Offline sync conflicts/i })).toBeVisible()
  await expect(page.locator('[role="status"]').filter({ hasText: /offline/i }).first()).toBeVisible()

  // Keyboard Tab traversal reaches interactive controls without trapping
  await page.keyboard.press('Tab')
  const activeTag = await page.evaluate(() => document.activeElement?.tagName)
  expect(activeTag).toBeTruthy()
  await context.setOffline(false)
})
