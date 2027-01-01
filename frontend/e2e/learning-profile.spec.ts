import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('LearningProfilePanel shows distinct student profiles on /topics/1/ask with zero cross-student leakage and respects manual override', async ({ page, request }) => {
  const ts = Date.now()
  const emailA = `m81.a.${ts}@saarthi.app`
  const emailB = `m81.b.${ts}@saarthi.app`

  // Register Student A and create 2 real wrong practice answers via API
  const regA = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailA, password: 'Password123!', display_name: 'M81 A', class_level: 11 },
  })
  expect(regA.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(emailA)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  const qRes = await page.request.post('/api/ai-teacher/teach/question', {
    headers: HDR,
    data: { topic_id: 1 },
  })
  expect(qRes.status()).toBe(200)
  const qid = (await qRes.json()).question_id as number

  for (let i = 0; i < 2; i++) {
    const ev = await page.request.post('/api/ai-teacher/teach/evaluate', {
      headers: { ...HDR, 'Idempotency-Key': `m81-ev-${ts}-${i}` },
      data: { question_id: qid, response: 'wrong-val', request_key: `m81-ev-${ts}-${i}` },
    })
    expect(ev.status()).toBe(200)
  }

  await page.goto('/topics/1/ask')
  const panelA = page.getByRole('region', { name: /Your Learning Profile/i })
  await expect(panelA).toBeVisible()
  await expect(panelA).toContainText(/Developing/i)
  await expect(panelA).toContainText(/detailed/i)

  // Manual explanation-style override remains selectable
  const styleSelect = page.getByLabel(/Explanation style/i)
  await styleSelect.selectOption('analogy')
  await expect(styleSelect).toHaveValue('analogy')

  // Sign out Student A, sign in fresh Student B (zero evidence)
  await page.getByRole('button', { name: /^Sign out$/i }).click()
  await expect(page).toHaveURL('/login')

  const regB = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailB, password: 'Password123!', display_name: 'M81 B', class_level: 11 },
  })
  expect(regB.status()).toBe(201)

  await page.getByLabel('Email').fill(emailB)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/topics/1/ask')
  const panelB = page.getByRole('region', { name: /Your Learning Profile/i })
  await expect(panelB).toBeVisible()
  await expect(panelB).toContainText(/Insufficient evidence/i)
  await expect(panelB).toContainText(/simple/i)
  await expect(panelB).toContainText(/No suspected misconceptions yet/i)
  await expect(panelB).not.toContainText(/Developing/i)
})
