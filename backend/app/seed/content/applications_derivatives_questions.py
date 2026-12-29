"""Practice and assessment for Application of Derivatives; answers independently calculated."""
from app.seed.questions import mcq, num

QUESTIONS = {
 "rates-of-change": {
  "practice": [
   num("derivative-square-at-3", "For f(x) = x squared, find f prime at x equals 3.", 6, "", "Differentiate: f prime of x equals 2x. At x equals 3, the value is 6.", tolerance=0),
   mcq("derivative-meaning", "What does the derivative of a function represent geometrically at a smooth point?", ["Area under the curve", "Slope of the tangent", "The y-intercept", "The maximum value"], 1, "The derivative at a point is the slope of the tangent to the curve at that point."),
   num("cubic-derivative-at-2", "For f(x) = x cubed, find f prime at x equals 2.", 12, "", "f prime of x equals 3x squared. At 2, this is 3 times 4, which is 12.", tolerance=0)
  ],
  "assessment": [
   num("five-x2-at-2", "For f(x) = 5x squared, find f prime at x equals 2.", 20, "", "f prime equals 10x. At x equals 2, f prime equals 20.", tolerance=0),
   num("quadratic-at-1", "For f(x) = x squared plus 4x, find f prime at x equals 1.", 6, "", "f prime equals 2x plus 4. At x equals 1, the value is 6.", tolerance=0),
   num("tangent-x2-at-4", "For y = x squared, what is the slope of the tangent at x equals 4?", 8, "", "The derivative is 2x. At x equals 4, the tangent slope is 8.", tolerance=0),
   num("sqrt-approx-410", "Use differentials to estimate the square root of 4.1. Give the estimate to three decimal places.", 2.025, "", "Take f(x) = square root of x near x = 4. f(4) = 2 and f prime(4) = 1/4. The change is approximately (1/4) times 0.1 = 0.025, giving 2.025.", tolerance=0.005),
   mcq("rate-chain", "If A = pi r squared and r changes with time, which expression gives dA by dt?", ["pi times dr by dt", "2 pi r times dr by dt", "2 pi times dr by dt", "r squared times dr by dt"], 1, "Differentiate A with respect to time using the chain rule: dA by dt equals 2 pi r dr by dt.")
  ]
 },
 "increasing-decreasing-extrema": {
  "practice": [
   mcq("positive-derivative", "On an interval where f prime of x is positive everywhere, the function is:", ["Increasing", "Decreasing", "Constant", "Always negative"], 0, "A positive derivative means the function increases as x increases."),
   num("stationary-x-cubic", "For f(x) = x cubed minus 3x squared plus 2, one stationary point is at x equals 0. What is the other stationary x-coordinate?", 2, "", "f prime equals 3x(x minus 2). The stationary points are x equals 0 and x equals 2.", tolerance=0),
   mcq("max-sign-change", "At a local maximum detected by the first derivative test, the derivative usually changes:", ["Negative to positive", "Positive to negative", "Zero to zero only", "It never changes sign"], 1, "A positive-to-negative sign change means the function changes from increasing to decreasing.")
  ],
  "assessment": [
   num("f-at-zero", "For f(x) = x cubed minus 3x squared plus 2, what is the local maximum value at x equals 0?", 2, "", "Substitute x equals 0: 0 minus 0 plus 2 equals 2.", tolerance=0),
   num("f-at-two", "For f(x) = x cubed minus 3x squared plus 2, what is the local minimum value at x equals 2?", -2, "", "Substitute x equals 2: 8 minus 12 plus 2 equals minus 2.", tolerance=0),
   mcq("decreasing-interval", "For f prime equals 3x(x minus 2), on which interval is the function decreasing?", ["x less than 0", "0 less than x less than 2", "x greater than 2", "All real x"], 1, "Between 0 and 2, x is positive and x minus 2 is negative, so the derivative is negative."),
   mcq("stationary-not-extremum", "If f prime equals zero at a point, what can we conclude immediately?", ["It must be a local maximum", "It must be a local minimum", "It is a stationary point; more checking is needed", "The function is undefined"], 2, "A zero derivative identifies a stationary point, but a sign test is needed to decide whether it is an extremum."),
   mcq("minimum-sign-change", "Which derivative sign change indicates a local minimum?", ["Positive to negative", "Negative to positive", "Positive to positive", "Negative to negative"], 1, "A negative-to-positive change means the function first decreases and then increases, giving a local minimum.")
  ]
 }
}
