from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ContentLang = Literal["en", "hi"]
ExplanationLang = Literal["en", "hi", "hinglish"]
VoiceLang = Literal["en", "hi", "hinglish", "mr"]


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str = Field(min_length=1, max_length=120)
    class_level: Literal[11, 12] | None = None


class PreferencesIn(BaseModel):
    content_language: ContentLang | None = None
    explanation_language: ExplanationLang | None = None
    voice_command_language: VoiceLang | None = None
    voice_response_language: VoiceLang | None = None
    class_level: Literal[11, 12] | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    display_name: str
    role: str
    class_level: int | None
    content_language: str
    explanation_language: str
    voice_command_language: str
    voice_response_language: str


class SessionOut(UserOut):
    # Only populated when SAARTHI_ALLOW_BEARER_TOKENS is on (hosted preview whose proxy strips cookies/headers).
    session_token: str | None = None


class SubjectSummary(BaseModel):
    slug: str
    name: str
    name_hi: str
    total_chapters: int
    available_chapters: int


class ClassSummary(BaseModel):
    class_level: int
    subjects: list[SubjectSummary]


class TopicBrief(BaseModel):
    id: int
    order: int
    title: str
    title_hi: str | None
    availability: str
    lesson_status: str | None = None


class ChapterBrief(BaseModel):
    id: int
    number: int
    title: str
    title_hi: str | None
    unit_label: str | None
    textbook_reference: str | None
    availability: str
    topic_count: int
    available_topic_count: int
    completed_topic_count: int = 0


class SubjectChapters(BaseModel):
    class_level: int
    subject: SubjectSummary
    chapters: list[ChapterBrief]


class ChapterDetail(ChapterBrief):
    subject_slug: str
    subject_name: str
    class_level: int
    summary: str | None
    syllabus_session: str
    topics: list[TopicBrief]


class Source(BaseModel):
    title: str
    publisher: str | None = None
    detail: str | None = None
    url: str | None = None


class LessonOut(BaseModel):
    language: str
    version: int
    status: str
    body: dict
    sources: list[Source]
    authored_by: str
    reviewed_by: str | None
    reviewed_at: datetime | None
    review_notes: str | None


class TopicNav(BaseModel):
    id: int
    title: str


class TopicDetail(BaseModel):
    id: int
    title: str
    title_hi: str | None
    order: int
    chapter_id: int
    chapter_title: str
    subject_slug: str
    subject_name: str
    class_level: int
    requested_language: str
    language_fallback: bool
    available_languages: list[str]
    lesson: LessonOut
    lesson_status: str | None
    lesson_section: int = -1
    previous_topic: TopicNav | None
    next_topic: TopicNav | None
    practice_count: int = 0
    assessment_count: int = 0


class RecentTopic(BaseModel):
    topic_id: int
    topic_title: str
    chapter_id: int
    chapter_title: str
    subject_name: str
    class_level: int
    lesson_status: str
    last_opened_at: datetime




class QuestionOption(BaseModel):
    id: str
    text: str


class QuestionOut(BaseModel):
    """Never includes the correct answer."""

    id: int
    order: int
    qtype: Literal["mcq", "numeric", "short_answer"]
    prompt: str
    options: list[QuestionOption] | None
    unit: str | None


class PracticeQuestionOut(QuestionOut):
    last_result: bool | None = None
    difficulty: str | None = None


class PracticeSet(BaseModel):
    topic_id: int
    topic_title: str
    questions: list[PracticeQuestionOut]
    recommended_difficulty: str | None = None
    selection_reason: str | None = None
    adaptive_mode: bool = False


class AnswerIn(BaseModel):
    response: str = Field(max_length=100)


class CheckOut(BaseModel):
    question_id: int
    is_correct: bool
    your_answer: str
    correct_answer: str
    explanation: str


class AttemptBrief(BaseModel):
    id: int
    score: int
    total: int
    passed: bool
    submitted_at: datetime


class AssessmentSet(BaseModel):
    topic_id: int
    topic_title: str
    pass_mark_percent: int
    questions: list[QuestionOut]
    attempts: list[AttemptBrief]


class AssessmentIn(BaseModel):
    answers: dict[int, str] = Field(default_factory=dict)

    @field_validator("answers")
    @classmethod
    def answer_text_is_bounded(cls, answers: dict[int, str]) -> dict[int, str]:
        if any(len(answer) > 100 for answer in answers.values()):
            raise ValueError("Answers must be 100 characters or fewer.")
        return answers


class AssessmentDraftIn(AssessmentIn):
    expected_version: int | None = None


class LessonPositionIn(BaseModel):
    section_index: int = Field(ge=-1)


class LessonPositionOut(BaseModel):
    topic_id: int
    section_index: int


class AssessmentSubmissionIn(AssessmentIn):
    submission_key: UUID | None = None


class AssessmentDraftOut(BaseModel):
    topic_id: int
    answers: dict[int, str]
    version: int | None = None


class AnswerReview(CheckOut):
    prompt: str
    order: int


class AttemptResult(AttemptBrief):
    topic_id: int
    topic_title: str
    percent: int
    pass_mark_percent: int
    review: list[AnswerReview]


class AssessmentProgress(BaseModel):
    topic_id: int
    topic_title: str
    chapter_title: str
    best_score: int
    total: int
    passed: bool
    attempts: int
    last_submitted_at: datetime


class ProgressSummary(BaseModel):
    topics_started: int
    topics_completed: int
    available_topics: int
    recent: list[RecentTopic]
    assessments: list[AssessmentProgress]
