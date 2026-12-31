"""Controlled Context-Aware Voice AI Agent router.

Maps natural English, Hindi, Hinglish, or Marathi utterances that the fast local rule-based
parser did not recognise into a single validated, safe navigation/learning action using the
configured LLM provider (reusing OpenAICompatibleProvider).

Safety invariants:
- Only approved topics from the database may be opened or targeted.
- Consequential actions (submit, logout, logout_all, delete) are never executed by the agent.
- Arbitrary LLM-generated code, SQL, or unrestricted application actions are never permitted.
- Credentials/passwords are never requested or returned.
- Temporary conversation history is kept strictly separate from academic progress/assessment state.
- Any provider error, timeout, or invalid JSON falls back cleanly to action="unknown".
"""
import json
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app import ratelimit
from app.ai.llm import ChatMessage, LLMUnavailable, get_provider
from app.content_access import topic_ids_with_approved_content
from app.db import get_db
from app.deps import require_student
from app.models import Chapter, Topic, User
from app.stem.math_speech import MathSpeechError, expression_result

router = APIRouter(prefix="/api/agent", tags=["agent"])

RATE_LIMIT = 30  # agent commands per user per minute

ALLOWED_ACTIONS = {
    "open_topic",
    "open_subject",
    "open_practice",
    "open_assessment",
    "open_formats",
    "ask_teacher",
    "start_lesson",
    "resume_lesson",
    "next_section",
    "previous_section",
    "mark_complete",
    "read_question",
    "next_question",
    "previous_question",
    "read_options",
    "pause_speaking",
    "resume_speaking",
    "stop_speaking",
    "repeat",
    "progress",
    "adaptive_recommendations",
    "resume_last_lesson",
    "open_exams",
    "open_stem",
    "stem_solve",
    "stem_resume",
    "stem_history",
    "create_mock_exam",
    "resume_mock_exam",
    "exam_time_remaining",
    "exam_status",
    "explain_graph",
    "graph_axes",
    "graph_next_point",
    "graph_prev_point",
    "graph_extrema",
    "graph_slope",
    "graph_intersection",
    "graph_compare",
    "graph_simple",
    "math_read_all",
    "math_explain_current",
    "math_enter_inside",
    "math_go_out",
    "math_next",
    "math_previous",
    "math_where_am_i",
    "math_reset",
    "dashboard",
    "settings",
    "go_back",
    "help",
    "unknown",
}
ALLOWED_SUBJECTS = {"physics", "chemistry", "mathematics", "biology"}

AGENT_SYSTEM_PROMPT = """You are the context-aware voice agent inside SAARTHI, an accessible STEM learning app for blind CBSE Class XI-XII Science students.

Convert the student's natural utterance (English, Hindi, Hinglish, or Marathi) into EXACTLY ONE JSON object with no markdown fences and no extra text:
{{
  "action": one of {actions},
  "topic_id": integer from the approved list below or null,
  "subject": "physics" | "chemistry" | "mathematics" | "biology" or null,
  "class_level": 11 | 12 or null,
  "question": string or null,
  "stem_params": object or null,
  "reply": short natural spoken confirmation (max 20 words) in language "{lang}"
}}

Rules:
- Use ONLY topic_id values listed below. Never invent a topic_id.
- Use the current learning context below so the student does NOT need to repeat the chapter or topic.
- Treat recent conversation turns ONLY as temporary conversational context (not as verified academic mastery).
- If the student asks an academic question, doubt, clarification, or example request (e.g., "what is...", "explain...", "samjhao...", "mujhe ye samajh nahi aaya", "ek example se samjhao", "isko aur simple karo"), use action="ask_teacher", put a clear standalone question in "question", and set topic_id to the current or clearly referenced approved topic_id.
- If the student wants to open/study a specific topic (e.g., "matrices khol do", "mujhe acceleration padhna hai"), use action="open_topic" and set topic_id.
- If the student wants to practise a topic, use action="open_practice" (set topic_id if named).
- If the student wants to take a test/assessment, use action="open_assessment" (set topic_id if named).
- If the student wants Braille files or tactile diagrams, use action="open_formats" (set topic_id if named).
- If the student asks to pause/stop/continue/repeat speaking or narration, use "pause_speaking", "stop_speaking", "resume_speaking", or "repeat".
- If the student wants to hear/read the current question, next/previous question, or MCQ options, use "read_question", "next_question", "previous_question", or "read_options".
- If the student wants the next/previous lesson section, use "next_section" or "previous_section".
- If the student wants to know what to study next, their weak areas, or revision recommendations, use action="adaptive_recommendations".
- If the student wants to open the mock exams page, use action="open_exams".
- If the student wants to open the deterministic STEM Lab (without giving specific numbers/equation), use action="open_stem".
- If the student wants to continue or repeat their previous STEM problem/solution, use action="stem_resume".
- If the student asks to see or hear their STEM problem history, use action="stem_history".
- If the student gives a concrete STEM problem with values to solve directly in conversation, use action="stem_solve" and set "stem_params" to the matching solver object (NEVER compute the answer yourself in "reply"). Supported "problem_type" values in stem_params:
  - math_expression: {{"problem_type":"math_expression","expression":"..."}}
  - math_quadratic: {{"problem_type":"math_quadratic","a":num,"b":num,"c":num}}
  - math_derivative: {{"problem_type":"math_derivative","coefficients":[c0,c1,...],"evaluate_at":num_or_null}}
  - physics_kinematics: {{"problem_type":"physics_kinematics","u":num,"a":num,"t":num}} (or u,v,a)
  - physics_ohms_law: {{"problem_type":"physics_ohms_law","voltage":num,"resistance":num}} (any 2 of voltage,current,resistance)
  - physics_force: {{"problem_type":"physics_force","mass_kg":num,"acceleration_ms2":num}}
  - chemistry_balance: {{"problem_type":"chemistry_balance","equation":"Fe + O2 -> Fe2O3"}}
  - chemistry_half_life: {{"problem_type":"chemistry_half_life","order":0|1,"rate_constant":num,"initial_conc":num_or_null}}
  - biology_punnett: {{"problem_type":"biology_punnett","parent1":"Tt","parent2":"Tt"}}
  - graph_analyze: {{"problem_type":"graph_analyze","points":[[x,y],...],"x_label":"x","y_label":"y"}}
  If a concrete STEM problem is missing required values, return action="unknown" with ONE short clarification question in "reply" asking for the missing values.
- If the student asks to create or start a mock exam (e.g., "create a mock exam for Chemistry", "start my Physics mock exam"), use action="create_mock_exam" and set "subject" if named. If the request is ambiguous about which subject/chapters they want, return action="unknown" with ONE short clarification question asking which subject or chapters they want.
- If the student wants to resume an in-progress mock exam, use action="resume_mock_exam".
- If the student asks how much time is left/remaining in their exam, use action="exam_time_remaining".
- If the student asks about their exam status or exam readiness (e.g., "am I ready for my exam?"), use action="exam_status".
- If the student wants to resume their last/previous lesson (e.g., "Mujhe Physics ka last lesson continue karna hai", "Kal jahan chhoda tha wahin se continue karo"), use action="resume_last_lesson" and set "subject" if named.
- If the student refers to an ambiguous chapter or topic (e.g., "open that chapter we talked about", "wo wala topic kholo") and there is no matching context or conversation history, DO NOT guess resume_last_lesson or any topic_id; return action="unknown" with ONE short, natural clarification question in "reply" asking which chapter or topic they mean.
- If the student wants to explore or explain a graph on the lesson page, use "explain_graph", "graph_axes", "graph_next_point", "graph_prev_point", "graph_extrema", "graph_slope", "graph_intersection", "graph_compare", or "graph_simple".
- If the student wants to explore or navigate an equation/math expression step by step, use "math_read_all", "math_explain_current", "math_enter_inside", "math_go_out", "math_next", "math_previous", "math_where_am_i", or "math_reset".
- If the student asks for a hint without revealing the answer (e.g., "Is question ka hint do, answer mat batana"), use action="ask_teacher" and write a standalone question asking for a conceptual hint ONLY (never reveal the final answer).
- NEVER return actions for logout, submit, delete, database queries, code execution, or passwords. For those or anything unclear, return action="unknown" and reply="".

Current page: {current_path}
Current context:
{context_summary}
Approved topics:
{topics}"""


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=600)


ALLOWED_STEM_TYPES = {
    "math_expression",
    "math_quadratic",
    "math_derivative",
    "physics_kinematics",
    "physics_ohms_law",
    "physics_force",
    "chemistry_balance",
    "chemistry_half_life",
    "biology_punnett",
    "graph_analyze",
}
ALLOWED_STEM_KEYS = {
    "problem_type", "expression", "a", "b", "c", "coefficients", "evaluate_at",
    "u", "v", "t", "voltage", "current", "resistance", "mass_kg", "acceleration_ms2",
    "equation", "order", "rate_constant", "initial_conc", "parent1", "parent2",
    "points", "x_label", "y_label",
}


def _sanitize_stem_params(raw: object) -> dict | None:
    if not isinstance(raw, dict):
        return None
    pt = raw.get("problem_type")
    if not isinstance(pt, str) or pt not in ALLOWED_STEM_TYPES:
        return None
    out: dict = {"problem_type": pt}
    for k, val in raw.items():
        if k == "problem_type" or k not in ALLOWED_STEM_KEYS:
            continue
        if isinstance(val, bool) or val is None:
            continue
        if isinstance(val, (int, float)):
            out[k] = val
        elif isinstance(val, str) and len(val) <= 240:
            out[k] = val.strip()
        elif k == "coefficients" and isinstance(val, list) and len(val) <= 12:
            if all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in val):
                out[k] = val
        elif k == "points" and isinstance(val, list) and len(val) <= 200:
            pts = []
            for p in val:
                if (
                    isinstance(p, list) and len(p) == 2
                    and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in p)
                ):
                    pts.append([p[0], p[1]])
            if pts:
                out[k] = pts
    return out


ALLOWED_WORKFLOW_STEPS = {"open_topic", "open_practice", "open_assessment", "progress"}


class AgentContextIn(BaseModel):
    page: str | None = Field(default=None, max_length=40)
    class_level: int | None = None
    subject: str | None = Field(default=None, max_length=40)
    chapter_title: str | None = Field(default=None, max_length=160)
    topic_id: int | None = None
    topic_title: str | None = Field(default=None, max_length=160)
    section_index: int | None = None
    section_heading: str | None = Field(default=None, max_length=160)
    question_index: int | None = None
    question_count: int | None = None
    assessment_state: Literal["none", "in_progress", "submitted"] | None = None


class AgentIn(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    current_path: str = Field(default="/", max_length=200)
    response_language: Literal["en", "hi", "hinglish", "mr"] = "en"
    context: AgentContextIn | None = None
    history: list[HistoryTurn] = Field(default_factory=list, max_length=6)


class AgentOut(BaseModel):
    action: str
    topic_id: int | None = None
    topic_title: str | None = None
    subject: str | None = None
    class_level: int | None = None
    question: str | None = None
    reply: str = ""
    response_language: str | None = None
    plan: list[str] = Field(default_factory=list)
    stem_params: dict | None = None


def _extract_json(raw: str) -> dict | None:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not match:
        return None
    try:
        parsed = json.loads(match.group(0))
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        return None


def _format_context(ctx: AgentContextIn | None, topic_map: dict[int, Topic]) -> str:
    if not ctx:
        return "(none)"
    parts: list[str] = []
    if ctx.page:
        parts.append(f"page={ctx.page.strip()[:40]}")
    if ctx.class_level in (11, 12):
        parts.append(f"class={ctx.class_level}")
    if ctx.subject and ctx.subject.lower() in ALLOWED_SUBJECTS:
        parts.append(f"subject={ctx.subject.lower()}")
    if ctx.chapter_title:
        parts.append(f"chapter={ctx.chapter_title.strip()[:120]}")
    if ctx.topic_id is not None and ctx.topic_id in topic_map:
        t = topic_map[ctx.topic_id]
        parts.append(f"current_topic_id={t.id} ({t.title})")
    if ctx.section_index is not None and ctx.section_index >= -1:
        label = "overview" if ctx.section_index == -1 else f"section_{ctx.section_index + 1}"
        if ctx.section_heading:
            label += f" ({ctx.section_heading.strip()[:100]})"
        parts.append(f"lesson_section={label}")
    if ctx.question_index is not None and ctx.question_index >= 0:
        q = f"question_{ctx.question_index + 1}"
        if ctx.question_count is not None and ctx.question_count > 0:
            q += f"_of_{ctx.question_count}"
        parts.append(q)
    if ctx.assessment_state and ctx.assessment_state != "none":
        parts.append(f"assessment_state={ctx.assessment_state}")
    return "; ".join(parts) if parts else "(none)"


class MathParseIn(BaseModel):
    text: str = Field(min_length=1, max_length=240)


class MathParseOut(BaseModel):
    notation: str
    spoken: str
    mathml: str
    confirmation_required: bool = True


@router.post("/parse-math", response_model=MathParseOut)
def parse_math(data: MathParseIn, _: User = Depends(require_student)):
    """Safely parse a constrained spoken mathematical expression without eval or LLM grading."""
    try:
        parsed = expression_result(data.text)
    except MathSpeechError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    return MathParseOut(
        notation=parsed["notation"],
        spoken=parsed["spoken"],
        mathml=parsed["mathml"],
        confirmation_required=True,
    )


@router.post("/command", response_model=AgentOut)
def resolve_agent_command(
    data: AgentIn, db: Session = Depends(get_db), user: User = Depends(require_student)
) -> AgentOut:
    provider = get_provider()
    if provider.name == "none":
        return AgentOut(action="unknown", reply="")

    if not ratelimit.hit(db, "agent_cmd", str(user.id), RATE_LIMIT, 60):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many voice commands right now. Please wait a moment and try again.",
            headers={"Retry-After": "60"},
        )

    approved_ids = topic_ids_with_approved_content(db)
    topics = (
        db.scalars(
            select(Topic)
            .where(Topic.id.in_(approved_ids))
            .options(joinedload(Topic.chapter).joinedload(Chapter.subject))
            .order_by(Topic.id)
        ).unique().all()
        if approved_ids
        else []
    )
    topic_map = {t.id: t for t in topics}
    topic_lines = "\n".join(
        f"- id={t.id}: {t.title} ({t.chapter.subject.name} Class {t.chapter.class_level}, {t.chapter.title})"
        for t in topics
    ) or "(none)"

    system = AGENT_SYSTEM_PROMPT.format(
        actions=", ".join(sorted(ALLOWED_ACTIONS)),
        lang=data.response_language,
        current_path=data.current_path,
        context_summary=_format_context(data.context, topic_map),
        topics=topic_lines,
    )
    safe_history = [
        ChatMessage(t.role, t.content.strip()[:600])
        for t in data.history[-6:]
        if t.content.strip()
    ]
    try:
        raw = provider.complete(
            [ChatMessage("system", system), *safe_history, ChatMessage("user", data.text.strip())],
            max_tokens=220,
        )
    except LLMUnavailable:
        return AgentOut(action="unknown", reply="")

    parsed = _extract_json(raw)
    if not parsed:
        return AgentOut(action="unknown", reply="")

    action = str(parsed.get("action") or "unknown").strip()
    if action not in ALLOWED_ACTIONS:
        return AgentOut(action="unknown", reply="")

    topic_id = parsed.get("topic_id")
    valid_topic = None
    if isinstance(topic_id, int) and not isinstance(topic_id, bool) and topic_id in topic_map:
        valid_topic = topic_map[topic_id]
    elif topic_id is not None:
        # Never allow an unapproved or hallucinated topic_id.
        if action in ("open_topic", "open_practice", "open_assessment", "open_formats"):
            return AgentOut(action="unknown", reply="")
        topic_id = None

    # If the agent resolved an academic question without an explicit topic_id, retain the approved current topic context.
    if action == "ask_teacher" and valid_topic is None and data.context and data.context.topic_id in topic_map:
        valid_topic = topic_map[data.context.topic_id]

    subject = parsed.get("subject")
    if subject not in ALLOWED_SUBJECTS:
        subject = None

    class_level = parsed.get("class_level")
    if class_level not in (11, 12) or isinstance(class_level, bool):
        class_level = None

    question = parsed.get("question")
    question_clean = question.strip()[:500] if isinstance(question, str) and question.strip() else None

    reply = parsed.get("reply")
    reply_clean = reply.strip()[:200] if isinstance(reply, str) else ""

    raw_plan = parsed.get("plan")
    safe_plan: list[str] = []
    if isinstance(raw_plan, list):
        for step in raw_plan[:4]:
            step_name = str(step).strip() if isinstance(step, str) else ""
            if step_name in ALLOWED_WORKFLOW_STEPS and step_name not in safe_plan:
                safe_plan.append(step_name)
    if len(safe_plan) < 2:
        safe_plan = []

    if action in ("open_topic", "open_practice", "open_assessment", "open_formats") and valid_topic is None:
        return AgentOut(action="unknown", reply="")
    if action == "open_subject" and subject is None:
        return AgentOut(action="unknown", reply="")
    if action == "ask_teacher" and not question_clean:
        question_clean = data.text.strip()[:500]

    stem_params = _sanitize_stem_params(parsed.get("stem_params")) if action == "stem_solve" else None
    if action == "stem_solve" and stem_params is None:
        return AgentOut(action="unknown", reply="Please share the complete values or equation so I can solve it deterministically.")

    return AgentOut(
        action=action,
        topic_id=valid_topic.id if valid_topic else None,
        topic_title=valid_topic.title if valid_topic else None,
        subject=subject,
        class_level=class_level,
        question=question_clean,
        reply=reply_clean,
        response_language=data.response_language,
        plan=safe_plan,
        stem_params=stem_params,
    )
