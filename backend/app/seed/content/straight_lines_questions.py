"""Draft questions for Class XI Mathematics: Straight Lines; require independent subject review."""
from app.seed.questions import mcq, num
QUESTIONS = {
 "slope-and-inclination": {
  "practice": [
   num("slope-two-points", "Find the slope of the line through (2, 1) and (4, 5).", 2, "slope", "m = (5 − 1)/(4 − 2) = 2.", tolerance=0),
   mcq("vertical-slope", "What is the slope of a vertical line?", ["Zero", "One", "Undefined", "Negative one"], 2, "For a vertical line, the change in x is zero, so the slope ratio is undefined."),
  ],
  "assessment": [
   mcq("horizontal-slope", "A horizontal line has slope:", ["Zero", "Undefined", "Positive", "Negative"], 0, "A horizontal line has no change in y, so its slope is zero."),
   num("slope-rise-run", "A line rises 3 units when moving 2 units to the right. Find its slope.", 1.5, "slope", "Slope is rise divided by run: 3/2 = 1.5.", tolerance=0),
  ],
 },
 "equations-and-intercepts": {
  "practice": [
   mcq("y-intercept", "In y = 3x − 5, what is the y-intercept?", ["3", "−5", "5", "−3"], 1, "At x = 0, y = −5, so the y-intercept is −5."),
   num("x-intercept", "Find the x-intercept of the line 2x + y = 6.", 3, "x-coordinate", "At the x-intercept y = 0. Thus 2x = 6 and x = 3.", tolerance=0),
  ],
  "assessment": [
   mcq("line-slope-intercept", "Which is the slope-intercept form of a straight line?", ["x/a + y/b = 1", "y = mx + c", "Ax² + By + C = 0", "xy = c"], 1, "The slope-intercept form is y = mx + c."),
   num("intercept-slope", "A line passes through (0, 4) and (2, 0). Find its slope.", -2, "slope", "m = (0 − 4)/(2 − 0) = −2.", tolerance=0),
  ],
 },
}
