"""Class XII Mathematics: Application of Derivatives.
Original accessible explanations aligned to NCERT Class XII, Applications of Derivatives.
Every graph includes axes, units, shape, key points, interpretation and tabular values.
"""
from app.seed.blocks import definition, equation, example, graph, key_points, lesson, note, table, text, var

T_RATES = lesson(
    "A derivative measures an instantaneous rate of change. It connects a changing quantity to another quantity and gives the slope of a curve at a point.",
    [
        "Interpret a derivative as an instantaneous rate of change.",
        "Use derivatives to calculate related rates in simple contexts.",
        "Explain the geometric meaning of a derivative as the slope of a tangent.",
        "Read a function and its derivative from a labelled graph."
    ],
    [
        definition("Derivative as rate of change", "If y depends on x, the derivative dy by dx measures the instantaneous rate at which y changes when x changes. It is the limit of the average rate of change over a shrinking interval."),
        equation("Derivative from first principles", "f'(x) = lim(h→0) [f(x+h) − f(x)] / h", "f prime of x equals the limit as h tends to zero of f of x plus h minus f of x, divided by h.", [
            var("f'(x)", "f prime of x", "instantaneous rate of change of f with respect to x"),
            var("h", "h", "a small change in x")
        ], "The derivative is defined where this limit exists."),
        text("Tangent and slope", "At a point on a smooth curve, the derivative gives the slope of the tangent line at that point. A positive slope means the curve rises as x increases; a negative slope means it falls; a zero slope means the tangent is horizontal."),
        example("Rate of change of a circle's area", "The radius of a circular ripple is increasing at 2 centimetres per second. Find the rate at which its area is increasing when the radius is 5 centimetres.", [
            "Area A equals pi r squared.",
            "Differentiate with respect to time: dA by dt equals 2 pi r multiplied by dr by dt.",
            "Substitute r equals 5 centimetres and dr by dt equals 2 centimetres per second.",
            "dA by dt equals 2 times pi times 5 times 2, which is 20 pi square centimetres per second."
        ], "The area is increasing at 20 pi square centimetres per second, approximately 62.83 square centimetres per second."),
        graph("Tangent slope on a rising curve", ("Input x", "unit"), ("Function value f(x)", "unit"), "A smooth increasing curve. At x equals 2, a tangent rises 4 units vertically for every 1 unit horizontally.", [
            "At x equals 1, f(x) equals 1.",
            "At x equals 2, f(x) equals 4.",
            "At x equals 3, f(x) equals 9.",
            "At x equals 2, the tangent slope is 4."
        ], [
            "The curve rises as x increases.",
            "The tangent slope at x equals 2 is positive and equals 4.",
            "The slope describes the instantaneous rate of change, not the average change across the whole curve."
        ], (["x", "f(x)"], [[1, 1], [2, 4], [3, 9]])),
        note("common_mistake", "The derivative f prime of x is a rate or slope. It is not the same as the function value f of x."),
        key_points(
            "Derivative is the limit of average rate of change as the interval shrinks to zero.",
            "Geometrically, the derivative is the slope of the tangent.",
            "For related rates, differentiate the relationship with respect to time before substituting the instant's values."
        )
    ]
)

T_MONOTONIC = lesson(
    "The sign of the first derivative tells whether a function is increasing or decreasing. A change in the sign around a stationary point can identify a local maximum or minimum.",
    [
        "Use the sign of the first derivative to identify increasing and decreasing intervals.",
        "Find stationary points by solving f prime of x equals zero.",
        "Apply the first derivative test and second derivative test for local maxima and minima.",
        "Distinguish local extrema from absolute extrema on a closed interval.",
        "Interpret turning points from a graph and a sign chart."
    ],
    [
        definition("Increasing and decreasing functions", "On an interval, a differentiable function is increasing where its derivative is positive and decreasing where its derivative is negative. A zero derivative at an isolated point does not by itself prove a maximum or minimum."),
        example("Increasing, decreasing and turning points", "Study f(x) equals x cubed minus 3x squared plus 2.", [
            "Differentiate: f prime of x equals 3x squared minus 6x, which factors as 3x times (x minus 2).",
            "Stationary points satisfy 3x times (x minus 2) equals zero. Therefore x equals 0 or x equals 2.",
            "For x less than 0, both factors are negative, so the derivative is positive: the function is increasing.",
            "For 0 less than x less than 2, the first factor is positive and the second negative, so the derivative is negative: the function is decreasing.",
            "For x greater than 2, both factors are positive, so the derivative is positive: the function is increasing.",
            "At x equals 0 the sign changes from positive to negative, so there is a local maximum. f(0) equals 2.",
            "At x equals 2 the sign changes from negative to positive, so there is a local minimum. f(2) equals minus 2."
        ], "Increasing on (minus infinity, 0) and (2, infinity); decreasing on (0, 2). Local maximum value 2 at x equals 0; local minimum value minus 2 at x equals 2."),
        graph("Cubic function with a local maximum and minimum", ("x", "unit"), ("f(x)", "unit"), "A cubic curve rises to a local maximum at (0, 2), falls to a local minimum at (2, minus 2), then rises again.", [
            "At x equals 0, f(x) equals 2: local maximum.",
            "At x equals 1, f(x) equals 0.",
            "At x equals 2, f(x) equals minus 2: local minimum.",
            "The curve rises before x equals 0, falls between 0 and 2, and rises after x equals 2."
        ], [
            "The derivative changes positive to negative at x equals 0, identifying a local maximum.",
            "The derivative changes negative to positive at x equals 2, identifying a local minimum.",
            "A stationary point without a sign change need not be an extremum."
        ], (["x", "f(x)"], [[-1, -2], [0, 2], [1, 0], [2, -2], [3, 2]])),
        table("First derivative sign chart", ["Interval", "Sign of f prime", "Behaviour"], [
            ["x less than 0", "Positive", "Increasing"],
            ["0 less than x less than 2", "Negative", "Decreasing"],
            ["x greater than 2", "Positive", "Increasing"]
        ], "Positive derivative: increasing. Negative derivative: decreasing. Sign change positive to negative: local maximum. Negative to positive: local minimum."),
        definition("Second derivative test", "At a stationary point x equals a, if f prime of a is zero and f double prime of a is positive, the function has a local minimum. If f double prime of a is negative, it has a local maximum. If f double prime of a is zero, this test is inconclusive."),
        example("Second derivative test for the cubic", "Use the second derivative test for f(x) equals x cubed minus 3x squared plus 2.", [
            "The first derivative is 3x squared minus 6x. The stationary points are x equals 0 and x equals 2.",
            "The second derivative is 6x minus 6.",
            "At x equals 0, the second derivative is minus 6, which is negative. Therefore there is a local maximum at x equals 0, with value 2.",
            "At x equals 2, the second derivative is 6, which is positive. Therefore there is a local minimum at x equals 2, with value minus 2."
        ], "The second derivative test confirms the local maximum at (0, 2) and the local minimum at (2, minus 2)."),
        text("Absolute maxima and minima on a closed interval", "To find an absolute maximum or minimum on a closed interval, evaluate the function at every critical point inside the interval and at both endpoints. Compare all these values. The largest is the absolute maximum and the smallest is the absolute minimum."),
        note("common_mistake", "A stationary point means f prime equals zero. It is not automatically a maximum or minimum; check the sign on both sides."),
        key_points(
            "Find critical points by solving f prime equals zero, and also check where the derivative is undefined if the function is defined there.",
            "Use a sign chart to identify increasing and decreasing intervals.",
            "A positive-to-negative derivative sign change gives a local maximum; negative-to-positive gives a local minimum."
        )
    ]
)

TOPICS = {"rates-of-change": T_RATES, "increasing-decreasing-extrema": T_MONOTONIC}
SOURCES = [
    {"title": "Mathematics Part I, Class XII, Applications of Derivatives", "publisher": "NCERT", "detail": "Curriculum alignment reference; SAARTHI explanations and worked examples are original.", "url": "https://ncert.nic.in/textbook.php"},
    {"title": "CBSE Senior Secondary Curriculum 2026-27, Mathematics", "publisher": "CBSE", "detail": "Syllabus scope reference: rates of change, increasing/decreasing functions, maxima and minima.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Maths_SecP2_2026-27.pdf"}
]
