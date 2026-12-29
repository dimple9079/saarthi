"""Idempotent seed: curriculum structure, approved and review-gated showcase content, and demo accounts.

Run: python -m app.seed.run
"""
import importlib
import re
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    Subject,
    Topic,
    TopicContent,
    User,
)
from app.seed.curriculum import CHAPTERS, SHOWCASE, SUBJECTS, SYLLABUS_SESSION
from app.security import hash_password

AUTHOR = "SAARTHI content team (original explanations, AI-assisted drafting)"
REVIEWER = "SAARTHI build team: checked against NCERT text and CBSE syllabus (independent teacher review pending)"
CONTENT_VERSION = 1

REQUIRED_PROVENANCE = ("title", "publisher", "url")


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def validate_provenance(sources: list[dict]) -> bool:
    return bool(sources) and all(all(src.get(k) for k in REQUIRED_PROVENANCE) for src in sources)


def upsert_content(db: Session, topic: Topic, language: str, body: dict, sources: list[dict], status: ContentStatus, notes: str | None) -> ContentStatus:
    existing = db.scalars(
        select(TopicContent).where(
            TopicContent.topic_id == topic.id, TopicContent.language == language, TopicContent.version == CONTENT_VERSION
        )
    ).first()
    # Approval gate at seed time: content without complete provenance can never be approved.
    if status == ContentStatus.approved and not validate_provenance(sources):
        status = ContentStatus.draft
    # New authored versions enter review; only an independent reviewer can release them.
    seed_status = ContentStatus.review if CONTENT_VERSION > 1 and status == ContentStatus.approved else status
    approved = seed_status == ContentStatus.approved
    fields = dict(
        body=body,
        sources=sources,
        status=seed_status,
        authored_by=AUTHOR,
        review_notes=notes,
        reviewed_by=REVIEWER if approved else None,
        reviewed_at=datetime.now(UTC) if approved else None,
    )
    if existing:
        if existing.status == ContentStatus.approved:
            # Approved content is immutable. Authors must increment CONTENT_VERSION to publish edits.
            immutable_fields = ("body", "sources", "authored_by", "review_notes")
            changed = [name for name in immutable_fields if getattr(existing, name) != fields[name]]
            if changed:
                raise ValueError(
                    f"Approved lesson {topic.id}/{language}/v{CONTENT_VERSION} is immutable; "
                    "increment CONTENT_VERSION to create a new reviewable version."
                )
            return existing.status
        for k, v in fields.items():
            setattr(existing, k, v)
        return seed_status
    db.add(TopicContent(topic_id=topic.id, language=language, version=CONTENT_VERSION, **fields))
    return seed_status


def upsert_questions(db: Session, topic: Topic, by_kind: dict, source_module: str, requires_independent_review: bool = False) -> int:
    n = 0
    for kind, items in by_kind.items():
        for order, q in enumerate(items, start=1):
            existing = db.scalars(
                select(Question).where(
                    Question.topic_id == topic.id, Question.kind == QuestionKind(kind), Question.slug == q["slug"],
                    Question.language == "en", Question.version == CONTENT_VERSION,
                )
            ).first()
            qtype = QuestionType(q["qtype"])
            accepted_answers = q.get("accepted_answers")
            if qtype == QuestionType.short_answer and (
                not isinstance(accepted_answers, list)
                or not accepted_answers
                or any(
                    not isinstance(answer, str) or not answer.strip() or len(answer) > 100
                    for answer in accepted_answers
                )
            ):
                raise ValueError(f"Short-answer question {q['slug']} needs accepted answers up to 100 characters.")
            desired = {
                "order": order,
                "qtype": qtype,
                "prompt": q["prompt"],
                "options": q.get("options"),
                "accepted_answers": accepted_answers if qtype == QuestionType.short_answer else None,
                "correct_option": q.get("correct_option"),
                "numeric_answer": q.get("numeric_answer"),
                "tolerance": q.get("tolerance"),
                "unit": q.get("unit"),
                "explanation": q["explanation"],
                "source_note": "Original SAARTHI question aligned to the lesson for this topic.",
            }
            if existing and existing.status == ContentStatus.approved:
                changed = [name for name, value in desired.items() if getattr(existing, name) != value]
                if changed:
                    raise ValueError(
                        f"Approved question {topic.id}/{kind}/{q['slug']}/v{CONTENT_VERSION} is immutable; "
                        "increment CONTENT_VERSION to create a new reviewed version."
                    )
                n += 1
                continue
            row = existing or Question(
                topic_id=topic.id, kind=QuestionKind(kind), slug=q["slug"],
                language="en", version=CONTENT_VERSION,
            )
            for name, value in desired.items():
                setattr(row, name, value)
            row.status = ContentStatus.review if (CONTENT_VERSION > 1 or requires_independent_review) else ContentStatus.approved
            db.add(row)
            n += 1
    return n

def seed(db: Session) -> dict:
    subjects = {}
    for slug, name, name_hi, order in SUBJECTS:
        s = db.scalars(select(Subject).where(Subject.slug == slug)).first() or Subject(slug=slug)
        s.name, s.name_hi, s.sort_order = name, name_hi, order
        db.add(s)
        subjects[slug] = s
    db.flush()

    counts = {"chapters": 0, "topics": 0, "approved": 0, "in_review": 0}
    for (subj, level), titles in CHAPTERS.items():
        for number, title in enumerate(titles, start=1):
            if title is None:
                continue  # NCERT chapter merged into the previous showcase chapter
            slug = slugify(title)
            ch = db.scalars(
                select(Chapter).where(
                    Chapter.subject_id == subjects[subj].id, Chapter.class_level == level, Chapter.slug == slug
                )
            ).first() or Chapter(subject_id=subjects[subj].id, class_level=level, slug=slug)
            ch.number, ch.title, ch.syllabus_session = number, title, SYLLABUS_SESSION
            meta = SHOWCASE.get((subj, level, title))
            requires_independent_review = bool(meta and meta.get("requires_independent_review"))
            if meta:
                # Never unpublish a chapter that has already passed its independent review.
                if not requires_independent_review or ch.availability != Availability.available:
                    ch.availability = Availability.under_development if requires_independent_review else Availability.available
            else:
                ch.availability = Availability.coming_soon
            if meta:
                ch.title_hi = meta["title_hi"]
                ch.unit_label = meta["unit_label"]
                ch.textbook_reference = meta["textbook_reference"]
                ch.summary = meta["summary"]
            db.add(ch)
            db.flush()
            counts["chapters"] += 1
            if not meta:
                continue
            module = importlib.import_module(f"app.seed.content.{meta['module']}")
            for order, (tslug, ttitle, ttitle_hi) in enumerate(meta["topics"], start=1):
                t = db.scalars(select(Topic).where(Topic.chapter_id == ch.id, Topic.slug == tslug)).first() or Topic(
                    chapter_id=ch.id, slug=tslug
                )
                t.order, t.title, t.title_hi = order, ttitle, ttitle_hi
                t.availability = (
                    Availability.available
                    if not requires_independent_review or ch.availability == Availability.available
                    else Availability.under_development
                )
                db.add(t)
                db.flush()
                counts["topics"] += 1
                requested_status = ContentStatus.review if requires_independent_review else ContentStatus.approved
                lesson_status = upsert_content(
                    db, t, "en", module.TOPICS[tslug], module.SOURCES,
                    requested_status, meta["review_notes"].get(tslug),
                )
                if lesson_status == ContentStatus.approved:
                    counts["approved"] += 1
                elif lesson_status == ContentStatus.review:
                    counts["in_review"] += 1
                qmod_name = meta.get("questions_module")
                if qmod_name:
                    qmod = importlib.import_module(f"app.seed.content.{qmod_name}")
                    counts["questions"] = counts.get("questions", 0) + upsert_questions(db, t, qmod.QUESTIONS.get(tslug, {}), qmod_name, requires_independent_review)
                if tslug == "position-and-displacement":
                    upsert_content(
                        db, t, "hi", module.T_POSITION_HI_DRAFT, module.SOURCES, ContentStatus.review,
                        "Machine-assisted Hindi translation; awaiting human review of scientific terminology. Not visible to students.",
                    )
                    counts["in_review"] += 1

    seed_users(db)
    db.commit()
    return counts


def seed_users(db: Session) -> None:
    settings = get_settings()
    # Demo student/reviewer accounts are development and test fixtures, never production identities.
    if settings.environment == "production":
        return
    demo_pw = settings.demo_password
    users = [
        ("demo.student@saarthi.app", "Demo Student", Role.student, 11),
        ("demo.reviewer@saarthi.app", "Demo Reviewer", Role.reviewer, None),
    ]
    for email, name, role, level in users:
        u = db.scalars(select(User).where(User.email == email)).first()
        if u is None:
            db.add(User(email=email, display_name=name, role=role, class_level=level, password_hash=hash_password(demo_pw)))


def reset_demo_progress(db: Session) -> int:
    from sqlalchemy import delete

    from app.models import AIQueryLog, AssessmentAttempt, PracticeAnswer, TopicProgress

    ids = db.scalars(select(User.id).where(User.email.like("demo.%@saarthi.app"))).all()
    n = 0
    for model in (TopicProgress, PracticeAnswer, AssessmentAttempt, AIQueryLog):
        n += db.execute(delete(model).where(model.user_id.in_(ids))).rowcount
    db.commit()
    return n


if __name__ == "__main__":
    import sys

    with SessionLocal() as session:
        print(seed(session))
        if "--reset-demo-progress" in sys.argv:
            print({"demo_progress_rows_deleted": reset_demo_progress(session)})
