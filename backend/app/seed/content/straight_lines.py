"""Class XI Mathematics: Straight Lines. Structured accessible lessons and graph data."""
from app.seed.blocks import equation, example, graph, key_points, lesson, note, table, text, var

T_SLOPE = lesson(
 "A straight line on the Cartesian plane can be described by its slope and its position. Slope measures the change in vertical coordinate for each unit change in horizontal coordinate.",
 ["Calculate slope from two distinct points.", "Relate slope to angle of inclination.", "Recognise horizontal and vertical lines.", "Interpret a line graph from ordered coordinate points."],
 [
  equation("Slope of a non-vertical line", "m = (y₂ − y₁)/(x₂ − x₁)", "m equals y two minus y one, divided by x two minus x one.", [var("m", "m", "slope or gradient", "dimensionless"), var("x₁, y₁", "x one, y one", "coordinates of the first point", "coordinate units"), var("x₂, y₂", "x two, y two", "coordinates of the second point", "coordinate units")], "The denominator must not be zero. A vertical line has undefined slope."),
  text("Angle of inclination", "The angle of inclination theta is measured anticlockwise from the positive x-axis to the line. For a non-vertical line, its slope is m = tan theta. A rising line has positive slope; a falling line has negative slope; a horizontal line has zero slope."),
  example("Slope between two points", "Find the slope of the line through A(1, 2) and B(4, 8).", ["Change in y is 8 − 2 = 6.", "Change in x is 4 − 1 = 3.", "Slope m = 6/3 = 2."], "The slope is 2. For every 1 unit moved to the right, the line rises by 2 units."),
  graph("Line through (0, 0), (1, 2), (2, 4) and (3, 6)", ("x-coordinate", "unit"), ("y-coordinate", "unit"), "A straight line rising from the origin into the first quadrant. It passes through four equally spaced points.", ["At x = 0, y = 0.", "At x = 1, y = 2.", "At x = 2, y = 4.", "At x = 3, y = 6."], ["For every increase of 1 in x, y increases by 2.", "The slope is 2 and the line makes an acute angle with the positive x-axis.", "The line passes through the origin, so its equation is y = 2x."], (["x", "y"], [[0, 0], [1, 2], [2, 4], [3, 6]])),
  table("Slope sign and line direction", ["Line behaviour from left to right", "Slope"], [["Rises", "Positive"], ["Falls", "Negative"], ["Horizontal", "Zero"], ["Vertical", "Undefined"]], "A rising line has positive slope, a falling line negative slope, a horizontal line zero slope, and a vertical line undefined slope."),
  note("common_mistake", "Slope is change in y divided by change in x, not the reverse. Keep the point order consistent in numerator and denominator."),
  key_points("m = (y₂ − y₁)/(x₂ − x₁), provided x₂ is not equal to x₁.", "Slope equals tan of the angle of inclination.", "Horizontal line: slope zero. Vertical line: slope undefined.", "The slope describes steepness and direction, not the line's distance from the origin."),
 ],
)

T_EQUATIONS = lesson(
 "A straight line can be represented in several equivalent forms. The best form depends on the information given, such as slope, a point, or the two axis intercepts.",
 ["Use slope-intercept and point-slope forms.", "Convert a line to general form.", "Interpret x- and y-intercepts.", "Construct a line from two intercepts."],
 [
  equation("Slope-intercept form", "y = mx + c", "y equals m x plus c.", [var("m", "m", "slope", "dimensionless"), var("c", "c", "y-intercept", "y-coordinate unit")], "The line crosses the y-axis at the point (0, c)."),
  equation("Point-slope form", "y − y₁ = m(x − x₁)", "y minus y one equals m multiplied by x minus x one.", [var("m", "m", "slope", "dimensionless"), var("x₁, y₁", "x one, y one", "a known point on the line", "coordinate units")]),
  equation("Intercept form", "x/a + y/b = 1", "x divided by a plus y divided by b equals one.", [var("a", "a", "x-intercept", "x-coordinate unit"), var("b", "b", "y-intercept", "y-coordinate unit")], "This form applies when both intercepts are non-zero."),
  example("Line from its intercepts", "A line cuts the x-axis at 4 and the y-axis at 2. Write its intercept form and find its slope.", ["Intercept form is x/4 + y/2 = 1.", "Multiply by 4: x + 2y = 4.", "Rearrange: y = 2 − x/2, so slope is −1/2."], "The line is x/4 + y/2 = 1 and its slope is −1/2."),
  graph("Line joining intercepts (4, 0) and (0, 2)", ("x-coordinate", "unit"), ("y-coordinate", "unit"), "A straight line descends from the point (0, 2) on the vertical axis to (4, 0) on the horizontal axis.", ["The y-intercept is 2 at (0, 2).", "The x-intercept is 4 at (4, 0).", "The line also passes through (2, 1)."], ["The line falls as x increases, so its slope is negative.", "Using the intercepts, slope = (0 − 2)/(4 − 0) = −1/2.", "The intercept form is x/4 + y/2 = 1."], (["x", "y"], [[0, 2], [2, 1], [4, 0]])),
  key_points("Slope-intercept form is y = mx + c.", "Point-slope form uses one known point and the slope.", "Intercept form is x/a + y/b = 1 when both intercepts are non-zero.", "The x-intercept is where y = 0; the y-intercept is where x = 0."),
 ],
)

TOPICS = {"slope-and-inclination": T_SLOPE, "equations-and-intercepts": T_EQUATIONS}
SOURCES = [
 {"title": "Mathematics Textbook for Class XI, chapter Straight Lines", "publisher": "NCERT", "detail": "Official textbook portal; curriculum scope. SAARTHI examples and graph data are original.", "url": "https://ncert.nic.in/textbook.php"},
 {"title": "Senior Secondary Curriculum 2026-27, Mathematics", "publisher": "CBSE", "detail": "Curriculum alignment reference.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Maths_SecP2_2026-27.pdf"},
]
