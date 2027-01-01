"""Reusable Batch Curriculum Authoring Pipeline for SAARTHI (Classes XI-XII PCMB).

Generalizes the Laws of Motion draft package into a validated, source-grounded authoring pipeline:
- Supports Physics, Chemistry, Biology, and Mathematics for Classes XI and XII.
- Enforces strict academic governance: ONLY 'draft' or 'review' statuses are allowed; 'approved' is rejected.
- Requires explicit non-empty source provenance on every topic and question; never fabricates citations.
- Deterministically validates schema, duplicate slugs/prompts, orphan topic references, units, and explanations.
- Zero database migrations and zero automatic publication to student-facing routes.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

AllowedSubject = Literal["physics", "chemistry", "biology", "mathematics"]
AllowedDraftStatus = Literal["draft", "review"]
AllowedQuestionType = Literal["numeric", "mcq"]


class DraftPracticeQuestion(BaseModel):
    topic_slug: str = Field(min_length=2, max_length=120)
    status: AllowedDraftStatus = "draft"
    qtype: AllowedQuestionType = "numeric"
    prompt: str = Field(min_length=10, max_length=2000)
    expected_numeric: float | None = None
    unit: str | None = Field(default=None, max_length=40)
    options: list[dict[str, str]] | None = None
    correct_option_id: str | None = Field(default=None, max_length=16)
    explanation: str = Field(min_length=5, max_length=2000)
    sources: list[str] = Field(min_length=1)

    @field_validator("sources")
    @classmethod
    def _non_empty_sources(cls, v: list[str]) -> list[str]:
        clean = [s.strip() for s in v if isinstance(s, str) and s.strip()]
        if not clean:
            raise ValueError("Every draft question must include at least one non-empty source provenance string.")
        return clean

    @field_validator("expected_numeric")
    @classmethod
    def _finite_numeric(cls, v: float | None) -> float | None:
        if v is None:
            return None
        if isinstance(v, bool) or not math.isfinite(v):
            raise ValueError("expected_numeric must be a finite number.")
        return float(v)


class DraftTopicPackage(BaseModel):
    slug: str = Field(min_length=2, max_length=120)
    order: int = Field(ge=1, le=50)
    title: str = Field(min_length=3, max_length=200)
    status: AllowedDraftStatus = "draft"
    sources: list[str] = Field(min_length=1)
    summary: str = Field(min_length=10, max_length=2000)
    learning_objectives: list[str] = Field(min_length=1)
    misconceptions: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    worked_examples: list[dict[str, Any]] = Field(default_factory=list)

    @field_validator("sources")
    @classmethod
    def _non_empty_sources(cls, v: list[str]) -> list[str]:
        clean = [s.strip() for s in v if isinstance(s, str) and s.strip()]
        if not clean:
            raise ValueError("Every draft topic must include at least one non-empty source provenance string.")
        return clean


class ChapterDraftPackage(BaseModel):
    subject: AllowedSubject
    class_level: Literal[11, 12]
    chapter_title: str = Field(min_length=2, max_length=200)
    provenance: str = Field(min_length=10, max_length=1000)
    status: AllowedDraftStatus = "draft"
    topics: list[DraftTopicPackage] = Field(min_length=1)
    questions: list[DraftPracticeQuestion] = Field(default_factory=list)


@dataclass
class ValidationIssue:
    code: str
    path: str
    message: str


@dataclass
class ValidationReport:
    valid: bool
    errors: list[ValidationIssue] = field(default_factory=list)
    warnings: list[ValidationIssue] = field(default_factory=list)
    summary: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "errors": [{"code": e.code, "path": e.path, "message": e.message} for e in self.errors],
            "warnings": [{"code": w.code, "path": w.path, "message": w.message} for w in self.warnings],
            "summary": self.summary,
        }


def validate_draft_package(raw: dict[str, Any]) -> ValidationReport:
    """Deterministically validate a chapter draft package before reviewer queue intake."""
    errors: list[ValidationIssue] = []
    warnings: list[ValidationIssue] = []

    if not isinstance(raw, dict):
        return ValidationReport(valid=False, errors=[ValidationIssue("invalid_type", "$", "Draft package must be a dict.")])

    # Hard block against self-approval anywhere in the payload
    if raw.get("status") == "approved":
        errors.append(ValidationIssue("approval_forbidden", "status", "Draft pipeline cannot emit status='approved'."))
    for i, t in enumerate(raw.get("topics") or []):
        if isinstance(t, dict) and t.get("status") == "approved":
            errors.append(ValidationIssue("approval_forbidden", f"topics[{i}].status", "Topics cannot be auto-approved."))
    for i, q in enumerate(raw.get("questions") or []):
        if isinstance(q, dict) and q.get("status") == "approved":
            errors.append(ValidationIssue("approval_forbidden", f"questions[{i}].status", "Questions cannot be auto-approved."))

    try:
        pkg = ChapterDraftPackage.model_validate(raw)
    except Exception as exc:
        errors.append(ValidationIssue("schema_error", "$", str(exc)))
        return ValidationReport(valid=False, errors=errors, warnings=warnings)

    # Duplicate topic slugs check
    seen_slugs: set[str] = set()
    for i, t in enumerate(pkg.topics):
        key = t.slug.strip().lower()
        if key in seen_slugs:
            errors.append(ValidationIssue("duplicate_topic_slug", f"topics[{i}].slug", f"Duplicate topic slug '{t.slug}'."))
        seen_slugs.add(key)
        if not t.misconceptions:
            warnings.append(ValidationIssue("missing_misconceptions", f"topics[{i}].misconceptions", f"Topic '{t.slug}' has no misconceptions listed yet."))

    # Question checks: duplicate prompt, valid topic_slug, numeric unit/value, mcq options
    seen_prompts: set[str] = set()
    for i, q in enumerate(pkg.questions):
        norm_p = " ".join(q.prompt.lower().split())
        if norm_p in seen_prompts:
            errors.append(ValidationIssue("duplicate_question", f"questions[{i}].prompt", "Duplicate practice question prompt."))
        seen_prompts.add(norm_p)
        if q.topic_slug.strip().lower() not in seen_slugs:
            errors.append(ValidationIssue("orphan_topic_slug", f"questions[{i}].topic_slug", f"Unknown topic_slug '{q.topic_slug}'."))
        if q.qtype == "numeric":
            if q.expected_numeric is None:
                errors.append(ValidationIssue("missing_expected_numeric", f"questions[{i}].expected_numeric", "Numeric question requires expected_numeric."))
            if not (q.unit or "").strip():
                warnings.append(ValidationIssue("missing_unit", f"questions[{i}].unit", "Numeric question has no unit specified (confirm dimensionless or add SI unit)."))
        elif q.qtype == "mcq":
            if not q.options or len(q.options) < 2:
                errors.append(ValidationIssue("missing_mcq_options", f"questions[{i}].options", "MCQ question requires at least 2 options."))
            if not q.correct_option_id:
                errors.append(ValidationIssue("missing_correct_option", f"questions[{i}].correct_option_id", "MCQ question requires correct_option_id."))

    summary = {
        "subject": pkg.subject,
        "class_level": pkg.class_level,
        "chapter_title": pkg.chapter_title,
        "topic_count": len(pkg.topics),
        "question_count": len(pkg.questions),
        "all_draft_or_review": True,
    }
    return ValidationReport(valid=len(errors) == 0, errors=errors, warnings=warnings, summary=summary)


def build_draft_package(
    *,
    subject: str,
    class_level: int,
    chapter_title: str,
    provenance: str,
    topics: list[dict[str, Any]],
    questions: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], ValidationReport]:
    """Assemble and deterministically validate a draft-only chapter package for any PCMB chapter."""
    raw: dict[str, Any] = {
        "subject": subject.strip().lower(),
        "class_level": class_level,
        "chapter_title": chapter_title.strip(),
        "provenance": provenance.strip(),
        "status": "draft",
        "topics": topics,
        "questions": questions or [],
    }
    report = validate_draft_package(raw)
    return raw, report


def laws_of_motion_to_package() -> tuple[dict[str, Any], ValidationReport]:
    """Adapt the existing Laws of Motion PoC module into the reusable batch pipeline."""
    from app.content.draft_laws_of_motion import (
        DRAFT_PRACTICE_QUESTIONS,
        DRAFT_TOPICS,
        LAWS_OF_MOTION_CHAPTER_TITLE,
        LAWS_OF_MOTION_CLASS_LEVEL,
        LAWS_OF_MOTION_PROVENANCE,
        LAWS_OF_MOTION_SUBJECT_SLUG,
    )
    return build_draft_package(
        subject=LAWS_OF_MOTION_SUBJECT_SLUG,
        class_level=LAWS_OF_MOTION_CLASS_LEVEL,
        chapter_title=LAWS_OF_MOTION_CHAPTER_TITLE,
        provenance=LAWS_OF_MOTION_PROVENANCE,
        topics=DRAFT_TOPICS,
        questions=DRAFT_PRACTICE_QUESTIONS,
    )


def import_draft_package(db: Any, raw: dict[str, Any], authored_by: str = "authoring_pipeline") -> dict[str, Any]:
    """Idempotently persist a validated ChapterDraftPackage into existing DB tables as DRAFT only.

    - Validates via validate_draft_package() before any DB write.
    - Rejects self-approval, missing provenance, duplicate slugs, and invalid schemas.
    - Never creates duplicate topics or questions on repeated imports.
    - Never marks any topic, lesson, or question as approved or available to students.
    """
    import hashlib
    from sqlalchemy import select
    from app.models import (
        Availability,
        Chapter,
        ContentStatus,
        Question,
        QuestionKind,
        QuestionType,
        Subject,
        Topic,
        TopicContent,
    )

    report = validate_draft_package(raw)
    if not report.valid:
        return {"imported": False, "validation": report.to_dict()}

    pkg = ChapterDraftPackage.model_validate(raw)
    subj = db.scalars(select(Subject).where(Subject.slug == pkg.subject)).first()
    if subj is None:
        raise LookupError(f"Subject '{pkg.subject}' not found in syllabus.")
    chapter = db.scalars(
        select(Chapter).where(
            Chapter.subject_id == subj.id,
            Chapter.class_level == pkg.class_level,
            Chapter.title.ilike(pkg.chapter_title.strip()),
        )
    ).first()
    if chapter is None:
        raise LookupError(
            f"Chapter '{pkg.chapter_title}' (Class {pkg.class_level} {pkg.subject}) not found in syllabus."
        )

    topics_created = 0
    topics_skipped = 0
    questions_created = 0
    questions_skipped = 0
    slug_to_topic: dict[str, Topic] = {}

    for t in pkg.topics:
        existing_topic = db.scalars(
            select(Topic).where(Topic.chapter_id == chapter.id, Topic.slug == t.slug)
        ).first()
        if existing_topic is not None:
            slug_to_topic[t.slug.strip().lower()] = existing_topic
            topics_skipped += 1
            continue
        topic_row = Topic(
            chapter_id=chapter.id,
            order=t.order,
            slug=t.slug,
            title=t.title,
            availability=Availability.under_development,
        )
        db.add(topic_row)
        db.flush()
        body = {
            "summary": t.summary,
            "learning_objectives": t.learning_objectives,
            "sections": [
                {"type": "text", "heading": "Summary", "content": t.summary},
                *([{"type": "key_points", "items": t.misconceptions}] if t.misconceptions else []),
                *([{"type": "note", "text": "Assumptions: " + "; ".join(t.assumptions)}] if t.assumptions else []),
                *t.worked_examples,
            ],
        }
        db.add(
            TopicContent(
                topic_id=topic_row.id,
                language="en",
                version=1,
                status=ContentStatus.draft,
                body=body,
                sources={"provenance": t.sources, "package_provenance": pkg.provenance},
                authored_by=authored_by[:120],
            )
        )
        slug_to_topic[t.slug.strip().lower()] = topic_row
        topics_created += 1

    for idx, q in enumerate(pkg.questions, start=1):
        topic_row = slug_to_topic[q.topic_slug.strip().lower()]
        digest = hashlib.sha256(f"{q.topic_slug.lower()}|{q.prompt.strip().lower()}".encode("utf-8")).hexdigest()[:12]
        q_slug = f"draft-{digest}"
        existing_q = db.scalars(
            select(Question).where(
                Question.topic_id == topic_row.id,
                Question.kind == QuestionKind.practice,
                Question.slug == q_slug,
                Question.language == "en",
                Question.version == 1,
            )
        ).first()
        if existing_q is not None:
            questions_skipped += 1
            continue
        db.add(
            Question(
                topic_id=topic_row.id,
                kind=QuestionKind.practice,
                qtype=QuestionType.numeric if q.qtype == "numeric" else QuestionType.mcq,
                slug=q_slug,
                order=idx,
                language="en",
                version=1,
                status=ContentStatus.draft,
                prompt=q.prompt,
                options=q.options,
                correct_option=q.correct_option_id,
                numeric_answer=q.expected_numeric,
                tolerance=0.01 if q.qtype == "numeric" else None,
                unit=q.unit,
                explanation=q.explanation,
                source_note=q.sources[0][:300],
                difficulty=None,
            )
        )
        questions_created += 1

    db.commit()
    return {
        "imported": True,
        "chapter_id": chapter.id,
        "chapter_title": chapter.title,
        "status": "draft",
        "topics_created": topics_created,
        "topics_skipped": topics_skipped,
        "questions_created": questions_created,
        "questions_skipped": questions_skipped,
        "validation": report.to_dict(),
    }
