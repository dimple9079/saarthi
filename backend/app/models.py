"""Database models.

Curriculum hierarchy: Subject -> Chapter (per class level, optional unit label) -> Topic.
Academic content lives in TopicContent rows, versioned per topic + language, with an
approval status. Only APPROVED rows may ever be served to students or AI retrieval.
"""
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    JSON,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Role(StrEnum):
    student = "student"
    reviewer = "reviewer"


class Availability(StrEnum):
    available = "available"  # has approved content students can study
    under_development = "under_development"  # content being prepared / reviewed
    coming_soon = "coming_soon"  # syllabus structure only


class ContentStatus(StrEnum):
    draft = "draft"
    review = "review"
    approved = "approved"


def _enum(e: type[StrEnum], name: str) -> Enum:
    return Enum(e, name=name, values_callable=lambda x: [m.value for m in x])


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[Role] = mapped_column(_enum(Role, "user_role"), default=Role.student)
    class_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    content_language: Mapped[str] = mapped_column(String(8), default="en")
    explanation_language: Mapped[str] = mapped_column(String(12), default="en")
    # Voice settings are independent of lesson and explanation languages.
    voice_command_language: Mapped[str] = mapped_column(String(12), default="en", server_default="en")
    voice_response_language: Mapped[str] = mapped_column(String(12), default="en", server_default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class UserSession(Base):
    """Server-side persistent session backed by a hashed opaque refresh token.

    Tokens rotate on every refresh inside a family_id; reuse of a rotated token revokes the family.
    """

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    family_id: Mapped[str] = mapped_column(String(36), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    replaced_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("user_sessions.id", ondelete="SET NULL"), nullable=True
    )


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    name_hi: Mapped[str] = mapped_column(String(80))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    chapters: Mapped[list["Chapter"]] = relationship(back_populates="subject")


class Chapter(Base):
    __tablename__ = "chapters"
    __table_args__ = (UniqueConstraint("subject_id", "class_level", "slug"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"))
    class_level: Mapped[int] = mapped_column(Integer, index=True)
    number: Mapped[int] = mapped_column(Integer)
    slug: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(200))
    title_hi: Mapped[str | None] = mapped_column(String(200), nullable=True)
    unit_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    textbook_reference: Mapped[str | None] = mapped_column(String(300), nullable=True)
    syllabus_session: Mapped[str] = mapped_column(String(20), default="2025-26")
    availability: Mapped[Availability] = mapped_column(
        _enum(Availability, "availability"), default=Availability.coming_soon
    )
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    subject: Mapped[Subject] = relationship(back_populates="chapters")
    topics: Mapped[list["Topic"]] = relationship(
        back_populates="chapter", order_by="Topic.order"
    )


class Topic(Base):
    __tablename__ = "topics"
    __table_args__ = (UniqueConstraint("chapter_id", "slug"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("chapters.id", ondelete="CASCADE"))
    order: Mapped[int] = mapped_column(Integer)
    slug: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(200))
    title_hi: Mapped[str | None] = mapped_column(String(200), nullable=True)
    availability: Mapped[Availability] = mapped_column(
        _enum(Availability, "availability"), default=Availability.coming_soon
    )

    chapter: Mapped[Chapter] = relationship(back_populates="topics")
    contents: Mapped[list["TopicContent"]] = relationship(back_populates="topic")


class TopicContent(Base):
    """One language version of a topic lesson, with provenance and approval status."""

    __tablename__ = "topic_contents"
    __table_args__ = (UniqueConstraint("topic_id", "language", "version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    language: Mapped[str] = mapped_column(String(8))  # "en", "hi" (future: "mr")
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[ContentStatus] = mapped_column(
        _enum(ContentStatus, "content_status"), default=ContentStatus.draft, index=True
    )
    # Structured lesson: {"summary": str, "sections": [ {type, ...} ]}
    body: Mapped[dict] = mapped_column(JSON)
    # [{"title":..., "publisher":..., "detail":..., "url":...}]
    sources: Mapped[list] = mapped_column(JSON, default=list)
    authored_by: Mapped[str] = mapped_column(String(200))
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(200), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    topic: Mapped[Topic] = relationship(back_populates="contents")


class TopicProgress(Base):
    __tablename__ = "topic_progress"
    __table_args__ = (UniqueConstraint("user_id", "topic_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"))
    lesson_status: Mapped[str] = mapped_column(String(20), default="started")  # started|completed
    lesson_section: Mapped[int] = mapped_column(Integer, default=-1, server_default="-1")
    hints_used: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    first_opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class QuestionKind(StrEnum):
    practice = "practice"
    assessment = "assessment"


class QuestionType(StrEnum):
    mcq = "mcq"
    numeric = "numeric"
    short_answer = "short_answer"


class Question(Base):
    """A practice or assessment question. Like lessons, only APPROVED questions are served."""

    __tablename__ = "questions"
    __table_args__ = (UniqueConstraint("topic_id", "kind", "slug", "language", "version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    kind: Mapped[QuestionKind] = mapped_column(_enum(QuestionKind, "question_kind"))
    qtype: Mapped[QuestionType] = mapped_column(_enum(QuestionType, "question_type"))
    slug: Mapped[str] = mapped_column(String(80))
    order: Mapped[int] = mapped_column(Integer)
    language: Mapped[str] = mapped_column(String(8), default="en")
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[ContentStatus] = mapped_column(_enum(ContentStatus, "content_status"), default=ContentStatus.draft)
    prompt: Mapped[str] = mapped_column(Text)
    # mcq: [{"id": "a", "text": "..."}]
    options: Mapped[list | None] = mapped_column(JSON, nullable=True)
    accepted_answers: Mapped[list | None] = mapped_column(JSON, nullable=True)
    correct_option: Mapped[str | None] = mapped_column(String(8), nullable=True)
    numeric_answer: Mapped[float | None] = mapped_column(nullable=True)
    tolerance: Mapped[float | None] = mapped_column(nullable=True)  # absolute tolerance
    unit: Mapped[str | None] = mapped_column(String(60), nullable=True)
    explanation: Mapped[str] = mapped_column(Text)
    source_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    # Auditable difficulty label ("easy" | "medium" | "hard"); NULL means unclassified until reviewed.
    difficulty: Mapped[str | None] = mapped_column(String(16), nullable=True)


class PracticeAnswer(Base):
    __tablename__ = "practice_answers"
    __table_args__ = (
        UniqueConstraint("user_id", "request_key", name="uq_practice_answer_user_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"))
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    response: Mapped[str] = mapped_column(String(100))
    is_correct: Mapped[bool]
    request_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    answered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AssessmentAttempt(Base):
    __tablename__ = "assessment_attempts"
    __table_args__ = (
        UniqueConstraint("user_id", "topic_id", "submission_key", name="uq_assessment_attempt_user_topic_submission_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    score: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    passed: Mapped[bool]
    # [{"question_id", "response", "is_correct"}]
    answers: Mapped[list] = mapped_column(JSON)
    submission_key: Mapped[str | None] = mapped_column(String(36), nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AssessmentDraft(Base):
    __tablename__ = "assessment_drafts"
    __table_args__ = (UniqueConstraint("user_id", "topic_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    answers: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class AIQueryLog(Base):
    """Minimal log of AI Teacher requests for evaluation: outcome and sources, no provider secrets."""

    __tablename__ = "ai_query_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    question: Mapped[str] = mapped_column(Text)
    explanation_language: Mapped[str] = mapped_column(String(12))
    outcome: Mapped[str] = mapped_column(String(20))  # answered | no_content | unavailable
    provider: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source_topic_ids: Mapped[list] = mapped_column(JSON, default=list)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RateLimitEvent(Base):
    """One counted event (failed login, AI question) for database-backed rate limiting.

    Stored in PostgreSQL so limits hold across restarts and multiple worker processes.
    """

    __tablename__ = "rate_limit_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    bucket: Mapped[str] = mapped_column(String(32))
    key: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)

    __table_args__ = (Index("ix_rate_limit_bucket_key_time", "bucket", "key", "created_at"),)


class ReviewerType(StrEnum):
    build_team = "build_team"  # automated or build-team checks: NOT an independent academic approval
    independent_teacher = "independent_teacher"  # a subject teacher outside the build team


class ReviewVerdict(StrEnum):
    approved = "approved"
    changes_requested = "changes_requested"
    rejected = "rejected"


class ContentReview(Base):
    """Academic review record for a topic's lesson or one of its questions."""

    __tablename__ = "content_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=True)
    content_id: Mapped[int | None] = mapped_column(ForeignKey("topic_contents.id", ondelete="SET NULL"), nullable=True)
    content_language: Mapped[str | None] = mapped_column(String(8), nullable=True)
    content_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    question_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reviewer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewer_name: Mapped[str] = mapped_column(String(120))
    reviewer_type: Mapped[ReviewerType] = mapped_column(_enum(ReviewerType, "reviewer_type"))
    verdict: Mapped[ReviewVerdict] = mapped_column(_enum(ReviewVerdict, "review_verdict"))
    checks: Mapped[list] = mapped_column(JSON, default=list)  # e.g. ["ncert_alignment", "units", "answer_key"]
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class HintEvent(Base):
    """Idempotency ledger for student hint requests (exactly-once increments)."""

    __tablename__ = "hint_events"
    __table_args__ = (
        UniqueConstraint("user_id", "topic_id", "request_key", name="uq_hint_event_user_topic_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    request_key: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MockExam(Base):
    """Persisted multi-chapter timed mock exam snapshot owned by a single student."""

    __tablename__ = "mock_exams"
    __table_args__ = (
        UniqueConstraint("user_id", "submission_key", name="uq_mock_exam_user_submission_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    subject_slug: Mapped[str | None] = mapped_column(String(40), nullable=True)
    class_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    chapter_ids: Mapped[list] = mapped_column(JSON, default=list)
    question_ids: Mapped[list] = mapped_column(JSON, default=list)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=20)
    total_marks: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="in_progress")  # in_progress|submitted|expired
    answers: Mapped[dict] = mapped_column(JSON, default=dict)
    score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    passed: Mapped[bool | None] = mapped_column(nullable=True)
    results: Mapped[list | None] = mapped_column(JSON, nullable=True)
    submission_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class StemInteraction(Base):
    """Persisted deterministic STEM problem solving history owned by a single student."""

    __tablename__ = "stem_interactions"
    __table_args__ = (
        UniqueConstraint("user_id", "request_key", name="uq_stem_interaction_user_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True, index=True)
    subject: Mapped[str] = mapped_column(String(40))
    problem_type: Mapped[str] = mapped_column(String(60))
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    answer: Mapped[str] = mapped_column(Text)
    unit: Mapped[str | None] = mapped_column(String(40), nullable=True)
    spoken_summary: Mapped[str] = mapped_column(Text)
    steps: Mapped[list] = mapped_column(JSON, default=list)
    step_index: Mapped[int] = mapped_column(Integer, default=0)
    # Distinct evidence states; viewing a solution NEVER awards mastery.
    event_type: Mapped[str] = mapped_column(String(30), default="solution_requested")
    student_attempt: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(nullable=True)
    request_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AgentContext(Base):
    """Student-isolated, TTL-bounded conversational learning context for the central AI agent.

    Strictly separate from authoritative academic progress, grading, and assessment tables.
    """

    __tablename__ = "agent_contexts"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_agent_context_user"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject: Mapped[str | None] = mapped_column(String(40), nullable=True)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True, index=True)
    activity: Mapped[str] = mapped_column(String(40), default="idle")
    last_action: Mapped[str | None] = mapped_column(String(60), nullable=True)
    last_result_summary: Mapped[str | None] = mapped_column(String(240), nullable=True)
    last_correction: Mapped[str | None] = mapped_column(String(240), nullable=True)
    pending_plan: Mapped[list] = mapped_column(JSON, default=list)
    plan_index: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AgentExecution(Base):
    """Persistent multi-step controlled tool execution record owned by a single student."""

    __tablename__ = "agent_executions"
    __table_args__ = (
        UniqueConstraint("user_id", "request_key", name="uq_agent_execution_user_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    request_key: Mapped[str] = mapped_column(String(64))
    original_request: Mapped[str] = mapped_column(String(400), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending|running|partial|completed|failed|cancelled
    steps: Mapped[list] = mapped_column(JSON, default=list)
    current_index: Mapped[int] = mapped_column(Integer, default=0)
    lease_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class DiagnosticEvent(Base):
    """Persistent, student-isolated diagnostic misconception evaluation & challenge ledger."""

    __tablename__ = "diagnostic_events"
    __table_args__ = (
        UniqueConstraint("user_id", "request_key", name="uq_diagnostic_event_user_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(40))
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"), nullable=True)
    request_key: Mapped[str] = mapped_column(String(64))
    event_kind: Mapped[str] = mapped_column(String(24), default="attempt")  # attempt|challenge
    response: Mapped[str] = mapped_column(String(400), default="")
    is_correct: Mapped[bool | None] = mapped_column(nullable=True)
    previous_status: Mapped[str] = mapped_column(String(24))
    new_status: Mapped[str] = mapped_column(String(24))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SocraticSession(Base):
    """Persistent, student- and topic-isolated Socratic teaching session continuity state.

    Reuses HintEvent, TopicProgress, PracticeAnswer, and DiagnosticEvent for authoritative evidence.
    """

    __tablename__ = "socratic_sessions"
    __table_args__ = (
        UniqueConstraint("user_id", "topic_id", name="uq_socratic_session_user_topic"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[str] = mapped_column(String(64))
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active|paused|completed|cancelled
    stage: Mapped[str] = mapped_column(String(32), default="assessing")
    hint_level: Mapped[int] = mapped_column(Integer, default=0)
    delivered_hints: Mapped[list] = mapped_column(JSON, default=list)
    answer_draft: Mapped[str] = mapped_column(String(400), default="")
    diagnostic_category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    seen_question_ids: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
