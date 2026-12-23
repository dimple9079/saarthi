from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

ContentLang = Literal["en", "hi"]
ExplanationLang = Literal["en", "hi", "hinglish"]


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
    previous_topic: TopicNav | None
    next_topic: TopicNav | None


class RecentTopic(BaseModel):
    topic_id: int
    topic_title: str
    chapter_id: int
    chapter_title: str
    subject_name: str
    class_level: int
    lesson_status: str
    last_opened_at: datetime


class ProgressSummary(BaseModel):
    topics_started: int
    topics_completed: int
    available_topics: int
    recent: list[RecentTopic]
