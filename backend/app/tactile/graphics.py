"""Tactile graphic templates for the showcase topics.

Each graphic is generated from APPROVED lesson data where possible (graph data tables, matrices,
Punnett squares), so the tactile sheet always matches the lesson. Chemistry cell diagrams are
drawn from fixed, reviewed layouts.

These are production TEMPLATES (A4 landscape SVG/PDF at true scale) for swell (microcapsule)
paper or graphics-capable embossers. They have not been produced physically or tested by touch.
"""
import math
from dataclasses import dataclass, field

from app.braille import louis
from app.braille.cells import BLANK
from app.braille.ueb import ueb_pieces
from app.tactile.svg import CELL_H, LINE_H, Sheet

MARGIN = 15.0


def braille_labels(texts: list[str]) -> list[str]:
    """UEB uncontracted (grade 1) labels, the usual choice for short technical labels."""
    plan = [ueb_pieces(t) for t in texts]
    flat = [s for p in plan for k, s in p.parts if k == "text"]
    tr = iter(louis.translate_lines(flat, "ueb-g1"))
    out = []
    for p in plan:
        out.append("".join(next(tr) if k == "text" else s for k, s in p.parts).replace(" ", BLANK))
    return out


@dataclass
class Component:
    name: str
    label: str  # print text of the braille label ("" if none)
    description: str


@dataclass
class Tactile:
    id: str
    topic_slug: str
    title: str
    objective: str
    components: list[Component]
    spatial: list[str]
    touch: list[str]
    description: str
    sheet: Sheet | None = None
    warnings: list[str] = field(default_factory=list)

    def svg(self) -> str:
        return self.sheet.render(self.title, self.description)


def _label(sheet: Sheet, x: float, y: float, text: str, braille: str, align: str = "left") -> tuple:
    w = Sheet.braille_width(braille)
    if align == "right":
        x -= w
    elif align == "center":
        x -= w / 2
    return sheet.braille(x, y, braille, text)


def _wrap(br: str, maxw: float) -> list[str]:
    words, lines, cur = br.split(BLANK), [], ""
    for w in words:
        cand = (cur + BLANK + w) if cur else w
        if cur and Sheet.braille_width(cand) > maxw:
            lines.append(cur)
            cur = w
        else:
            cur = cand
    return lines + [cur]


def _block(sheet: Sheet, x: float, y: float, text: str, br: str, maxw: float, align: str = "left") -> float:
    """Word-wrapped braille label; returns the y of the next free line."""
    for i, line in enumerate(_wrap(br, maxw)):
        _label(sheet, x, y + i * LINE_H, f"{text} (line {i + 1})", line, align)
    return y + len(_wrap(br, maxw)) * LINE_H


def _title(sheet: Sheet, title: str, br: str, sub: str = "", sub_br: str = "") -> float:
    """Braille title (and optional key line) at the top left; returns the y below them."""
    maxw = sheet.w - 2 * MARGIN - 20  # keep clear of the cut corner at top right
    y = _block(sheet, MARGIN, MARGIN, title, br, maxw)
    if sub:
        y = _block(sheet, MARGIN, y, sub, sub_br, maxw)
    sheet.print_note(MARGIN, sheet.h - 6, f"SAARTHI tactile template: {title}. Print at 100% scale on A4 landscape. Cut the top-right corner to mark orientation.")
    return y


def _nice_step(span: float, max_ticks: int = 6) -> float:
    """Choose a 1-2-5 × 10^n tick interval, including useful sub-unit intervals."""
    if span <= 0:
        return 1.0
    raw = span / max(1, max_ticks - 1)
    magnitude = 10 ** math.floor(math.log10(raw))
    for factor in (1, 2, 5, 10):
        step = factor * magnitude
        if span / step <= max_ticks - 1:
            return step
    return 10 * magnitude


def _fit(points, curved: bool = False):
    """'linear', 'quadratic' (exact, only when the lesson describes a curve) or 'segments'.

    Four points such as a trapezium (0,0),(5,10),(10,10),(15,0) can fit a parabola exactly, so a
    curve is drawn only when the approved lesson text says the shape is curved.
    """
    if len(points) >= 2:
        (x0, y0), (x1, y1) = points[0], points[1]
        if x1 != x0:
            m = (y1 - y0) / (x1 - x0)
            if all(abs(y - (y0 + m * (x - x0))) < 1e-9 for x, y in points):
                return "linear", None
    if curved and len(points) >= 5:
        (a, fa), (b, fb), (c, fc) = points[:3]
        den = (a - b) * (a - c) * (b - c)
        if den:
            A = (c * (fb - fa) + b * (fa - fc) + a * (fc - fb)) / den
            B = (c * c * (fa - fb) + b * b * (fc - fa) + a * a * (fb - fc)) / den
            C = (b * c * (b - c) * fa + c * a * (c - a) * fb + a * b * (a - b) * fc) / den
            if all(abs(y - (A * x * x + B * x + C)) < 1e-9 for x, y in points):
                return "quadratic", (A, B, C)
    return "segments", None


def graph_tactile(gid: str, topic_slug: str, block: dict, area: bool = False, objective: str = "") -> Tactile:
    pts = [(float(r[0]), float(r[1])) for r in block["data_table"]["rows"]]
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    xmin, xmax = min(xs), max(xs)
    xspan = xmax - xmin
    if xspan <= 0:
        raise ValueError(f"Tactile graph {gid} needs at least two distinct x values.")
    raw_ymin, raw_ymax = min(0.0, min(ys)), max(0.0, max(ys))
    ystep = _nice_step(raw_ymax - raw_ymin)
    ymin = math.floor(raw_ymin / ystep) * ystep
    ymax = math.ceil(raw_ymax / ystep) * ystep
    if math.isclose(ymax, raw_ymax):
        ymax += ystep  # headroom so the top point is not on the edge
    if ymax <= ymin:
        ymax = ymin + ystep
    xt = sorted(set(xs))

    x_title = f"{block['x_axis']['label']} ({block['x_axis']['unit']})"
    y_title = f"{block['y_axis']['label']} ({block['y_axis']['unit']})"
    yticks = [round(ymin + i * ystep, 10) for i in range(int(round((ymax - ymin) / ystep)) + 1)]
    def fmt(v):
        value = round(float(v), 10)
        return str(int(value)) if value.is_integer() else f"{value:g}"
    texts = [block["title"], x_title, y_title] + [fmt(v) for v in xt] + [fmt(v) for v in yticks]
    br = braille_labels(texts)
    title_br, xt_br, yt_br = br[0], br[1], br[2]
    xtick_br = br[3 : 3 + len(xt)]
    ytick_br = br[3 + len(xt) :]

    s = Sheet()
    ty = _title(s, block["title"], title_br)
    left = MARGIN + max(Sheet.braille_width(b) for b in ytick_br) + 8
    right = s.w - MARGIN - 10
    label_y = ty + 6
    label_next_y = _block(s, left, label_y, y_title, yt_br, s.w - left - MARGIN)
    top = max(ty + LINE_H + 8, label_next_y + 3)
    bottom = s.h - MARGIN - 2 * LINE_H - 12
    X = lambda x: left + ((x - xmin) / xspan) * (right - left)  # noqa: E731
    Y = lambda y: bottom - ((y - ymin) / (ymax - ymin)) * (bottom - top)  # noqa: E731
    axis_y = Y(0) if ymin <= 0 <= ymax else bottom
    axis_x = X(0) if xmin <= 0 <= xmax else left

    s.line(left, axis_y, right, axis_y, "axis")  # horizontal axis at y=0 when visible
    s.line(axis_x, top, axis_x, bottom, "axis")  # vertical axis at x=0 when visible
    for v, b in zip(xt, xtick_br):
        s.line(X(v), axis_y, X(v), axis_y + 3, "secondary")
        _label(s, X(v), bottom + 7, fmt(v), b, "center")
    for v, b in zip(yticks, ytick_br):
        s.line(axis_x - 3, Y(v), axis_x, Y(v), "secondary")
        if v == 0 and any(abs(x) < 1e-9 for x in xt):
            continue  # the origin is labelled once, by the 0 on the horizontal axis
        _label(s, axis_x - 6, Y(v) - CELL_H / 2, fmt(v), b, "right")
    _block(s, s.w / 2, bottom + 6 + LINE_H + 2, x_title, xt_br, s.w - 2 * MARGIN, "center")

    kind, coef = _fit(pts, curved="curve" in block["shape"].lower() and "straight" not in block["shape"].lower())
    if kind == "quadratic":
        A, B, C = coef
        curve = [(X(x), Y(A * x * x + B * x + C)) for x in [xmax * i / 60 for i in range(61)]]
    else:
        curve = [(X(x), Y(y)) for x, y in pts]
    if area:
        s.hatch(curve + [(X(xmax), Y(max(ymin, 0))), (X(xs[0]), Y(max(ymin, 0)))])
    s.polyline(curve, "primary")
    for x, y in pts:
        s.circle(X(x), Y(y), 2.2)

    shape_word = {"linear": "a straight line", "quadratic": "a smooth curve", "segments": "straight segments joined at the plotted points"}[kind]
    tactile = Tactile(
        id=gid,
        topic_slug=topic_slug,
        title=block["title"],
        objective=objective or f"Read the {block['title'].lower()} by touch and relate its shape to the motion it describes.",
        components=[
            Component("Title", block["title"], "Braille title at the top left."),
            Component("Vertical axis", y_title, "Thick raised line along the left side. Its braille title is just above its top end."),
            Component("Horizontal axis", x_title, "Thick raised line along the bottom. Its braille title is centred below the numbers."),
            Component("Tick marks and values", "", f"Short lines on each axis with braille numbers: horizontal axis {', '.join(fmt(v) for v in xt)}; vertical axis {', '.join(fmt(v) for v in yticks)}. The 0 at the origin is written once, below the horizontal axis."),
            Component("Data line", "", f"Medium raised line drawn as {shape_word}."),
            Component("Plotted points", "", "Raised solid circles, larger than braille dots, at each data point: " + "; ".join(f"({fmt(x)}, {fmt(y)})" for x, y in pts) + "."),
        ]
        + ([Component("Shaded area", "", "Diagonal line texture filling the region between the data line and the horizontal axis.")] if area else []),
        spatial=[
            "The origin, where the two axes meet, is at the bottom left of the graph.",
            "Moving right along the horizontal axis means later time. Moving up means a larger value on the vertical axis.",
            f"The data line starts at ({fmt(pts[0][0])}, {fmt(pts[0][1])}) and ends at ({fmt(pts[-1][0])}, {fmt(pts[-1][1])}).",
        ],
        touch=[
            "Find the cut corner at the top right to orient the sheet. Read the braille title at the top left.",
            "Put your left hand on the vertical axis and your right hand on the horizontal axis to locate the origin at the bottom left.",
            "Read the braille numbers under the horizontal axis from left to right, then the numbers to the left of the vertical axis from bottom to top.",
            "Starting at the leftmost raised circle, trace the data line to the right with one finger. Keep the other hand on the horizontal axis to compare heights.",
            "To read a point, move straight down from the circle to the horizontal axis, then straight left to the vertical axis.",
        ]
        + (["The textured region under the line is the area under the graph. Explore its outline with flat fingers."] if area else []),
        description=f"{block['title']}. Horizontal axis: {block['x_axis']['label']} in {block['x_axis']['unit']}. Vertical axis: {block['y_axis']['label']} in {block['y_axis']['unit']}. Shape: {block['shape']} "
        + " ".join(block.get("key_points", [])),
        sheet=s,
    )
    return tactile


def matrix_tactile(gid: str, topic_slug: str, block: dict, determinant: bool = False) -> Tactile:
    rows = block["rows"]
    name = block["name"]
    nr, nc = len(rows), len(rows[0])
    head = f"Determinant of {name}" if determinant else f"Matrix {name}"
    lhs = f"|{name}| =" if determinant else f"{name} ="
    texts = [head + f", {nr} by {nc}", lhs] + [str(v).replace("-", "−") for r in rows for v in r]
    br = braille_labels(texts)
    title_br, lhs_br, vals = br[0], br[1], br[2:]
    s = Sheet()
    _title(s, head, title_br)
    cw = max(Sheet.braille_width(v) for v in vals) + 16
    rh = 22.0
    x0 = MARGIN + Sheet.braille_width(lhs_br) + 20
    y0 = MARGIN + 2 * LINE_H + 20
    _label(s, MARGIN, y0 + nr * rh / 2 - CELL_H / 2, lhs, lhs_br)
    for i, r in enumerate(rows):
        for j, _ in enumerate(r):
            v = vals[i * nc + j]
            _label(s, x0 + j * cw + cw - 8, y0 + i * rh + (rh - CELL_H) / 2, texts[2 + i * nc + j], v, "right")
    h = nr * rh
    right = x0 + nc * cw
    if determinant:
        s.line(x0 - 2, y0, x0 - 2, y0 + h, "axis")
        s.line(right + 2, y0, right + 2, y0 + h, "axis")
        s.line(x0, y0 + rh, right, y0 + rh, "lead", dash="6 3")  # marks row 1 for expansion
    else:
        s.polyline([(x0 + 4, y0), (x0 - 2, y0), (x0 - 2, y0 + h), (x0 + 4, y0 + h)], "axis")
        s.polyline([(right - 4, y0), (right + 2, y0), (right + 2, y0 + h), (right - 4, y0 + h)], "axis")
    comps = [
        Component("Title", head, "Braille title at the top left."),
        Component("Name", lhs, "Braille name to the left of the matrix, level with its middle row."),
        Component("Enclosing lines", "", "Two thick vertical bars, one each side." if determinant else "Raised square brackets: thick vertical lines with short turned-in ends at top and bottom."),
        Component("Elements", "", f"{nr * nc} braille numbers in {nr} rows and {nc} columns, right aligned in each column."),
    ]
    if determinant:
        comps.append(Component("Row 1 marker", "", "A thin dashed line under the first row, the row used for expansion in the lesson."))
    return Tactile(
        id=gid,
        topic_slug=topic_slug,
        title=f"{head}, {nr} by {nc}",
        objective=("Locate each element of the determinant by row and column, and find the first row used for expansion." if determinant else "Find the order of the matrix and locate each element a i j by its row i and column j."),
        components=comps,
        spatial=[
            "Rows run left to right; row 1 is at the top.",
            "Columns run top to bottom; column 1 is on the left.",
            "Elements in one column are right aligned, so units digits line up vertically.",
        ],
        touch=[
            "Find the cut corner at the top right. Read the braille title at the top left.",
            "Find the left enclosing line, then read row 1 from left to right, keeping a finger of the other hand on the left line.",
            "Move down to each following row. Count rows and columns to confirm the order.",
            "To find element a i j, go down to row i, then right to column j.",
        ],
        description=f"{head}. {block['spoken']}",
        sheet=s,
    )


def _gene(cell_text: str) -> str:
    return cell_text.split(",")[0].strip()


def punnett_tactile(gid: str, topic_slug: str, block: dict, objective: str) -> Tactile:
    cols = [c.split()[-1] for c in block["columns"][1:]]
    rows = [r[0].split()[-1] for r in block["rows"]]
    cells = [[_gene(c) for c in r[1:]] for r in block["rows"]]
    title = "Punnett square: " + ("Tt crossed with Tt" if len(cols) == 2 else "RrYy crossed with RrYy")
    key = "Rows: female gametes. Columns: male gametes."
    texts = [title, key] + cols + rows + [g for r in cells for g in r]
    br = braille_labels(texts)
    title_br, key_br = br[0], br[1]
    col_br = br[2 : 2 + len(cols)]
    row_br = br[2 + len(cols) : 2 + len(cols) + len(rows)]
    cell_br = br[2 + len(cols) + len(rows) :]
    s = Sheet()
    ty = _title(s, title, title_br, key, key_br)
    cw = max(Sheet.braille_width(b) for b in cell_br) + 14
    rh = 22.0
    hw = max(Sheet.braille_width(b) for b in row_br) + 14
    x0 = MARGIN + hw
    y0 = ty + 4 + rh
    n, m = len(rows), len(cols)
    # outer border and grid
    s.rect(x0, y0, m * cw, n * rh, "axis")
    for j in range(1, m):
        s.line(x0 + j * cw, y0, x0 + j * cw, y0 + n * rh, "primary")
    for i in range(1, n):
        s.line(x0, y0 + i * rh, x0 + m * cw, y0 + i * rh, "primary")
    for j, b in enumerate(col_br):
        _label(s, x0 + j * cw + cw / 2, y0 - rh / 2 - CELL_H / 2, cols[j], b, "center")
    for i, b in enumerate(row_br):
        _label(s, x0 - 7, y0 + i * rh + (rh - CELL_H) / 2, rows[i], b, "right")
    for i in range(n):
        for j in range(m):
            _label(s, x0 + j * cw + cw / 2, y0 + i * rh + (rh - CELL_H) / 2, cells[i][j], cell_br[i * m + j], "center")
    return Tactile(
        id=gid,
        topic_slug=topic_slug,
        title=title,
        objective=objective,
        components=[
            Component("Title and key", f"{title}. {key}", "Two braille lines at the top left."),
            Component("Male gametes", " ".join(cols), "Braille gamete labels above the columns, left to right."),
            Component("Female gametes", " ".join(rows), "Braille gamete labels to the left of the rows, top to bottom."),
            Component("Grid", "", f"Thick raised outer border with medium raised lines dividing {n} rows and {m} columns into {n * m} boxes."),
            Component("Offspring genotypes", "", "One braille genotype centred in each box. Capital letters are dominant alleles and lowercase letters are recessive."),
        ],
        spatial=[
            "Each box combines the female gamete of its row with the male gamete of its column.",
            f"There are {n * m} equally likely boxes.",
        ],
        touch=[
            "Find the cut corner at the top right. Read the title and key at the top left.",
            "Read the male gamete labels along the top from left to right, then the female gamete labels down the left side.",
            "Read each row of boxes from left to right. Use the raised grid lines to move from box to box.",
            "Count the boxes that contain at least one capital letter of a gene to find how many show the dominant trait.",
        ],
        description=f"{block['caption']}. {block['spoken_summary']}",
        sheet=s,
    )


def daniell_tactile() -> Tactile:
    texts = ["Daniell cell", "Zn anode (−)", "Cu cathode (+)", "ZnSO₄ solution", "CuSO₄ solution", "salt bridge", "V", "electron flow"]
    br = braille_labels(texts)
    s = Sheet()
    _title(s, texts[0], br[0])
    # beakers (open-topped U shapes)
    lb = (35, 110, 120, 190)  # x0, y0, x1, y1
    rb = (177, 110, 262, 190)
    for x0, y0, x1, y1 in (lb, rb):
        s.polyline([(x0, y0), (x0, y1), (x1, y1), (x1, y0)], "axis")
        s.line(x0 + 3, y0 + 14, x1 - 3, y0 + 14, "secondary", dash="6 3")  # liquid surface
    # electrodes as solid raised bars
    s.rect(60, 70, 8, 80, "primary", fill="#000")
    s.rect(229, 70, 8, 80, "primary", fill="#000")
    # salt bridge: inverted U drawn as a double line (tube)
    s.polyline([(100, 148), (100, 82), (197, 82), (197, 148)], "primary")
    s.polyline([(108, 148), (108, 90), (189, 90), (189, 148)], "primary")
    # wire and voltmeter
    s.polyline([(64, 70), (64, 48), (138, 48)], "secondary")
    s.polyline([(159, 48), (233, 48), (233, 70)], "secondary")
    s.circle(148.5, 48, 10.5, fill="none", kind="primary")
    _label(s, 148.5, 48 - CELL_H / 2, "V", br[6], "center")
    # electron flow arrow above the wire: zinc (left) to copper (right)
    s.arrow(80, 36, 210, 36, "primary")
    _label(s, 148.5, 36 - CELL_H - 6, "electron flow", br[7], "center")
    # labels
    _block(s, 72, 58, "Zn anode (−)", br[1], 60)  # right of the zinc rod, above the beaker
    _block(s, 225, 58, "copper cathode (+)", br[2], 80, "right")
    _block(s, 40, 160, "ZnSO4 solution", br[3], 75)
    _block(s, 257, 160, "CuSO4 solution", br[4], 75, "right")
    _label(s, 148.5, 96, "salt bridge", br[5], "center")
    return Tactile(
        id="daniell-cell",
        topic_slug="electrochemical-cells",
        title="Daniell cell",
        objective="Identify the parts of a Daniell cell and trace the direction of electron flow from the zinc anode to the copper cathode.",
        components=[
            Component("Left beaker", "ZnSO4 solution", "Open-topped container on the left; dashed line near the top is the liquid surface. Contains zinc sulphate solution."),
            Component("Zinc rod", "Zn anode (−)", "Solid raised bar dipping into the left beaker. It is the anode, the negative electrode, where oxidation happens."),
            Component("Right beaker", "CuSO4 solution", "Open-topped container on the right containing copper sulphate solution."),
            Component("Copper rod", "Cu cathode (+)", "Solid raised bar dipping into the right beaker. It is the cathode, the positive electrode, where reduction happens."),
            Component("Salt bridge", "salt bridge", "An upside-down U drawn as a double line, with one leg in each solution."),
            Component("Wire and voltmeter", "V", "Thinner line from the top of the zinc rod to a circle with braille V, then on to the top of the copper rod."),
            Component("Electron flow arrow", "electron flow", "Arrow above the wire pointing from left to right, from zinc to copper."),
        ],
        spatial=[
            "The zinc half-cell is on the left and the copper half-cell is on the right, matching cell notation: anode on the left, cathode on the right.",
            "The salt bridge arches over the gap between the beakers, above the liquid surfaces, with its legs below them.",
            "The voltmeter is centred above the salt bridge, in the external circuit.",
        ],
        touch=[
            "Find the cut corner at the top right. Read the title at the top left.",
            "With both hands, find the two open-topped containers along the bottom half of the sheet.",
            "Find the solid bar in each container: left is zinc, right is copper. Read the labels just above each bar's top.",
            "Trace the double line of the salt bridge from the left solution, up, across and down into the right solution.",
            "Trace the thinner wire from the zinc rod up to the circle marked V and on to the copper rod. The arrow above shows electrons moving from zinc to copper through the wire.",
        ],
        description="Daniell cell. On the left, a zinc rod, the anode, dips in zinc sulphate solution. On the right, a copper rod, the cathode, dips in copper sulphate solution. A salt bridge, an upside-down U tube, connects the two solutions. A wire joins the two rods through a voltmeter. Electrons flow through the wire from zinc to copper. The standard emf is 1.10 volts.",
        sheet=s,
    )


def cell_notation_tactile() -> Tactile:
    parts = ["Zn", "Zn²⁺", "Cu²⁺", "Cu"]
    key = "Key: metals are solid (s); ions are in aqueous solution (aq)."
    texts = ["Cell notation of the Daniell cell", "anode", "cathode"] + parts + [key]
    br = braille_labels(texts)
    s = Sheet()
    _title(s, texts[0], br[0], key, br[-1])
    widths = [Sheet.braille_width(b) for b in br[3:7]]
    gap = 22.0
    x = MARGIN + 30
    y = 100.0
    xs = []
    for i, w in enumerate(widths):
        xs.append(x)
        _label(s, x, y, parts[i], br[3 + i])
        x += w + gap
        if i < len(widths) - 1:
            sep_x = x - gap / 2
            if i == 1:  # salt bridge: double line
                s.line(sep_x - 2.5, y - 10, sep_x - 2.5, y + CELL_H + 10, "axis")
                s.line(sep_x + 2.5, y - 10, sep_x + 2.5, y + CELL_H + 10, "axis")
            else:
                s.line(sep_x, y - 10, sep_x, y + CELL_H + 10, "axis")
    s.line(xs[0], y + 32, xs[1] + widths[1], y + 32, "secondary")  # bracket under the anode half-cell
    _label(s, (xs[0] + xs[1] + widths[1]) / 2, y + 38, "anode", br[1], "center")
    s.line(xs[2], y + 32, xs[3] + widths[3], y + 32, "secondary")
    _label(s, (xs[2] + xs[3] + widths[3]) / 2, y + 38, "cathode", br[2], "center")
    return Tactile(
        id="cell-notation",
        topic_slug="cell-emf-and-electrode-potential",
        title="Cell notation of the Daniell cell",
        objective="Read cell notation left to right and identify the phase boundaries, the salt bridge, the anode and the cathode.",
        components=[
            Component("Key", key, "Braille key line under the title: (s) solid and (aq) aqueous are given in the key to keep the formulas short."),
            Component("Species", " ".join(parts), "Four braille formulas in a row: zinc metal (solid), zinc ion (aqueous), copper ion (aqueous), copper metal (solid)."),
            Component("Single raised lines", "", "A single vertical line marks a boundary between phases, metal and solution."),
            Component("Double raised line", "", "Two close vertical lines in the middle mark the salt bridge."),
            Component("Half-cell lines", "anode, cathode", "A thin horizontal line under each half-cell with its braille name below."),
        ],
        spatial=[
            "The anode half-cell is on the left of the double line; the cathode half-cell is on the right.",
            "Reading left to right follows the path of the cell from anode metal to cathode metal.",
        ],
        touch=[
            "Find the cut corner at the top right. Read the title at the top left.",
            "Find the row of braille in the middle of the sheet and read it left to right, noticing the raised vertical lines between the formulas.",
            "Count the vertical lines: single, double, single. The double line is the salt bridge.",
            "Below the row, find the two thin lines and their labels: anode on the left and cathode on the right.",
        ],
        description="Cell notation: Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s). The anode, zinc in zinc ion solution, is written on the left; the cathode, copper ion solution with copper, on the right. Single lines are phase boundaries; the double line is the salt bridge.",
        sheet=s,
    )


EQUATIONS_AREA = {
    "type": "graph",
    "title": "Velocity–time graph: area gives displacement",
    "x_axis": {"label": "Time", "unit": "second (s)"},
    "y_axis": {"label": "Velocity v", "unit": "metre per second (m/s)"},
    "shape": "A straight line rising from 5 metres per second at time 0 to 13 metres per second at 4 seconds, for u = 5 m/s and a = 2 m/s².",
    "key_points": [
        "The area under the line is a trapezium with parallel sides 5 and 13 and width 4, so the area is (5 + 13) / 2 × 4 = 36 metres.",
        "This equals s = ut + ½at² = 5 × 4 + ½ × 2 × 16 = 36 metres.",
    ],
    "interpretation": [],
    "data_table": {"columns": ["Time (s)", "Velocity (m/s)"], "rows": [[0, 5], [1, 7], [2, 9], [3, 11], [4, 13]]},
}


def topic_graphics(topic_slug: str, body: dict) -> list[Tactile]:
    """All tactile templates for one topic, built from its approved lesson body."""
    out: list[Tactile] = []
    gi = mi = 0
    for blk in body.get("sections", []):
        if blk["type"] == "graph" and blk.get("data_table"):
            gi += 1
            out.append(graph_tactile(f"{topic_slug}-graph-{gi}", topic_slug, blk))
        elif blk["type"] == "matrix":
            mi += 1
            out.append(matrix_tactile(f"{topic_slug}-matrix-{blk['name'].lower()}", topic_slug, blk, determinant=topic_slug.startswith("determinants")))
        elif blk["type"] == "table" and blk["caption"].startswith("Punnett square"):
            obj = "Find the four boxes of the monohybrid cross and count the 3 tall to 1 dwarf ratio." if len(blk["rows"]) == 2 else "Explore the 16 boxes of the dihybrid cross and identify the gamete combinations behind the 9 to 3 to 3 to 1 ratio."
            out.append(punnett_tactile(f"{topic_slug}-punnett", topic_slug, blk, obj))
    if topic_slug == "equations-of-motion":
        out.append(graph_tactile("equations-of-motion-area", topic_slug, EQUATIONS_AREA, area=True, objective="Feel the area under a velocity–time line and connect it to displacement s = ut + ½at²."))
    if topic_slug == "electrochemical-cells":
        out.append(daniell_tactile())
    if topic_slug == "cell-emf-and-electrode-potential":
        out.append(cell_notation_tactile())
    for t in out:
        t.warnings = [f"Braille labels closer than 3 mm: {a} / {b}" for a, b in t.sheet.overlaps()]
        if any(b[2] > t.sheet.w - 5 or b[3] > t.sheet.h - 5 or b[0] < 5 for b in t.sheet.boxes):
            t.warnings.append("A braille label runs into the page margin.")
    return out
