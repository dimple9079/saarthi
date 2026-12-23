"""Minimal SVG drawing in millimetres for tactile graphics production.

Dimensions follow BANA Guidelines and Standards for Tactile Graphics (2022) and BANA Size and
Spacing of Braille Characters: braille dot base diameter 1.44 mm, dot spacing within a cell
2.34 mm, cell-to-cell 6.2 mm, line-to-line 10 mm; labels at least 3 mm from other components;
plotted points larger than a braille dot; at most five line styles per graphic.
"""
from html import escape

from app.braille.cells import BLANK, dots_of

DOT_D = 1.44
DOT_GAP = 2.34
CELL_W = 6.2
LINE_H = 10.0
CELL_H = 2 * DOT_GAP + DOT_D  # ~6.1 mm

STROKE = {"axis": 1.5, "primary": 1.0, "secondary": 0.8, "lead": 0.6, "texture": 0.5}


class Sheet:
    def __init__(self, width: float = 297, height: float = 210):
        self.w, self.h = width, height
        self.items: list[str] = []
        self.boxes: list[tuple[float, float, float, float, str]] = []  # braille label boxes for overlap checks

    # --- primitives -------------------------------------------------------------------------
    def line(self, x1, y1, x2, y2, kind="primary", dash: str | None = None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.items.append(
            f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="#000" stroke-width="{STROKE[kind]}" stroke-linecap="round"{d}/>'
        )

    def polyline(self, pts, kind="primary", dash: str | None = None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        p = " ".join(f"{x:.2f},{y:.2f}" for x, y in pts)
        self.items.append(f'<polyline points="{p}" fill="none" stroke="#000" stroke-width="{STROKE[kind]}" stroke-linejoin="round" stroke-linecap="round"{d}/>')

    def rect(self, x, y, w, h, kind="primary", fill="none", dash: str | None = None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.items.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="{fill}" stroke="#000" stroke-width="{STROKE[kind]}"{d}/>')

    def circle(self, cx, cy, r, fill="#000", kind="primary"):
        stroke = f' stroke="#000" stroke-width="{STROKE[kind]}"' if fill == "none" else ""
        self.items.append(f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" fill="{fill}"{stroke}/>')

    def arrow(self, x1, y1, x2, y2, kind="primary", head=4.0):
        """Shaft plus a solid isosceles head attached to the shaft (BANA 3.4.3)."""
        import math

        self.line(x1, y1, x2, y2, kind)
        ang = math.atan2(y2 - y1, x2 - x1)
        a1, a2 = ang + math.radians(150), ang - math.radians(150)
        p = [(x2, y2), (x2 + head * math.cos(a1), y2 + head * math.sin(a1)), (x2 + head * math.cos(a2), y2 + head * math.sin(a2))]
        self.items.append('<polygon points="' + " ".join(f"{x:.2f},{y:.2f}" for x, y in p) + '" fill="#000"/>')

    def hatch(self, polygon, spacing=5.0):
        """Diagonal line texture clipped to a polygon (line spacing >= 3/16 inch per BANA)."""
        cid = f"clip{len(self.items)}"
        pts = " ".join(f"{x:.2f},{y:.2f}" for x, y in polygon)
        xs = [p[0] for p in polygon]
        ys = [p[1] for p in polygon]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        lines = []
        k = x0 - (y1 - y0)
        while k < x1:
            lines.append(f'<line x1="{k:.2f}" y1="{y1:.2f}" x2="{k + (y1 - y0):.2f}" y2="{y0:.2f}" stroke="#000" stroke-width="{STROKE["texture"]}"/>')
            k += spacing
        self.items.append(f'<clipPath id="{cid}"><polygon points="{pts}"/></clipPath><g clip-path="url(#{cid})">' + "".join(lines) + "</g>")

    def print_note(self, x, y, text, size=3.0):
        """Small light-grey print text for sighted helpers (kept light so it is less likely to swell)."""
        self.items.append(f'<text x="{x:.2f}" y="{y:.2f}" font-family="sans-serif" font-size="{size}" fill="#9a9a9a">{escape(text)}</text>')

    # --- braille ------------------------------------------------------------------------------
    def braille(self, x, y, unicode_braille: str, label: str = "") -> tuple[float, float, float, float]:
        """Draw braille with the top-left dot-1 position at (x, y). Returns the bounding box."""
        cx = x
        for ch in unicode_braille:
            if ch != BLANK and ch != " ":
                for d in dots_of(ch):
                    n = int(d)
                    col = 0 if n <= 3 else 1
                    row = (n - 1) % 3
                    self.circle(cx + col * DOT_GAP + DOT_D / 2, y + row * DOT_GAP + DOT_D / 2, DOT_D / 2)
            cx += CELL_W
        box = (x, y, x + len(unicode_braille) * CELL_W - (CELL_W - DOT_GAP - DOT_D), y + CELL_H)
        self.boxes.append((*box, label))
        return box

    @staticmethod
    def braille_width(unicode_braille: str) -> float:
        return len(unicode_braille) * CELL_W - (CELL_W - DOT_GAP - DOT_D)

    def overlaps(self) -> list[tuple[str, str]]:
        """Pairs of braille labels closer than 3 mm (BANA minimum spacing)."""
        bad = []
        for i, a in enumerate(self.boxes):
            for b in self.boxes[i + 1 :]:
                if a[0] - 3 < b[2] and b[0] - 3 < a[2] and a[1] - 3 < b[3] and b[1] - 3 < a[3]:
                    bad.append((a[4], b[4]))
        return bad

    def render(self, title: str, desc: str) -> str:
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}mm" height="{self.h}mm" viewBox="0 0 {self.w} {self.h}" role="img" aria-labelledby="t d">'
            f"<title id=\"t\">{escape(title)}</title><desc id=\"d\">{escape(desc)}</desc>"
            f'<rect width="{self.w}" height="{self.h}" fill="#fff"/>' + "".join(self.items) + "</svg>"
        )
