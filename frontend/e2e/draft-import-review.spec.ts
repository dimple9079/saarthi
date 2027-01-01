import { test, expect } from '@playwright/test'

/**
 * Browser verification of DraftImportPanel inside the real authenticated /review workflow.
 *
 * DATABASE SAFETY BOUNDARY:
 * Intercepts POST /api/review/import-draft via page.route() so ZERO rows are written
 * to the live PostgreSQL 18 database. Backend DB persistence/idempotency/RBAC are
 * separately verified against SQLite in-memory in backend/tests/test_authoring_pipeline.py.
 */

const REVIEWER = { email: 'demo.reviewer@saarthi.app', password: 'saarthi-demo-2026' }
const STUDENT = { email: 'demo.student@saarthi.app', password: 'saarthi-demo-2026' }
const HDR = { 'X-Requested-With': 'saarthi' }

const VALID_PKG = JSON.stringify({
  subject: 'physics',
  class_level: 11,
  chapter_title: 'Laws of Motion',
  provenance: 'SAARTHI internal draft package awaiting independent review.',
  status: 'draft',
  topics: [{
    slug: 'newtons-three-laws-and-inertia',
    order: 1,
    title: "Newton's three laws of motion and inertia",
    status: 'draft',
    sources: ['Draft syllabus scope'],
    summary: 'Overview of inertia, F=ma, and action-reaction pairs.',
    learning_objectives: ['State Newton three laws.'],
  }],
  questions: [],
})

test('student cannot access /review or DraftImportPanel', async ({ page }) => {
  await page.request.post('/api/auth/login', { data: STUDENT, headers: HDR })
  await page.goto('/review')
  await expect(page.getByText(/only for reviewer accounts/i)).toBeVisible()
  await expect(page.getByRole('region', { name: /Import draft chapter package/i })).toHaveCount(0)
})

test('reviewer sees DraftImportPanel, blocks invalid/self-approved JSON, handles API success & failure without live DB writes', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  const page = await context.newPage()
  try {
    let apiHits = 0
    let mode: 'ok' | 'fail' = 'ok'
    await page.route('**/api/review/import-draft', async (route) => {
      apiHits += 1
      if (mode === 'fail') {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Package validation failed on server.' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          imported: true,
          chapter_id: 4,
          chapter_title: 'Laws of Motion',
          status: 'draft',
          topics_created: 1,
          topics_skipped: 0,
          questions_created: 0,
          questions_skipped: 0,
        }),
      })
    })

    await page.request.post('/api/auth/login', { data: REVIEWER, headers: HDR })
    await page.goto('/review')
    await expect(page.getByRole('heading', { level: 1, name: 'Content review' })).toBeVisible()

    // Open an existing topic review page where DraftImportPanel is mounted
    await page.getByRole('link', { name: /population attributes and growth curves/i }).click()
    const importRegion = page.getByRole('region', { name: /Import draft chapter package/i })
    await expect(importRegion).toBeVisible()

    const input = importRegion.getByLabel(/ChapterDraftPackage JSON/i)
    const submit = importRegion.getByRole('button', { name: /Validate & import as draft/i })

    // 1. Invalid JSON rejected client-side (zero API hits)
    await input.fill('{invalid')
    await submit.click()
    await expect(importRegion.getByRole('alert')).toContainText(/could not be parsed/i)
    expect(apiHits).toBe(0)

    // 2. Self-approval rejected client-side (zero API hits)
    await input.fill(JSON.stringify({ ...JSON.parse(VALID_PKG), status: 'approved' }))
    await submit.click()
    await expect(importRegion.getByRole('alert')).toContainText(/cannot specify status="approved"/i)
    expect(apiHits).toBe(0)

    // 3. Valid package -> mocked 200 contract response (zero live PG writes)
    mode = 'ok'
    await input.fill(VALID_PKG)
    await submit.click()
    await expect(importRegion.getByRole('status')).toContainText(/Laws of Motion.*status:\s*draft.*1 topic\(s\) created/i)
    expect(apiHits).toBe(1)

    // 4. API failure -> explicit alert, never success
    mode = 'fail'
    await submit.click()
    await expect(importRegion.getByRole('alert')).toContainText(/validation failed/i)
    await expect(importRegion.getByRole('status')).toHaveCount(0)
    expect(apiHits).toBe(2)
  } finally {
    await context.close()
  }
})
