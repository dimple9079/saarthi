/**
 * Autonomous multi-step learning workflow state (session-scoped only).
 *
 * Allows natural compound requests like "revise motion and then practice" or
 * "padho aur practice karke test do" to guide a student safely across:
 *   Lesson -> Practice -> Assessment -> Progress
 *
 * Never triggers consequential actions (submit, logout, delete) automatically.
 */
import type { VoiceLang } from './messages'

export type WorkflowStep = 'open_topic' | 'open_practice' | 'open_assessment' | 'progress'

export interface LearningWorkflow {
  topicId: number
  topicTitle: string
  steps: WorkflowStep[]
  currentIndex: number
}

const SAFE_STEPS: ReadonlySet<string> = new Set<WorkflowStep>([
  'open_topic',
  'open_practice',
  'open_assessment',
  'progress',
])

let activeWorkflow: LearningWorkflow | null = null

export function getActiveWorkflow(): LearningWorkflow | null {
  return activeWorkflow
}

export function clearWorkflow() {
  activeWorkflow = null
}

export function startWorkflow(topicId: number, topicTitle: string, steps: string[]): LearningWorkflow | null {
  const safe = steps.filter((s): s is WorkflowStep => SAFE_STEPS.has(s))
  const unique = safe.filter((s, i) => safe.indexOf(s) === i)
  if (unique.length < 2 || !Number.isInteger(topicId) || topicId <= 0) return null
  activeWorkflow = {
    topicId,
    topicTitle: topicTitle.trim() || 'lesson',
    steps: unique,
    currentIndex: 0,
  }
  return activeWorkflow
}

export const WORKFLOW_COMPLETE_EVENT = 'saarthi:workflow-step-complete'

export function emitWorkflowStepComplete(step: WorkflowStep, topicId?: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(WORKFLOW_COMPLETE_EVENT, { detail: { step, topicId } }))
}

export function peekNextWorkflowStep(): { step: WorkflowStep; workflow: LearningWorkflow; nextIndex: number } | null {
  if (!activeWorkflow) return null
  const nextIndex = activeWorkflow.currentIndex + 1
  if (nextIndex >= activeWorkflow.steps.length) return null
  return { step: activeWorkflow.steps[nextIndex], workflow: activeWorkflow, nextIndex }
}

export function isStayHereCommand(raw: string): boolean {
  const text = raw.trim().toLowerCase().replace(/[.!?।,]+$/g, '')
  return /^(?:stay|stay here|stop|pause|ruko|yahi ruko|wait|cancel|ruk jao)$/.test(text)
}

export function advanceWorkflow(): { step: WorkflowStep; workflow: LearningWorkflow; isLast: boolean } | null {
  if (!activeWorkflow) return null
  const nextIndex = activeWorkflow.currentIndex + 1
  if (nextIndex >= activeWorkflow.steps.length) {
    activeWorkflow = null
    return null
  }
  activeWorkflow = { ...activeWorkflow, currentIndex: nextIndex }
  return {
    step: activeWorkflow.steps[nextIndex],
    workflow: activeWorkflow,
    isLast: nextIndex === activeWorkflow.steps.length - 1,
  }
}

export function workflowRoute(step: WorkflowStep, topicId: number): string {
  switch (step) {
    case 'open_topic': return `/topics/${topicId}`
    case 'open_practice': return `/topics/${topicId}/practice`
    case 'open_assessment': return `/topics/${topicId}/assessment`
    case 'progress': return '/progress'
  }
}

const STEP_LABELS: Record<VoiceLang, Record<WorkflowStep, string>> = {
  en: {
    open_topic: 'lesson',
    open_practice: 'practice',
    open_assessment: 'assessment',
    progress: 'progress',
  },
  hi: {
    open_topic: 'पाठ',
    open_practice: 'अभ्यास',
    open_assessment: 'मूल्यांकन',
    progress: 'प्रगति',
  },
  hinglish: {
    open_topic: 'lesson',
    open_practice: 'practice',
    open_assessment: 'assessment',
    progress: 'progress',
  },
  mr: {
    open_topic: 'धडा',
    open_practice: 'सराव',
    open_assessment: 'चाचणी',
    progress: 'प्रगती',
  },
}

export function describeWorkflowStep(
  step: WorkflowStep,
  index: number,
  total: number,
  topicTitle: string,
  lang: VoiceLang,
): string {
  const label = STEP_LABELS[lang][step]
  const more = index < total - 1
  if (lang === 'hi') {
    return `चरण ${index + 1}/${total}: ${topicTitle} का ${label} खोल रही हूँ।${more ? ' अगले चरण के लिए "next step" बोलें।' : ''}`
  }
  if (lang === 'mr') {
    return `टप्पा ${index + 1}/${total}: ${topicTitle} चा ${label} उघडत आहे.${more ? ' पुढील टप्प्यासाठी "next step" म्हणा.' : ''}`
  }
  if (lang === 'hinglish') {
    return `Step ${index + 1}/${total}: ${topicTitle} ka ${label} khol rahe hain.${more ? ' Aage ke liye "next step" boliye.' : ''}`
  }
  return `Step ${index + 1} of ${total}: opening ${label} for ${topicTitle}.${more ? ' Say "next step" when you are ready to continue.' : ''}`
}

/**
 * Deterministic detection for natural compound learning requests (English, Hindi, Hinglish).
 * Returns ordered safe workflow steps only when 2+ distinct steps are clearly requested.
 */
export function detectWorkflowSteps(raw: string): WorkflowStep[] {
  const text = raw.toLowerCase()
  if (/\b(?:no not|not practice|not assessment|not lesson|instead of|don't open|dont open|mat kholo)\b|मत खोलो/u.test(text)) {
    return []
  }
  const found: Array<{ step: WorkflowStep; pos: number }> = []
  const pushFirst = (step: WorkflowStep, pattern: RegExp) => {
    const match = pattern.exec(text)
    if (match) found.push({ step, pos: match.index })
  }
  pushFirst('open_topic', /\b(?:revise|revision|teach|learn|study|explain|lesson|padho|padhna|padha|samjhao|seekho|open)\b|पढ़ा|पढ़ो|पाठ|समझाओ/)
  pushFirst('open_practice', /\b(?:practice|practise|exercise|drill|abhyas)\b|अभ्यास/)
  pushFirst('open_assessment', /\b(?:assessment|test|quiz|exam|evaluate)\b|टेस्ट|क्विज़|मूल्यांकन/)
  pushFirst('progress', /\b(?:progress|score|report|result|pragati)\b|प्रगति|स्कोर/)
  if (found.length < 2) return []
  found.sort((a, b) => a.pos - b.pos)
  const ordered = found.map((f) => f.step)
  return ordered.filter((s, i) => ordered.indexOf(s) === i)
}

export function isAdvanceWorkflowCommand(raw: string): boolean {
  const text = raw.trim().toLowerCase().replace(/[.!?।,]+$/g, '')
  return /^(?:next step|continue workflow|agla step|aage badho|agla charan|next workflow step)$/.test(text)
}
