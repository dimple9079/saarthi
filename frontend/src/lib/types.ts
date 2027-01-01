export interface User {
  id: number
  email: string
  display_name: string
  role: 'student' | 'reviewer'
  class_level: number | null
  content_language: 'en' | 'hi'
  explanation_language: 'en' | 'hi' | 'hinglish'
  voice_command_language: 'en' | 'hi' | 'hinglish' | 'mr'
  voice_response_language: 'en' | 'hi' | 'hinglish' | 'mr'
}

export type Availability = 'available' | 'under_development' | 'coming_soon'

export interface SubjectSummary {
  slug: string
  name: string
  name_hi: string
  total_chapters: number
  available_chapters: number
}

export interface ClassSummary {
  class_level: number
  subjects: SubjectSummary[]
}

export interface ChapterBrief {
  id: number
  number: number
  title: string
  title_hi: string | null
  unit_label: string | null
  textbook_reference: string | null
  availability: Availability
  topic_count: number
  available_topic_count: number
  completed_topic_count: number
}

export interface SubjectChapters {
  class_level: number
  subject: SubjectSummary
  chapters: ChapterBrief[]
}

export interface TopicBrief {
  id: number
  order: number
  title: string
  title_hi: string | null
  availability: Availability
  lesson_status: 'started' | 'completed' | null
}

export interface ChapterDetail extends ChapterBrief {
  subject_slug: string
  subject_name: string
  class_level: number
  summary: string | null
  syllabus_session: string
  topics: TopicBrief[]
}

export interface Source {
  title: string
  publisher?: string | null
  detail?: string | null
  url?: string | null
}

export interface Variable { symbol: string; spoken: string; meaning: string; unit?: string | null }

export type Block =
  | { type: 'text'; heading: string; paragraphs: string[] }
  | { type: 'definition'; term: string; definition: string }
  | { type: 'equation'; label: string; notation: string; spoken: string; braille_maths?: string; variables: Variable[]; explanation?: string; conditions?: string }
  | {
      type: 'graph'; title: string
      x_axis: { label: string; unit: string }; y_axis: { label: string; unit: string }
      shape: string; key_points: string[]; interpretation: string[]
      data_table?: { columns: string[]; rows: (string | number)[][] }
    }
  | { type: 'worked_example'; title: string; problem: string; steps: string[]; answer: string }
  | { type: 'table'; caption: string; columns: string[]; rows: (string | number)[][]; row_headers: boolean; spoken_summary: string }
  | { type: 'matrix'; name: string; rows: (string | number)[][]; spoken: string; note?: string }
  | { type: 'key_points'; items: string[] }
  | { type: 'note'; kind: 'syllabus' | 'common_mistake' | 'tip'; body: string }

export interface LessonBody {
  summary: string
  learning_objectives: string[]
  sections: Block[]
}

export interface TopicDetail {
  id: number
  title: string
  title_hi: string | null
  order: number
  chapter_id: number
  chapter_title: string
  subject_slug: string
  subject_name: string
  class_level: number
  requested_language: string
  language_fallback: boolean
  available_languages: string[]
  lesson: {
    language: string
    version: number
    status: string
    body: LessonBody
    sources: Source[]
    authored_by: string
    reviewed_by: string | null
    reviewed_at: string | null
    review_notes: string | null
  }
  lesson_status: 'started' | 'completed' | null
  lesson_section: number
  previous_topic: { id: number; title: string } | null
  next_topic: { id: number; title: string } | null
  practice_count: number
  assessment_count: number
}

export interface ProgressSummary {
  topics_started: number
  topics_completed: number
  available_topics: number
  assessments: AssessmentProgress[]
  recent: {
    topic_id: number
    topic_title: string
    chapter_id: number
    chapter_title: string
    subject_name: string
    class_level: number
    lesson_status: 'started' | 'completed'
    last_opened_at: string
  }[]
}

export interface QuestionOption { id: string; text: string }

export interface Question {
  id: number
  order: number
  qtype: 'mcq' | 'numeric' | 'short_answer'
  prompt: string
  options: QuestionOption[] | null
  unit: string | null
}

export interface PracticeSet {
  topic_id: number
  topic_title: string
  questions: (Question & { last_result: boolean | null; difficulty?: string | null })[]
  recommended_difficulty?: string | null
  selection_reason?: string | null
  adaptive_mode?: boolean
}

export interface CheckResult {
  question_id: number
  is_correct: boolean
  your_answer: string
  correct_answer: string
  explanation: string
}

export interface AttemptBrief { id: number; score: number; total: number; passed: boolean; submitted_at: string }

export interface AssessmentSet {
  topic_id: number
  topic_title: string
  pass_mark_percent: number
  questions: Question[]
  attempts: AttemptBrief[]
}

export interface AttemptResult extends AttemptBrief {
  topic_id: number
  topic_title: string
  percent: number
  pass_mark_percent: number
  review: (CheckResult & { prompt: string; order: number })[]
}

export interface AssessmentProgress {
  topic_id: number
  topic_title: string
  chapter_title: string
  best_score: number
  total: number
  passed: boolean
  attempts: number
  last_submitted_at: string
}

export interface AISource { topic_id: number; topic_title: string; chapter_title: string; subject: string; section: string }

export interface AskResult {
  outcome: 'answered' | 'no_content' | 'unavailable' | 'clarification'
  message: string
  answer: string | null
  sources: AISource[]
  lesson_passages: { source: AISource; text: string }[]
  explanation_language: string
  explanation_mode?: 'simple' | 'detailed' | 'example' | 'exam' | 'analogy' | 'guided' | 'alternative'
  topic_shift_detected?: boolean
  math_checks?: number
  needs_clarification?: boolean
  clarification_question?: string | null
}
