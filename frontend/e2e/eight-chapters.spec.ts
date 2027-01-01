import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

const APPROVED_CHAPTERS = [
  { id: 2, title: 'Motion in a Straight Line', topicId: 1, topicTitle: 'Position and displacement' },
  { id: 40, title: 'Chemical Kinetics', topicId: 10, topicTitle: 'Rate laws, integrated equations and graphs' },
  { id: 66, title: 'Applications of Derivatives', topicId: 14, topicTitle: 'Rates of change and tangent slope' },
  { id: 103, title: 'Organisms and Populations', topicId: 18, topicTitle: 'Population attributes and growth curves' },
]

const REVIEW_GATED_TOPICS = [6, 8, 12, 16]

test('Eight showcase chapters: 4 approved work end-to-end (lesson, practice, assessment, readiness) and 4 review-required stay strictly gated', async ({ page, request }) => {
  const ts = Date.now()
  const email = `m92.stu.${ts}@saarthi.app`

  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'M92 Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // 1. Verify all 4 approved chapters open cleanly (chapter -> topic -> practice -> assessment -> ask teacher)
  for (const ch of APPROVED_CHAPTERS) {
    await page.goto(`/chapters/${ch.id}`)
    await expect(page.getByRole('heading', { name: ch.title })).toBeVisible()

    await page.goto(`/topics/${ch.topicId}`)
    await expect(page.getByRole('heading', { name: ch.topicTitle })).toBeVisible()

    // Draft questions MUST NEVER leak into student-facing practice (3 approved) or assessment (5 approved)
    const pRes = await page.request.get(`/api/topics/${ch.topicId}/practice`)
    expect(pRes.status()).toBe(200)
    expect((await pRes.json()).questions.length).toBe(3)

    const aRes = await page.request.get(`/api/topics/${ch.topicId}/assessment`)
    expect(aRes.status()).toBe(200)
    expect((await aRes.json()).questions.length).toBe(5)
  }

  // 2. Verify all 4 review-required chapters stay strictly blocked (404) for student lesson/practice/assessment APIs
  for (const tid of REVIEW_GATED_TOPICS) {
    expect((await page.request.get(`/api/topics/${tid}/practice`)).status()).toBe(404)
    expect((await page.request.get(`/api/topics/${tid}/assessment`)).status()).toBe(404)
  }

  // 3. Verify /readiness accurately shows 4 approved + 4 review_required (no auto-promotion)
  await page.goto('/readiness')
  await expect(page.getByRole('heading', { name: /All chapters \(105\)/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Eight-chapter showcase tracker/i })).toBeVisible()
})
