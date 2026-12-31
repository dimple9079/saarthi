import { test, expect, chromium } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const HDR = { 'X-Requested-With': 'saarthi' }

async function registerStudent(request: import('@playwright/test').APIRequestContext, tag: string) {
  const email = `offrec.${tag}.${Date.now()}.${Math.floor(Math.random() * 1000)}@saarthi.app`
  const res = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: `Recovery ${tag}`, class_level: 11 },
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

test('storage failure (simulated QuotaExceededError & unavailable storage) announces assertively and preserves prior lesson', async ({ page, request }) => {
  const student = await registerStudent(request, 'quota')
  await signIn(page, student.email, student.password)

  // Save Topic 1 normally first and confirm storage usage announcement
  await page.goto('/topics/1')
  const saveBtn = page.getByRole('button', { name: /Save lesson offline/i })
  await expect(saveBtn).toBeVisible()
  await saveBtn.click()
  await expect(page.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()

  const beforeLesson = await page.evaluate((uid) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${uid}:lessons`)
    return raw ? JSON.parse(raw) : null
  }, student.id)
  expect(beforeLesson?.['1']?.topic_title).toBeTruthy()
  await expect(page.locator('[aria-live="polite"], [role="status"]').filter({ hasText: /Total offline storage:\s*\d+\s*KB/i }).first()).toBeAttached()

  // Navigate to Topic 2 (another approved topic) and inject simulated QuotaExceededError
  await page.goto('/topics/2')
  const saveBtn2 = page.getByRole('button', { name: /Save lesson offline/i })
  await expect(saveBtn2).toBeVisible()

  await page.evaluate(() => {
    const orig = Storage.prototype.setItem
    ;(window as unknown as { __origSetItem?: typeof orig }).__origSetItem = orig
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.includes(':lessons')) {
        throw new DOMException('Simulated quota exceeded', 'QuotaExceededError')
      }
      return orig.call(this, key, value)
    }
  })

  await saveBtn2.click()
  await expect(
    page.locator('[aria-live="assertive"], [role="alert"]').filter({ hasText: /Device storage is full/i }).first(),
  ).toBeAttached()

  // Previously saved Topic 1 MUST remain intact
  const afterQuota = await page.evaluate((uid) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${uid}:lessons`)
    return raw ? JSON.parse(raw) : null
  }, student.id)
  expect(afterQuota?.['1']?.topic_title).toBe(beforeLesson['1'].topic_title)
  expect(afterQuota?.['2']).toBeUndefined()

  // Inject generic storage unavailable error (SecurityError)
  await page.evaluate(() => {
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.includes(':lessons')) {
        throw new Error('SecurityError: storage disabled')
      }
      const orig = (window as unknown as { __origSetItem?: typeof Storage.prototype.setItem }).__origSetItem
      return orig?.call(this, key, value)
    }
  })

  await saveBtn2.click()
  await expect(
    page.locator('[aria-live="assertive"], [role="alert"]').filter({ hasText: /Offline storage is unavailable/i }).first(),
  ).toBeAttached()

  // Restore setItem
  await page.evaluate(() => {
    const orig = (window as unknown as { __origSetItem?: typeof Storage.prototype.setItem }).__origSetItem
    if (orig) Storage.prototype.setItem = orig
  })
})

test('real HTTP 409 sync conflict stays queued, is inspectable, and resolves via UI without touching unrelated events', async ({ page, request }) => {
  const student = await registerStudent(request, 'conflict')
  await signIn(page, student.email, student.password)

  // Obtain an approved question and submit once so reusing the same request_key with a DIFFERENT answer returns real HTTP 409
  const qRes = await page.request.post('/api/ai-teacher/teach/question', {
    headers: HDR,
    data: { topic_id: 1 },
  })
  expect(qRes.status()).toBe(200)
  const qid = (await qRes.json()).question_id as number
  const conflictKey = `e2e-409-${Date.now()}`

  const first = await page.request.post('/api/ai-teacher/teach/evaluate', {
    headers: { ...HDR, 'Idempotency-Key': conflictKey },
    data: { question_id: qid, response: 'answer-one', request_key: conflictKey },
  })
  expect(first.status()).toBe(200)

  // Queue two conflict items (one to resolve/archive, one to test two-step discard) + one unrelated pending event
  const conflictKey2 = `${conflictKey}-discard`
  const first2 = await page.request.post('/api/ai-teacher/teach/evaluate', {
    headers: { ...HDR, 'Idempotency-Key': conflictKey2 },
    data: { question_id: qid, response: 'answer-three', request_key: conflictKey2 },
  })
  expect(first2.status()).toBe(200)

  await page.evaluate(({ uid, q, key, key2 }) => {
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: key,
        request_key: key,
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { question_id: q, response: 'answer-two-conflict', request_key: key },
        created_at: new Date().toISOString(),
      },
      {
        id: key2,
        request_key: key2,
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { question_id: q, response: 'answer-four-conflict', request_key: key2 },
        created_at: new Date().toISOString(),
      },
      {
        id: 'unrelated-pending',
        request_key: 'unrelated-pending',
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { question_id: q, response: 'later', request_key: 'unrelated-pending' },
        created_at: new Date().toISOString(),
        attempts: 1,
        next_retry_at: Date.now() + 60_000,
      },
    ]))
    window.dispatchEvent(new Event('online'))
  }, { uid: student.id, q: qid, key: conflictKey, key2: conflictKey2 })

  const region = page.getByRole('region', { name: /Offline sync conflicts/i })
  await expect(region).toBeVisible({ timeout: 10_000 })
  await expect(region).toContainText(/Conflict \(HTTP 409\)/i)
  await expect(region).toContainText(conflictKey)
  await expect(region).toContainText(/1 pending/i)
  await expect(region).toContainText(/2 conflict\/stopped/i)

  // Confirm conflict flag is persisted in queue alongside unrelated event
  const queuedBefore = await page.evaluate((uid) => {
    const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
    return raw ? JSON.parse(raw) as { request_key: string; conflict?: boolean }[] : []
  }, student.id)
  expect(queuedBefore.find((e) => e.request_key === conflictKey)?.conflict).toBe(true)
  expect(queuedBefore.some((e) => e.request_key === 'unrelated-pending')).toBe(true)

  // 1) Resolve (archive) the first conflict via UI — must preserve full original event in archive
  const row1 = region.locator('li', { hasText: conflictKey }).first()
  await row1.getByRole('button', { name: /Resolve \(archive\)/i }).click()

  // 2) Two-step Discard on the second conflict: Cancel keeps it active, Confirm discard archives as 'discarded'
  const row2 = region.locator('li', { hasText: conflictKey2 }).first()
  await row2.getByRole('button', { name: /^Discard$/i }).click()
  await row2.getByRole('button', { name: /^Cancel$/i }).click()
  await expect(row2).toBeVisible()
  await row2.getByRole('button', { name: /^Discard$/i }).click()
  await row2.getByRole('button', { name: /Confirm discard/i }).click()

  await expect(region).toContainText(/1 resolved/i)
  await expect(region).toContainText(/1 discarded/i)

  // Expand archived conflict details and verify original payload & never-resubmitted copy
  await region.locator('summary').click()
  await expect(region).toContainText('answer-two-conflict')
  await expect(region).toContainText('answer-four-conflict')
  await expect(region).toContainText(/never resubmitted automatically/i)

  // Only unrelated-pending remains in the active sync queue
  const afterState = await page.evaluate((uid) => ({
    queue: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:queue`) ?? '[]') as { request_key: string }[],
    archive: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:conflict_archive`) ?? '[]') as {
      request_key: string
      status: string
      user_id: number
      original_event: { payload: { response?: string }; last_error?: string }
    }[],
  }), student.id)
  expect(afterState.queue.map((e) => e.request_key)).toEqual(['unrelated-pending'])
  expect(afterState.archive.find((a) => a.request_key === conflictKey)?.status).toBe('resolved')
  expect(afterState.archive.find((a) => a.request_key === conflictKey)?.original_event.payload.response).toBe('answer-two-conflict')
  expect(afterState.archive.find((a) => a.request_key === conflictKey)?.user_id).toBe(student.id)
  expect(afterState.archive.find((a) => a.request_key === conflictKey2)?.status).toBe('discarded')

  // Firing online again must never re-enqueue or resubmit archived conflicts
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const queueAfterResync = await page.evaluate((uid) =>
    JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:queue`) ?? '[]').map((e: { request_key: string }) => e.request_key),
  student.id)
  expect(queueAfterResync).toEqual(['unrelated-pending'])
})

test('service worker cache-version update cleans obsolete cache without deleting student data or mixing assets', async ({ page, context, request }) => {
  const student = await registerStudent(request, 'swupd')
  await signIn(page, student.email, student.password)

  await page.goto('/topics/1')
  await page.getByRole('button', { name: /Save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()

  // Ensure SW v1 is active and seed a note + draft + pending event
  const initialSw = await page.evaluate(async (uid) => {
    await navigator.serviceWorker.ready
    window.localStorage.setItem(`saarthi:offline:${uid}:notes`, JSON.stringify({ '1': 'Keep my note' }))
    window.localStorage.setItem(`saarthi:offline:${uid}:practice`, JSON.stringify({ '1': { '10': 'draft-val' } }))
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: 'sw-q-1',
        request_key: 'sw-q-1',
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { request_key: 'sw-q-1' },
        created_at: new Date().toISOString(),
        next_retry_at: Date.now() + 300_000,
      },
    ]))
    return caches.keys()
  }, student.id)
  expect(initialSw.some((k) => k.startsWith('saarthi-shell-'))).toBe(true)

  // Perform a REAL HTTP Service Worker update by bumping frontend/dist/sw.js to saarthi-shell-v2 (restored in finally)
  const distSwPath = path.resolve(process.cwd(), 'dist', 'sw.js')
  const origSw = fs.readFileSync(distSwPath, 'utf-8')
  const swV2Text = origSw.replace(/saarthi-shell-v\d+/, 'saarthi-shell-v2')
  expect(swV2Text).toContain('saarthi-shell-v2')

  try {
    fs.writeFileSync(distSwPath, swV2Text, 'utf-8')

    // Trigger real browser SW update check against Uvicorn
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) await reg.update()
    })

    // Wait until SW v2 has both installed AND activated (cleaning obsolete saarthi-shell-v1)
    await expect.poll(async () => page.evaluate(async () => {
      const keys = await caches.keys()
      return { hasV2: keys.includes('saarthi-shell-v2'), hasV1: keys.includes('saarthi-shell-v1') }
    }), { timeout: 10_000 }).toEqual({ hasV2: true, hasV1: false })

    // Go offline and verify obsolete v1 cache was cleaned, zero /api/* cached, and ALL student data survived
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('#root')).toBeAttached()

    const postUpdate = await page.evaluate(async (uid) => {
      const cacheNames = await caches.keys()
      const cachedUrls: string[] = []
      for (const n of cacheNames) {
        const c = await caches.open(n)
        for (const req of await c.keys()) cachedUrls.push(req.url)
      }
      return {
        cacheNames,
        hasApi: cachedUrls.some((u) => u.includes('/api/')),
        hasLessons: Boolean(window.localStorage.getItem(`saarthi:offline:${uid}:lessons`)),
        notes: window.localStorage.getItem(`saarthi:offline:${uid}:notes`),
        drafts: window.localStorage.getItem(`saarthi:offline:${uid}:practice`),
        queueLen: JSON.parse(window.localStorage.getItem(`saarthi:offline:${uid}:queue`) ?? '[]').length,
      }
    }, student.id)

    expect(postUpdate.cacheNames).toContain('saarthi-shell-v2')
    expect(postUpdate.cacheNames).not.toContain('saarthi-shell-v1')
    expect(postUpdate.hasApi).toBe(false)
    expect(postUpdate.hasLessons).toBe(true)
    expect(postUpdate.notes).toContain('Keep my note')
    expect(postUpdate.drafts).toContain('draft-val')
    expect(postUpdate.queueLen).toBe(1)

    await context.setOffline(false)
  } finally {
    fs.writeFileSync(distSwPath, origSw, 'utf-8')
  }
})

test('persistent Chromium restart preserves offline grant, cached lesson, and pending queue until reconnect', async ({ request }) => {
  const baseURL = process.env.SAARTHI_BASE_URL ?? 'http://127.0.0.1:8000'
  const student = await registerStudent(request, 'restart')
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saarthi-restart-'))

  try {
    // First browser session: sign in, save Topic 1, go offline, answer via OfflinePracticePanel
    const ctx1 = await chromium.launchPersistentContext(userDataDir, { headless: true })
    const page1 = ctx1.pages()[0] ?? await ctx1.newPage()
    await page1.goto(`${baseURL}/login`)
    await page1.getByLabel('Email').fill(student.email)
    await page1.getByLabel('Password').fill(student.password)
    await page1.getByRole('button', { name: /sign in/i }).click()
    await expect(page1).toHaveURL(`${baseURL}/`)

    await page1.evaluate(async () => { await navigator.serviceWorker.ready })
    await page1.goto(`${baseURL}/topics/1`)
    await page1.getByRole('button', { name: /Save lesson offline/i }).click()
    await expect(page1.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()

    // Go offline and reload to render cached lesson + OfflinePracticePanel
    await ctx1.setOffline(true)
    await page1.reload()
    await expect(page1.getByText(/Offline practice/i).first()).toBeVisible({ timeout: 10_000 })

    // Answer the first question in OfflinePracticePanel to create a genuine pending event
    const radio = page1.locator('input[type="radio"]').first()
    if (await radio.isVisible().catch(() => false)) {
      await radio.check()
    } else {
      await page1.locator('input[type="text"], input[type="number"]').first().fill('10')
    }
    await page1.getByRole('button', { name: /Check answer/i }).click()
    await expect(page1.getByText(/PROVISIONAL/i).first()).toBeVisible()

    const queueBeforeRestart = await page1.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).length : 0
    }, student.id)
    expect(queueBeforeRestart).toBeGreaterThanOrEqual(1)
    await ctx1.close()

    // Second browser session (full restart): open same profile while OFFLINE
    const ctx2 = await chromium.launchPersistentContext(userDataDir, { headless: true })
    await ctx2.setOffline(true)
    const page2 = ctx2.pages()[0] ?? await ctx2.newPage()
    await page2.goto(`${baseURL}/topics/1`)

    // OfflineGrant + cached lesson + queue MUST survive restart
    await expect(page2.getByText(/PROVISIONAL|Offline practice|Saved copy/i).first()).toBeVisible({ timeout: 10_000 })
    const queueAfterRestart = await page2.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).length : 0
    }, student.id)
    expect(queueAfterRestart).toBe(queueBeforeRestart)

    // Reconnect and verify queue drains after server authentication
    await ctx2.setOffline(false)
    await page2.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect.poll(async () => page2.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).length : 0
    }, student.id), { timeout: 10_000 }).toBe(0)

    await ctx2.close()
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true })
  }
})

test('account isolation keeps lessons, notes, bookmarks, grants, and queues separated across two students', async ({ page, request }) => {
  const a = await registerStudent(request, 'isoA')
  const b = await registerStudent(request, 'isoB')

  await signIn(page, a.email, a.password)
  await page.goto('/topics/1')
  await page.getByRole('button', { name: /Save lesson offline/i }).click()
  await expect(page.getByRole('button', { name: /Saved offline \(remove\)/i })).toBeVisible()

  // Seed Student A note, bookmark, queue + Student B namespace data in same browser
  await page.evaluate(({ idA, idB }) => {
    window.localStorage.setItem(`saarthi:offline:${idA}:notes`, JSON.stringify({ '1': 'Student A secret note' }))
    window.localStorage.setItem(`saarthi:offline:${idA}:bookmarks`, JSON.stringify([1]))
    window.localStorage.setItem(`saarthi:offline:${idA}:queue`, JSON.stringify([{ id: 'qa', request_key: 'qa', endpoint: '/api/x', payload: {}, created_at: new Date().toISOString() }]))
    window.localStorage.setItem(`saarthi:offline:${idA}:conflict_archive`, JSON.stringify([{ user_id: idA, request_key: 'ca', status: 'resolved', archived_at: new Date().toISOString(), original_event: { id: 'ca', request_key: 'ca', endpoint: '/api/x', payload: {}, created_at: new Date().toISOString() } }]))

    window.localStorage.setItem(`saarthi:offline:${idB}:lessons`, JSON.stringify({ '1': { topic_id: 1, topic_title: 'Student B copy' } }))
    window.localStorage.setItem(`saarthi:offline:${idB}:notes`, JSON.stringify({ '1': 'Student B private note' }))
    window.localStorage.setItem(`saarthi:offline:${idB}:bookmarks`, JSON.stringify([2]))
    window.localStorage.setItem(`saarthi:offline:${idB}:queue`, JSON.stringify([{ id: 'qb', request_key: 'qb', endpoint: '/api/y', payload: {}, created_at: new Date().toISOString() }]))
    window.localStorage.setItem(`saarthi:offline:${idB}:conflict_archive`, JSON.stringify([{ user_id: idB, request_key: 'cb', status: 'resolved', archived_at: new Date().toISOString(), original_event: { id: 'cb', request_key: 'cb', endpoint: '/api/y', payload: {}, created_at: new Date().toISOString() } }]))
  }, { idA: a.id, idB: b.id })

  // Sign out Student A: must clear A's keys + grant, and MUST NOT delete Student B's keys
  await page.getByRole('button', { name: /^Sign out$/i }).click()
  await expect(page).toHaveURL('/login')

  const afterLogoutA = await page.evaluate(({ idA, idB }) => ({
    aLessons: window.localStorage.getItem(`saarthi:offline:${idA}:lessons`),
    aNotes: window.localStorage.getItem(`saarthi:offline:${idA}:notes`),
    aBookmarks: window.localStorage.getItem(`saarthi:offline:${idA}:bookmarks`),
    aQueue: window.localStorage.getItem(`saarthi:offline:${idA}:queue`),
    aArchive: window.localStorage.getItem(`saarthi:offline:${idA}:conflict_archive`),
    grant: window.localStorage.getItem('saarthi:offline:grant'),
    bLessons: window.localStorage.getItem(`saarthi:offline:${idB}:lessons`),
    bNotes: window.localStorage.getItem(`saarthi:offline:${idB}:notes`),
    bBookmarks: window.localStorage.getItem(`saarthi:offline:${idB}:bookmarks`),
    bQueue: window.localStorage.getItem(`saarthi:offline:${idB}:queue`),
    bArchive: window.localStorage.getItem(`saarthi:offline:${idB}:conflict_archive`),
  }), { idA: a.id, idB: b.id })

  expect(afterLogoutA.aLessons).toBeNull()
  expect(afterLogoutA.aNotes).toBeNull()
  expect(afterLogoutA.aBookmarks).toBeNull()
  expect(afterLogoutA.aQueue).toBeNull()
  expect(afterLogoutA.aArchive).toBeNull()
  expect(afterLogoutA.grant).toBeNull()
  expect(afterLogoutA.bLessons).toContain('Student B copy')
  expect(afterLogoutA.bNotes).toContain('Student B private note')
  expect(afterLogoutA.bBookmarks).toBe('[2]')
  expect(afterLogoutA.bQueue).toContain('qb')
  expect(afterLogoutA.bArchive).toContain('cb')

  // Sign in Student B and verify grant belongs to B and A's data is not visible
  await signIn(page, b.email, b.password)
  const grantB = await page.evaluate(() => JSON.parse(window.localStorage.getItem('saarthi:offline:grant') ?? 'null'))
  expect(grantB?.user_id).toBe(b.id)
})
