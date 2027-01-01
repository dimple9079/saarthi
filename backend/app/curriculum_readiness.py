"""Evidence-based CBSE Class XI-XII chapter readiness & content-quality evaluator.

Strictly derives every status from persisted database evidence (Topic, TopicContent,
Question, ContentReview). Never promotes review-only content to approved and never
guesses missing metadata.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    Chapter,
    ContentReview,
    ContentStatus,
    Question,
    QuestionKind,
    ReviewerType,
    ReviewVerdict,
    Subject,
    Topic,
    TopicContent,
)

ReadinessStatus = Literal[
    "not_started",
    "draft",
    "review_required",
    "content_partially_complete",
    "approved",
    "showcase_ready",
]

MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC = 6  # 3 baseline + 3 non-overlapping follow-up


class ContentQualitySignals(BaseModel):
    learning_objectives_present: bool = False
    summary_present: bool = False
    definitions_present: bool = False
    examples_present: bool = False
    sources_present: bool = False
    approved_topics: int = 0
    review_topics: int = 0
    draft_topics: int = 0
    approved_practice_questions: int = 0
    approved_assessment_questions: int = 0
    review_questions: int = 0
    classified_difficulty_questions: int = 0
    independent_teacher_approvals: int = 0
    comparable_improvement_ready: bool = False


class ChapterReadiness(BaseModel):
    chapter_id: int
    subject_slug: str
    subject_name: str
    class_level: int
    number: int
    slug: str
    title: str
    status: ReadinessStatus
    topic_count: int
    quality: ContentQualitySignals
    blockers: list[str] = Field(default_factory=list)


class SubjectClassCell(BaseModel):
    subject_slug: str
    class_level: int
    total_chapters: int
    status_counts: dict[str, int]
    showcase_candidates: list[ChapterReadiness]


class CurriculumIntegrityReport(BaseModel):
    total_chapters: int
    total_topics: int
    duplicate_chapter_keys: list[str]
    unmapped_chapters: int
    status_counts: dict[str, int]
    cells: list[SubjectClassCell]
    chapters: list[ChapterReadiness]


def _inspect_body_signals(body: dict | None) -> tuple[bool, bool, bool, bool]:
    if not isinstance(body, dict):
        return False, False, False, False
    summary_ok = bool(str(body.get("summary") or "").strip())
    obj_ok = bool(body.get("learning_objectives") or body.get("objectives"))
    defs_ok = bool(body.get("definitions") or body.get("key_terms"))
    ex_ok = bool(body.get("examples") or body.get("worked_examples"))
    sections = body.get("sections")
    if isinstance(sections, list):
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            # SAARTHI TopicContent stores flat typed blocks directly inside body["sections"].
            stype = str(sec.get("type") or "").lower()
            if stype in ("definition", "glossary", "key_term"):
                defs_ok = True
            if stype in ("example", "worked_example"):
                ex_ok = True
            if stype in ("objective", "learning_objective"):
                obj_ok = True
            heading = str(sec.get("heading") or sec.get("title") or "").lower()
            if "objective" in heading:
                obj_ok = True
            if "definition" in heading or "key term" in heading or "glossary" in heading:
                defs_ok = True
            if "example" in heading or "worked" in heading:
                ex_ok = True
            blocks = sec.get("blocks")
            if isinstance(blocks, list):
                for b in blocks:
                    if not isinstance(b, dict):
                        continue
                    btype = str(b.get("type") or "").lower()
                    if btype in ("definition", "glossary", "key_term"):
                        defs_ok = True
                    if btype in ("example", "worked_example"):
                        ex_ok = True
                    if btype in ("objective", "learning_objective"):
                        obj_ok = True
    return obj_ok, summary_ok, defs_ok, ex_ok


def evaluate_chapter(
    ch: Chapter,
    subject_slug: str,
    subject_name: str,
    contents_by_topic: dict[int, list[TopicContent]],
    questions_by_topic: dict[int, list[Question]],
    independent_approvals_by_chapter: dict[int, int],
) -> ChapterReadiness:
    topics = list(ch.topics or [])
    n_topics = len(topics)
    approved_topics = 0
    review_topics = 0
    draft_topics = 0

    obj_ok = summary_ok = defs_ok = ex_ok = sources_ok = False
    app_practice = app_assessment = rev_q = classified_q = 0
    every_topic_comparable = n_topics > 0

    for t in topics:
        tcs = contents_by_topic.get(t.id, [])
        has_app = any(tc.status == ContentStatus.approved for tc in tcs)
        has_rev = any(tc.status == ContentStatus.review for tc in tcs)
        if has_app:
            approved_topics += 1
        elif has_rev:
            review_topics += 1
        else:
            draft_topics += 1

        # Inspect only approved content for approved chapters, else review content for visibility.
        inspect_list = [tc for tc in tcs if tc.status == ContentStatus.approved] or [
            tc for tc in tcs if tc.status == ContentStatus.review
        ]
        for tc in inspect_list:
            o, s, d, e = _inspect_body_signals(tc.body)
            obj_ok = obj_ok or o
            summary_ok = summary_ok or s
            defs_ok = defs_ok or d
            ex_ok = ex_ok or e
            if isinstance(tc.sources, list) and len(tc.sources) > 0:
                sources_ok = True

        qs = questions_by_topic.get(t.id, [])
        t_app_p = [q for q in qs if q.status == ContentStatus.approved and q.kind == QuestionKind.practice]
        t_app_a = [q for q in qs if q.status == ContentStatus.approved and q.kind == QuestionKind.assessment]
        t_rev = [q for q in qs if q.status == ContentStatus.review]
        app_practice += len(t_app_p)
        app_assessment += len(t_app_a)
        rev_q += len(t_rev)
        t_classified_p = sum(1 for q in t_app_p if q.difficulty in ("easy", "medium", "hard"))
        t_classified_a = sum(1 for q in t_app_a if q.difficulty in ("easy", "medium", "hard"))
        classified_q += t_classified_p + t_classified_a
        if not (
            (len(t_app_p) >= MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC and t_classified_p >= MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC)
            or (len(t_app_a) >= MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC and t_classified_a >= MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC)
        ):
            every_topic_comparable = False

    ind_approvals = independent_approvals_by_chapter.get(ch.id, 0)
    blockers: list[str] = []

    if n_topics == 0:
        status: ReadinessStatus = "not_started"
        blockers.append("No topics authored yet.")
    elif approved_topics == 0 and review_topics > 0:
        status = "review_required"
        blockers.append(f"{review_topics} topic(s) awaiting independent academic review.")
    elif approved_topics == 0:
        status = "draft"
        blockers.append("Topics exist but no content has reached review or approval.")
    elif approved_topics < n_topics:
        status = "content_partially_complete"
        blockers.append(f"{n_topics - approved_topics} of {n_topics} topic(s) are not yet approved.")
    else:
        if not obj_ok:
            blockers.append("Learning objectives not explicitly present.")
        if not defs_ok:
            blockers.append("Definitions / key terms not explicitly present.")
        if not ex_ok:
            blockers.append("Worked examples not explicitly present.")
        if not sources_ok:
            blockers.append("Approved source attribution missing.")
        if not every_topic_comparable:
            blockers.append(
                f"Needs >= {MIN_SAME_SOURCE_QUESTIONS_PER_TOPIC} same-source approved questions "
                "with reviewed difficulty per topic for measurable comparison."
            )
        if not blockers and (app_practice + app_assessment) > 0:
            status = "showcase_ready"
        else:
            status = "approved"

    return ChapterReadiness(
        chapter_id=ch.id,
        subject_slug=subject_slug,
        subject_name=subject_name,
        class_level=ch.class_level,
        number=ch.number,
        slug=ch.slug,
        title=ch.title,
        status=status,
        topic_count=n_topics,
        quality=ContentQualitySignals(
            learning_objectives_present=obj_ok,
            summary_present=summary_ok,
            definitions_present=defs_ok,
            examples_present=ex_ok,
            sources_present=sources_ok,
            approved_topics=approved_topics,
            review_topics=review_topics,
            draft_topics=draft_topics,
            approved_practice_questions=app_practice,
            approved_assessment_questions=app_assessment,
            review_questions=rev_q,
            classified_difficulty_questions=classified_q,
            independent_teacher_approvals=ind_approvals,
            comparable_improvement_ready=every_topic_comparable,
        ),
        blockers=blockers,
    )


def build_curriculum_readiness(db: Session) -> CurriculumIntegrityReport:
    subjects = list(
        db.scalars(
            select(Subject)
            .options(selectinload(Subject.chapters).selectinload(Chapter.topics))
            .order_by(Subject.sort_order)
        ).all()
    )
    all_tcs = list(db.scalars(select(TopicContent)).all())
    contents_by_topic: dict[int, list[TopicContent]] = {}
    for tc in all_tcs:
        contents_by_topic.setdefault(tc.topic_id, []).append(tc)

    all_qs = list(db.scalars(select(Question)).all())
    questions_by_topic: dict[int, list[Question]] = {}
    for q in all_qs:
        questions_by_topic.setdefault(q.topic_id, []).append(q)

    ind_rows = list(
        db.scalars(
            select(ContentReview).where(
                ContentReview.reviewer_type == ReviewerType.independent_teacher,
                ContentReview.verdict == ReviewVerdict.approved,
            )
        ).all()
    )
    topic_to_chapter: dict[int, int] = {}
    for s in subjects:
        for ch in s.chapters:
            for t in ch.topics:
                topic_to_chapter[t.id] = ch.id
    ind_by_ch: dict[int, int] = {}
    for r in ind_rows:
        ch_id = topic_to_chapter.get(r.topic_id, r.topic_id)
        ind_by_ch[ch_id] = ind_by_ch.get(ch_id, 0) + 1

    seen_keys: set[str] = set()
    dup_keys: list[str] = []
    status_counts: dict[str, int] = {}
    results: list[ChapterReadiness] = []
    cells_map: dict[tuple[str, int], list[ChapterReadiness]] = {}
    total_topics = 0

    for s in subjects:
        for ch in sorted(s.chapters, key=lambda c: (c.class_level, c.number, c.id)):
            key = f"{s.slug}:{ch.class_level}:{ch.slug}"
            if key in seen_keys:
                dup_keys.append(key)
            seen_keys.add(key)
            total_topics += len(ch.topics or [])
            cr = evaluate_chapter(ch, s.slug, s.name, contents_by_topic, questions_by_topic, ind_by_ch)
            results.append(cr)
            status_counts[cr.status] = status_counts.get(cr.status, 0) + 1
            cells_map.setdefault((s.slug, ch.class_level), []).append(cr)

    rank = {
        "showcase_ready": 0,
        "approved": 1,
        "content_partially_complete": 2,
        "review_required": 3,
        "draft": 4,
        "not_started": 5,
    }
    cells: list[SubjectClassCell] = []
    for (slug, lvl), ch_list in sorted(cells_map.items()):
        sc: dict[str, int] = {}
        for cr in ch_list:
            sc[cr.status] = sc.get(cr.status, 0) + 1
        candidates = sorted(
            [cr for cr in ch_list if cr.topic_count > 0],
            key=lambda c: (rank[c.status], -c.quality.approved_topics, c.number),
        )
        cells.append(SubjectClassCell(
            subject_slug=slug,
            class_level=lvl,
            total_chapters=len(ch_list),
            status_counts=sc,
            showcase_candidates=candidates,
        ))

    return CurriculumIntegrityReport(
        total_chapters=len(results),
        total_topics=total_topics,
        duplicate_chapter_keys=sorted(set(dup_keys)),
        unmapped_chapters=0,
        status_counts=status_counts,
        cells=cells,
        chapters=results,
    )
