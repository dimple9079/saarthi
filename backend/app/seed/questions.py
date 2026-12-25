"""Question authoring helpers."""


def mcq(slug: str, prompt: str, options: list[str], correct: int, explanation: str) -> dict:
    ids = "abcdefgh"
    return {
        "slug": slug,
        "qtype": "mcq",
        "prompt": prompt,
        "options": [{"id": ids[i], "text": t} for i, t in enumerate(options)],
        "correct_option": ids[correct],
        "explanation": explanation,
    }


def num(slug: str, prompt: str, answer: float, unit: str, explanation: str, tolerance: float | None = None) -> dict:
    return {
        "slug": slug,
        "qtype": "numeric",
        "prompt": prompt,
        "numeric_answer": answer,
        "tolerance": tolerance if tolerance is not None else max(0.01, abs(answer) * 0.01),
        "unit": unit,
        "explanation": explanation,
    }


def short_answer(slug: str, prompt: str, accepted_answers: list[str], explanation: str) -> dict:
    if not accepted_answers or any(
        not isinstance(answer, str) or not answer.strip() or len(answer) > 100
        for answer in accepted_answers
    ):
        raise ValueError("Short-answer questions need non-empty accepted answers of at most 100 characters.")
    return {
        "slug": slug,
        "qtype": "short_answer",
        "prompt": prompt,
        "accepted_answers": accepted_answers,
        "explanation": explanation,
    }
