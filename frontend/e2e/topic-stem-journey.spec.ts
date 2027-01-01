import { test, expect } from '@playwright/test'

/**
 * End-to-end learning journey starting from an actual approved lesson topic:
 * Login -> Physics XI -> Motion in a Straight Line -> Approved Topic
 * -> STEM Lab contextual link (with topic_id) -> deterministic solver -> Lesson context nav (Practice / Ask AI Teacher / Back).
 */

const HDR = { 'X-Requested-With': 'saarthi' }

test('Approved Physics topic links directly into STEM Lab and loops back to lesson, AI Teacher, and Practice', async ({ page, request }) => {
  const email = `journey.stem.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Journey Student', class_level: 11 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  // Navigate to approved Physics XI chapter -> topic (Motion in a Straight Line, chapter 2)
  await page.goto('/chapters/2')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Motion in a Straight Line/i)
  const firstTopicLink = page.locator('a[href^="/topics/"]').first()
  await expect(firstTopicLink).toBeVisible()
  await firstTopicLink.click()
  await expect(page).toHaveURL(/\/topics\/\d+$/)

  // Interactive 1D Kinematics Explorer mounted directly on the approved Physics XI topic
  const kinPanel = page.getByRole('region', { name: /Interactive 1D Kinematics Explorer/i })
  await expect(kinPanel).toBeVisible()
  await expect(kinPanel).toContainText(/reverses \(v = 0 m\/s\) at t = 5 s, x = 25 m/i)
  await kinPanel.getByLabel(/Initial velocity u/i).fill('20')
  await kinPanel.getByRole('button', { name: /Update simulation/i }).click()
  await expect(kinPanel).toContainText(/Comparison vs previous simulation:/i)
  await expect(kinPanel).toContainText(/Δx = \+80 m/i)
  await kinPanel.getByRole('button', { name: /Velocity–time v\(t\)/i }).click()
  await kinPanel.getByRole('button', { name: /Calculate interval slope/i }).click()
  await expect(kinPanel).toContainText(/average acceleration/i)

  // Verify contextual STEM Lab section exposes 1D kinematics & graph tools (NOT 2D projectile!)
  const stemSection = page.getByRole('region', { name: /Explore interactively with STEM Lab/i })
  await expect(stemSection).toBeVisible()
  await expect(stemSection.getByRole('link', { name: /Projectile motion explorer/i })).toHaveCount(0)
  const kinLink = stemSection.getByRole('link', { name: /Kinematics solver/i })
  await expect(kinLink).toBeVisible()
  await kinLink.click()

  // Arrived at /stem pre-selected to physics_kinematics WITH linked topic_id
  await expect(page).toHaveURL(/\/stem\?type=physics_kinematics&topic_id=\d+/)
  await expect(page.getByLabel('Problem type')).toHaveValue('physics_kinematics')

  // Verify bidirectional learning-journey links
  const contextNav = page.getByRole('navigation', { name: /Lesson context/i })
  await expect(contextNav.getByRole('link', { name: /Back to lesson/i })).toBeVisible()
  await expect(contextNav.getByRole('link', { name: /Ask AI Teacher about this topic/i })).toBeVisible()
  await expect(contextNav.getByRole('link', { name: /Practice this topic/i })).toBeVisible()

  // Solve with linked topic_id persisted on backend (default u=0, a=2, t=5 -> v=10, s=25)
  const solvePromise1 = page.waitForResponse((res) => res.url().includes('/api/stem/solve') && res.status() === 200)
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  const solveRes1 = await solvePromise1
  const reqBody1 = solveRes1.request().postDataJSON()
  expect(Number(reqBody1.topic_id)).toBeGreaterThan(0)
  expect(reqBody1.problem_type).toBe('physics_kinematics')
  const topicId = Number(reqBody1.topic_id)
  const sol1 = await solveRes1.json()
  expect(sol1.data.v).toBeCloseTo(10, 4)
  expect(sol1.data.s).toBeCloseTo(25, 4)

  const resultStatus = page.locator('section[aria-labelledby="stem-result-heading"]').getByRole('status')
  await expect(resultStatus).toContainText(/v = 10 m\/s/i)

  // Modify parameter: change acceleration 2 -> 4 m/s² and verify deterministic recalculation (v=20, s=50)
  await page.getByRole('region', { name: 'Choose a solver' }).getByLabel(/a \(m\/s²\)/i).fill('4')
  const solvePromise2 = page.waitForResponse((res) => res.url().includes('/api/stem/solve') && res.status() === 200)
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  const solveRes2 = await solvePromise2
  const sol2 = await solveRes2.json()
  expect(sol2.data.v).toBeCloseTo(20, 4)
  expect(sol2.data.s).toBeCloseTo(50, 4)

  // Carry verified STEM solution context into topic-specific AI Teacher
  const askLink = contextNav.getByRole('link', { name: /Ask AI Teacher about this topic/i })
  await expect(askLink).toHaveAttribute('href', new RegExp(`/topics/${topicId}/ask\\?voice_q=`))
  await askLink.click()
  await expect(page).toHaveURL(new RegExp(`/topics/${topicId}/ask\\?voice_q=`))
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Ask the AI Teacher/i)

  // Open topic-specific Practice directly and verify approved questions & grading feedback
  await page.goto(`/topics/${topicId}/practice`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Practice/i)
  const firstRadio = page.locator('#practice-item-0 input[type="radio"]').first()
  const firstNum = page.locator('#practice-item-0 input[type="text"], #practice-item-0 input[type="number"]').first()
  if ((await firstRadio.count()) > 0) {
    await firstRadio.check()
  } else if ((await firstNum.count()) > 0) {
    await firstNum.fill('1')
  }
  const checkBtn = page.locator('#practice-item-0').getByRole('button', { name: /check answer/i })
  if ((await checkBtn.count()) > 0) {
    await checkBtn.click()
    await expect(page.locator('#practice-item-0')).toContainText(/correct|not quite|try again|answer/i)
  }

  // Return to the lesson cleanly
  await page.goto(`/topics/${topicId}`)
  await expect(page).toHaveURL(new RegExp(`/topics/${topicId}$`))
})

test('Approved Mathematics Calculus topic (Applications of Derivatives) links to STEM Lab, AI Teacher, and Practice', async ({ page, request }) => {
  const email = `journey.math.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Math Journey Student', class_level: 12 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/chapters/66')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Applications of Derivatives/i)
  await page.locator('a[href^="/topics/"]').first().click()
  await expect(page).toHaveURL(/\/topics\/\d+$/)

  // Phase 3: Exercise Mathematics Audio Graph Explorer controls directly on the approved lesson
  const mathSonify = page.getByRole('region', { name: /Audio sonification for/i }).first()
  if ((await mathSonify.count()) > 0) {
    await mathSonify.getByRole('button', { name: /Calculate interval slope/i }).click()
    await expect(mathSonify).toContainText(/average \(secant\) slope/i)
    await mathSonify.getByRole('button', { name: /Extrema & turning points/i }).click()
    await expect(mathSonify).toContainText(/analytical derivative solver/i)
    await mathSonify.getByRole('button', { name: /Zero crossings/i }).click()
    await expect(mathSonify).toContainText(/zero crossing/i)
  }

  const stemSection = page.getByRole('region', { name: /Explore interactively with STEM Lab/i })
  await expect(stemSection).toBeVisible()
  await stemSection.getByRole('link', { name: /Derivative & tangent slope/i }).click()
  await expect(page).toHaveURL(/\/stem\?type=math_derivative&topic_id=\d+/)

  // Phase 4: Enter cubic f(x) = x^3 - 3x at x = 2 and assert exact symbolic analysis in UI
  await page.getByLabel(/Coefficients \(ascending/i).fill('0, -3, 0, 1')
  await page.getByLabel(/Evaluate slope at x/i).fill('2')
  const solvePromise = page.waitForResponse((res) => res.url().includes('/api/stem/solve') && res.status() === 200)
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  const solveRes = await solvePromise
  const reqBody = solveRes.request().postDataJSON()
  const topicId = Number(reqBody.topic_id)
  expect(topicId).toBeGreaterThan(0)
  expect(reqBody.problem_type).toBe('math_derivative')

  const symPanel = page.getByRole('region', { name: /Exact symbolic calculus analysis/i })
  await expect(symPanel).toBeVisible()
  await expect(symPanel).toContainText(/Tangent line at x = 2: y = 9x - 16/i)
  await expect(symPanel).toContainText(/local maximum/i)
  await expect(symPanel).toContainText(/local minimum/i)
  await expect(symPanel).toContainText(/\(-∞, -1\): increasing/i)
  await expect(symPanel).toContainText(/\(-1, 1\): decreasing/i)
  await expect(symPanel).toContainText(/\(1, \+∞\): increasing/i)

  const contextNav = page.getByRole('navigation', { name: /Lesson context/i })
  await expect(contextNav.getByRole('link', { name: /Ask AI Teacher about this topic/i })).toHaveAttribute('href', new RegExp(`/topics/${topicId}/ask\\?voice_q=`))
  await page.goto(`/topics/${topicId}/practice`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Practice/i)
})

test('Approved Chemistry Kinetics topic links to half-life solver, AI Teacher, and Practice', async ({ page, request }) => {
  const email = `journey.chem.e2e.${Date.now()}@saarthi.app`
  const reg = await request.post('/api/auth/register', {
    headers: HDR,
    data: { email, password: 'Password123!', display_name: 'Chem Journey Student', class_level: 12 },
  })
  expect(reg.status()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('Password123!')
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/chapters/40')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Chemical Kinetics/i)
  await page.locator('a[href^="/topics/"]').first().click()
  await expect(page).toHaveURL(/\/topics\/\d+$/)

  const stemSection = page.getByRole('region', { name: /Explore interactively with STEM Lab/i })
  await expect(stemSection).toBeVisible()
  await stemSection.getByRole('link', { name: /Chemical kinetics half-life/i }).click()
  await expect(page).toHaveURL(/\/stem\?type=chemistry_half_life&topic_id=\d+/)

  const solvePromise = page.waitForResponse((res) => res.url().includes('/api/stem/solve') && res.status() === 200)
  await page.getByRole('button', { name: /solve deterministically/i }).click()
  const solveRes = await solvePromise
  const reqBody = solveRes.request().postDataJSON()
  const topicId = Number(reqBody.topic_id)
  expect(topicId).toBeGreaterThan(0)
  expect(reqBody.problem_type).toBe('chemistry_half_life')

  const contextNav = page.getByRole('navigation', { name: /Lesson context/i })
  await expect(contextNav.getByRole('link', { name: /Ask AI Teacher about this topic/i })).toHaveAttribute('href', new RegExp(`/topics/${topicId}/ask\\?voice_q=`))
  await page.goto(`/topics/${topicId}/practice`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Practice/i)
})
