"""Small helpers to author structured, accessible lesson blocks.

Every visual block carries a nonvisual representation:
- equation: notation + full spoken form + variable glossary
- graph: axes, units, shape, key points, interpretation and a data table
- table / matrix: caption + spoken summary; rendered as real <table> with headers
"""


def text(heading: str, *paragraphs: str) -> dict:
    return {"type": "text", "heading": heading, "paragraphs": list(paragraphs)}


def definition(term: str, meaning: str) -> dict:
    return {"type": "definition", "term": term, "definition": meaning}


def var(symbol: str, spoken: str, meaning: str, unit: str | None = None) -> dict:
    return {"symbol": symbol, "spoken": spoken, "meaning": meaning, "unit": unit}


def equation(label: str, notation: str, spoken: str, variables: list[dict], explanation: str = "", conditions: str = "") -> dict:
    return {
        "type": "equation",
        "label": label,
        "notation": notation,
        "spoken": spoken,
        "variables": variables,
        "explanation": explanation,
        "conditions": conditions,
    }


def graph(
    title: str,
    x_axis: tuple[str, str],
    y_axis: tuple[str, str],
    shape: str,
    key_points: list[str],
    interpretation: list[str],
    table: tuple[list[str], list[list]] | None = None,
) -> dict:
    block = {
        "type": "graph",
        "title": title,
        "x_axis": {"label": x_axis[0], "unit": x_axis[1]},
        "y_axis": {"label": y_axis[0], "unit": y_axis[1]},
        "shape": shape,
        "key_points": key_points,
        "interpretation": interpretation,
    }
    if table:
        block["data_table"] = {"columns": table[0], "rows": table[1]}
    return block


def example(title: str, problem: str, steps: list[str], answer: str) -> dict:
    return {"type": "worked_example", "title": title, "problem": problem, "steps": steps, "answer": answer}


def table(caption: str, columns: list[str], rows: list[list], spoken_summary: str, row_headers: bool = True) -> dict:
    return {
        "type": "table",
        "caption": caption,
        "columns": columns,
        "rows": rows,
        "row_headers": row_headers,
        "spoken_summary": spoken_summary,
    }


def matrix(name: str, rows: list[list], spoken: str, note: str = "") -> dict:
    return {"type": "matrix", "name": name, "rows": rows, "spoken": spoken, "note": note}


def key_points(*items: str) -> dict:
    return {"type": "key_points", "items": list(items)}


def note(kind: str, body: str) -> dict:
    """kind: 'syllabus' | 'common_mistake' | 'tip'"""
    return {"type": "note", "kind": kind, "body": body}


def lesson(summary: str, objectives: list[str], sections: list[dict]) -> dict:
    return {"summary": summary, "learning_objectives": objectives, "sections": sections}
