import { test, expect } from '@playwright/test'

const HDR = { 'X-Requested-With': 'saarthi' }

test('Diagnostic quiz connects Check my understanding to persisted DiagnosticEvent lifecycle with reload recovery and student isolation', async ({ page, request }) => {
  const ts = Date.now()
  const emailA = `m823.a.${ts}@saarthi.app`
  const emailB = `m823.b.${ts}@saarthi.app`

  // 1. Register Student A and seed evidence-backed suspected conceptual_misunderstanding on Topic 1
  const regA = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailA, password: 'Password123!', display_name: 'M823 A', class_level: 11 },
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
  const qData = await qRes.json() as { question_id: number; qtype: string; options?: { id: string; text: string }[] | null }

  for (let i = 0; i < 2; i++) {
    const ev = await page.request.post('/api/ai-teacher/teach/evaluate', {
      headers: { ...HDR, 'Idempotency-Key': `m823-p-${ts}-${i}` },
      data: { question_id: qData.question_id, response: 'wrong-val', request_key: `m823-p-${ts}-${i}` },
    })
    expect(ev.status()).toBe(200)

    const st = await page.request.post('/api/stem/solve', {
      headers: HDR,
      data: {
        problem_type: 'physics_kinematics',
        u: 0,
        a: 2,
        t: 5,
        topic_id: 1,
        request_key: `m823-s-${ts}-${i}`,
      },
    })
    expect(st.status()).toBe(200)
    const stJson = await st.json() as { interaction_id: number }
    const att = await page.request.post(`/api/stem/${stJson.interaction_id}/attempt`, {
      headers: HDR,
      data: { answer: '999' },
    })
    expect(att.status()).toBe(200)
  }

  // 2. Open Ask Teacher and verify suspected misconception card
  await page.goto('/topics/1/ask')
  const panel = page.getByRole('region', { name: /Your Learning Profile/i })
  await expect(panel).toBeVisible()
  await expect(panel).toContainText(/Conceptual misunderstanding/i)
  await expect(panel).toContainText(/Suspected/i)

  // 3. Click Check my understanding to start category-bound diagnostic check
  await panel.getByRole('button', { name: /Check my understanding/i }).click()
  const quizSection = page.getByRole('region', { name: /Interactive teaching check/i })
  await expect(quizSection).toContainText(/Diagnostic check:/i)
  await expect(quizSection).toContainText(/conceptual misunderstanding/i)

  // Select/type a wrong draft answer
  await expect(quizSection.getByRole('radio').first().or(quizSection.getByLabel(/Your answer/i))).toBeVisible()
  const wrongChoice = quizSection.getByRole('radio').last()
  const hasRadio = (await wrongChoice.count()) > 0
  if (hasRadio) {
    await wrongChoice.check()
  } else {
    await quizSection.getByLabel(/Your answer/i).fill('wrong-diag-1')
  }

  // 4. Reload mid-session and confirm unfinished diagnostic question & draft are restored
  await page.reload()
  const quizAfterReload = page.getByRole('region', { name: /Interactive teaching check/i })
  await expect(quizAfterReload).toContainText(/Diagnostic check:/i)
  if (hasRadio) {
    await expect(quizAfterReload.getByRole('radio').last()).toBeChecked()
  } else {
    await expect(quizAfterReload.getByLabel(/Your answer/i)).toHaveValue('wrong-diag-1')
  }

  // 5. Submit through actual UI -> deterministic evaluation -> diagnostic_pending
  await quizAfterReload.getByRole('button', { name: /Check answer/i }).click()
  await expect(quizAfterReload).toContainText(/Diagnosis updated from suspected to (diagnostic pending|rejected)/i)

  // 6. Verify persisted DiagnosticEvent history via API
  const hist1 = await page.request.get('/api/ai-teacher/diagnose/1/history')
  expect(hist1.status()).toBe(200)
  const events1 = await hist1.json() as Array<{ event_kind: string; new_status: string }>
  expect(events1.length).toBeGreaterThanOrEqual(1)
  expect(events1[0].event_kind).toBe('attempt')
  const firstStatus = events1[0].new_status

  // 7. Reload and verify persisted diagnosis status and evidence count in LearningProfilePanel
  await page.reload()
  const panelAfter = page.getByRole('region', { name: /Your Learning Profile/i })
  await expect(panelAfter).toContainText(/diagnostic_events=1/i)
  if (firstStatus === 'diagnostic_pending') {
    await expect(panelAfter).toContainText(/Diagnostic pending/i)
    // 8. Corrective teaching strategy selection
    await panelAfter.getByRole('button', { name: /Use alternative explanation/i }).click()
    await expect(page.getByLabel(/Explanation style/i)).toHaveValue('alternative')

    // 9. Follow-up diagnostic submission -> updates history count to 2
    await panelAfter.getByRole('button', { name: /Check my understanding/i }).click()
    const quiz2 = page.getByRole('region', { name: /Interactive teaching check/i })
    await expect(quiz2).toContainText(/Diagnostic check:/i)
    await expect(quiz2.getByRole('radio').first().or(quiz2.getByLabel(/Your answer/i))).toBeVisible()
    const r2 = quiz2.getByRole('radio').last()
    if ((await r2.count()) > 0) {
      await r2.check()
    } else {
      await quiz2.getByLabel(/Your answer/i).fill('wrong-diag-2')
    }
    await quiz2.getByRole('button', { name: /Check answer/i }).click()
    await expect(quiz2).toContainText(/Diagnosis updated from diagnostic pending to (confirmed|rejected)/i)

    const hist2 = await page.request.get('/api/ai-teacher/diagnose/1/history')
    expect((await hist2.json() as unknown[]).length).toBe(2)
  }

  // 10. Sign out and verify Student B cannot see Student A's diagnostic history
  await page.getByRole('button', { name: /sign out/i }).click()
  await expect(page).toHaveURL(/\/login/)

  const regB = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email: emailB, password: 'Password123!', display_name: 'M823 B', class_level: 11 },
  })
  expect(regB.status()).toBe(201)

  await page.getByLabel('Email').fill(emailB)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  const histB = await page.request.get('/api/ai-teacher/diagnose/1/history')
  expect(histB.status()).toBe(200)
  expect(await histB.json()).toEqual([])

  await page.goto('/topics/1/ask')
  const panelB = page.getByRole('region', { name: /Your Learning Profile/i })
  await expect(panelB).toContainText(/Insufficient evidence/i)
  await expect(panelB).toContainText(/No suspected misconceptions yet/i)
})
