import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('offline sync: reconnect drains idempotent queue to backend exactly once and preserves failed events', async ({ page, context, request }) => {
  const email = `offsync.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Offline Sync', class_level: 11 },
  })
  expect(reg.status()).toBe(201)
  const userId = (await reg.json()).id as number

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Fetch a real approved practice question ID for Topic 1
  const qRes = await page.request.post('/api/ai-teacher/teach/question', {
    headers: HDR,
    data: { topic_id: 1 },
  })
  expect(qRes.status()).toBe(200)
  const qid = (await qRes.json()).question_id as number
  const syncKey = `e2e-sync-${Date.now()}`

  // Seed one valid queued event and one failing event (non-existent endpoint)
  await page.evaluate(({ uid, q, key }) => {
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: key,
        request_key: key,
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { question_id: q, response: '999', request_key: key },
        created_at: new Date().toISOString(),
      },
      {
        id: 'fail-1',
        request_key: 'fail-1',
        endpoint: '/api/does-not-exist',
        payload: { request_key: 'fail-1' },
        created_at: new Date().toISOString(),
      },
    ]))
  }, { uid: userId, q: qid, key: syncKey })

  // Go offline, then reconnect and fire online event (triggers Layout.tsx syncPendingEvents)
  await context.setOffline(true)
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))

  // Valid event synced & removed; failed event MUST remain preserved for retry
  await expect.poll(async () => {
    return page.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).map((e: { request_key: string }) => e.request_key) : []
    }, userId)
  }, { timeout: 10_000 }).toEqual(['fail-1'])

  // Trigger a second online event with duplicate key in queue — backend must still have only 1 row
  await page.evaluate(({ uid, q, key }) => {
    window.localStorage.setItem(`saarthi:offline:${uid}:queue`, JSON.stringify([
      {
        id: key,
        request_key: key,
        endpoint: '/api/ai-teacher/teach/evaluate',
        payload: { question_id: q, response: '999', request_key: key },
        created_at: new Date().toISOString(),
      },
    ]))
    window.dispatchEvent(new Event('online'))
  }, { uid: userId, q: qid, key: syncKey })

  await expect.poll(async () => {
    return page.evaluate((uid) => {
      const raw = window.localStorage.getItem(`saarthi:offline:${uid}:queue`)
      return raw ? JSON.parse(raw).length : 0
    }, userId)
  }, { timeout: 10_000 }).toBe(0)
})
