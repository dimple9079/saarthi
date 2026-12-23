"""Class XI Physics - Motion in a Straight Line. Original explanations written for SAARTHI,
aligned to NCERT Physics Part I, Chapter 2 and the CBSE Class XI syllabus (Unit II Kinematics)."""
from app.seed.blocks import definition, equation, example, graph, key_points, lesson, note, text, var

T_POSITION = lesson(
    "To describe motion along a straight line we choose an origin, a positive direction and a clock. "
    "Position tells where an object is; displacement tells how its position changed; path length tells how far it actually travelled.",
    [
        "Describe a frame of reference for motion along a straight line.",
        "State the position of an object as a signed coordinate.",
        "Distinguish path length (distance) from displacement.",
        "Calculate displacement as final position minus initial position.",
    ],
    [
        text(
            "Frame of reference",
            "Motion is always described relative to something. A frame of reference for straight-line motion has three parts: "
            "a fixed reference point called the origin, a straight line through it called the x-axis with one direction chosen as positive, "
            "and a clock to measure time.",
            "Imagine a long straight corridor. Stand at the classroom door and call that point the origin, x equals zero. "
            "Decide that walking towards the staircase is the positive direction. Walking towards the library, the other way, is then negative.",
        ),
        definition(
            "Position",
            "The position of an object is its coordinate x on the chosen axis, measured from the origin. It has a sign. "
            "x equals plus 5 metres means 5 metres on the positive side; x equals minus 3 metres means 3 metres on the negative side.",
        ),
        definition(
            "Path length (distance travelled)",
            "Path length is the total length of the path actually covered. It is a scalar: it has only magnitude, is never negative, "
            "and it can only increase or stay the same as time passes.",
        ),
        definition(
            "Displacement",
            "Displacement is the change in position. It is a vector quantity: on a straight line its direction is shown by its sign, "
            "plus for the positive direction and minus for the negative direction.",
        ),
        equation(
            "Displacement",
            "Δx = x₂ − x₁",
            "Delta x equals x 2 minus x 1. In words: displacement equals final position minus initial position.",
            [
                var("Δx", "delta x", "displacement, the change in position", "metre (m)"),
                var("x₂", "x 2", "final position", "metre (m)"),
                var("x₁", "x 1", "initial position", "metre (m)"),
            ],
            "If the result is positive the object ended up on the positive side of where it started; if negative, on the negative side; "
            "if zero, it returned to its starting point, however far it walked.",
        ),
        example(
            "Walking in the corridor",
            "A student starts at the door, x equals 0 metres, walks 50 metres in the positive direction to the staircase, "
            "then turns back and walks 30 metres to a notice board. Find the path length and the displacement.",
            [
                "First part of the walk: 50 metres. Second part: 30 metres.",
                "Path length equals 50 plus 30, which is 80 metres.",
                "Final position: x₂ equals 50 minus 30, which is plus 20 metres. Initial position x₁ equals 0.",
                "Displacement Δx equals x₂ minus x₁, which is 20 minus 0, equal to plus 20 metres.",
            ],
            "Path length is 80 metres. Displacement is plus 20 metres, that is, 20 metres in the positive direction.",
        ),
        example(
            "Returning to the start",
            "The student then walks from the notice board back to the door. What is the displacement for the whole trip?",
            [
                "Final position equals 0 metres, which is the same as the initial position.",
                "Displacement equals 0 minus 0, which is zero.",
                "Path length for the whole trip equals 50 plus 30 plus 20, which is 100 metres.",
            ],
            "Displacement is zero even though the path length is 100 metres.",
        ),
        graph(
            "Position–time graph of an object at rest",
            ("Time", "second (s)"),
            ("Position x", "metre (m)"),
            "A horizontal straight line, parallel to the time axis, at x equals plus 20 metres.",
            ["At t equals 0 seconds, x equals 20 metres.", "At t equals 10 seconds, x is still 20 metres."],
            [
                "The position does not change with time, so the object is at rest.",
                "The displacement over any time interval is zero.",
            ],
            (["Time (s)", "Position (m)"], [[0, 20], [5, 20], [10, 20]]),
        ),
        note(
            "common_mistake",
            "Distance and displacement are equal in size only when the object moves in one direction without turning back. "
            "Otherwise the magnitude of displacement is smaller than the path length.",
        ),
        key_points(
            "Choose an origin, a positive direction and a clock before describing motion.",
            "Position is a signed coordinate x.",
            "Displacement Δx equals x₂ minus x₁; it can be positive, negative or zero.",
            "Path length is never negative and is always greater than or equal to the magnitude of displacement.",
        ),
    ],
)

T_VELOCITY = lesson(
    "Speed tells how fast an object moves; velocity tells how fast and in which direction. "
    "Average values use the whole time interval; instantaneous values describe a single moment.",
    [
        "Define average velocity and average speed.",
        "Explain why average speed can be greater than the magnitude of average velocity.",
        "Define instantaneous velocity as a limit and as a derivative.",
        "Interpret velocity as the slope of a position–time graph.",
    ],
    [
        equation(
            "Average velocity",
            "v̄ = Δx / Δt = (x₂ − x₁) / (t₂ − t₁)",
            "v bar equals delta x divided by delta t, which equals x 2 minus x 1, divided by t 2 minus t 1.",
            [
                var("v̄", "v bar", "average velocity", "metre per second (m/s)"),
                var("Δx", "delta x", "displacement", "metre (m)"),
                var("Δt", "delta t", "time interval", "second (s)"),
            ],
            "Average velocity has the same sign as the displacement. It depends only on where the object started and ended, not on the route.",
        ),
        equation(
            "Average speed",
            "average speed = total path length / total time",
            "Average speed equals total path length divided by total time taken.",
            [
                var("path length", "path length", "total distance actually travelled", "metre (m)"),
                var("time", "time", "total time taken", "second (s)"),
            ],
            "Average speed is a scalar and is never negative.",
        ),
        example(
            "Average speed versus average velocity",
            "Using the corridor walk: the student covers a path length of 80 metres with a displacement of plus 20 metres, taking 40 seconds in total. "
            "Find the average speed and the average velocity.",
            [
                "Average speed equals 80 metres divided by 40 seconds, which is 2 metres per second.",
                "Average velocity equals 20 metres divided by 40 seconds, which is plus 0.5 metres per second.",
            ],
            "Average speed is 2 metres per second; average velocity is 0.5 metres per second in the positive direction. "
            "Average speed is greater because the student turned back.",
        ),
        text(
            "Instantaneous velocity",
            "A car's speedometer shows how fast it is moving at that moment, not over the whole journey. "
            "To find velocity at one instant, we take the average velocity over a smaller and smaller time interval around that instant.",
            "As delta t becomes very small, approaching zero, the ratio delta x by delta t approaches a definite value. "
            "That limiting value is the instantaneous velocity. In calculus it is the derivative of position with respect to time.",
        ),
        equation(
            "Instantaneous velocity",
            "v = lim(Δt→0) Δx/Δt = dx/dt",
            "v equals the limit, as delta t tends to zero, of delta x divided by delta t. This equals d x by d t, the derivative of x with respect to t.",
            [
                var("v", "v", "instantaneous velocity", "metre per second (m/s)"),
                var("dx/dt", "d x by d t", "rate of change of position with time", "metre per second (m/s)"),
            ],
            "Instantaneous speed is the magnitude of instantaneous velocity. For example, velocities of plus 3 and minus 3 metres per second both mean a speed of 3 metres per second.",
        ),
        example(
            "Velocity from a position formula",
            "The position of an object is x equals 2 t squared plus 3 t, where x is in metres and t in seconds. "
            "Find its velocity at t equals 2 seconds, and its average velocity from t equals 0 to t equals 2 seconds.",
            [
                "Differentiate: v equals d x by d t equals 4 t plus 3.",
                "At t equals 2 seconds: v equals 4 times 2 plus 3, which is 11 metres per second.",
                "Position at t equals 0 is 0 metres. Position at t equals 2: 2 times 4 plus 3 times 2, which is 14 metres.",
                "Average velocity equals 14 minus 0, divided by 2 minus 0, which is 7 metres per second.",
            ],
            "Instantaneous velocity at 2 seconds is 11 metres per second; average velocity over the first 2 seconds is 7 metres per second.",
        ),
        graph(
            "Position–time graph for uniform velocity",
            ("Time", "second (s)"),
            ("Position x", "metre (m)"),
            "A straight line rising from the origin with a constant slope.",
            [
                "At t equals 0 seconds, x equals 0 metres.",
                "At t equals 2 seconds, x equals 10 metres.",
                "At t equals 4 seconds, x equals 20 metres.",
            ],
            [
                "Equal displacements happen in equal time intervals, so the velocity is constant.",
                "Slope equals change in x divided by change in t, which is 20 divided by 4, equal to 5 metres per second. This slope is the velocity.",
                "A steeper line would mean a larger velocity. A line sloping downward would mean a negative velocity.",
            ],
            (["Time (s)", "Position (m)"], [[0, 0], [1, 5], [2, 10], [3, 15], [4, 20]]),
        ),
        key_points(
            "Average velocity equals displacement divided by time; average speed equals path length divided by time.",
            "Instantaneous velocity v equals d x by d t.",
            "On a position–time graph, the slope at a point is the velocity at that instant.",
            "Speed is the magnitude of velocity and is never negative.",
        ),
    ],
)

T_ACCELERATION = lesson(
    "Acceleration is the rate at which velocity changes with time. It tells how quickly an object speeds up, slows down or changes direction along the line.",
    [
        "Define average and instantaneous acceleration.",
        "Use the sign of acceleration together with the sign of velocity to decide whether an object is speeding up or slowing down.",
        "Interpret acceleration as the slope of a velocity–time graph and displacement as the area under it.",
    ],
    [
        equation(
            "Average acceleration",
            "ā = Δv / Δt = (v₂ − v₁) / (t₂ − t₁)",
            "a bar equals delta v divided by delta t, which equals v 2 minus v 1, divided by t 2 minus t 1.",
            [
                var("ā", "a bar", "average acceleration", "metre per second squared (m/s²)"),
                var("Δv", "delta v", "change in velocity", "metre per second (m/s)"),
                var("Δt", "delta t", "time interval", "second (s)"),
            ],
            "The SI unit, metre per second squared, means metre per second of velocity change in every second.",
        ),
        equation(
            "Instantaneous acceleration",
            "a = lim(Δt→0) Δv/Δt = dv/dt",
            "a equals the limit, as delta t tends to zero, of delta v divided by delta t, which equals d v by d t.",
            [var("a", "a", "instantaneous acceleration", "metre per second squared (m/s²)")],
            "Since v equals d x by d t, acceleration is also the second derivative of position: d squared x by d t squared.",
        ),
        text(
            "Speeding up or slowing down",
            "The sign of acceleration alone does not tell you whether an object is speeding up. Compare the signs of velocity and acceleration.",
            "If velocity and acceleration have the same sign, the speed increases. If they have opposite signs, the speed decreases. "
            "Slowing down is often called retardation or deceleration.",
            "Example: a car moving in the negative direction with velocity minus 10 metres per second and acceleration minus 2 metres per second squared is speeding up, "
            "because both are negative.",
        ),
        example(
            "A car speeding up",
            "A car's velocity increases from 5 metres per second to 25 metres per second in 4 seconds along a straight road. Find its average acceleration.",
            ["Change in velocity: 25 minus 5, which is 20 metres per second.", "Average acceleration: 20 divided by 4, which is 5 metres per second squared."],
            "The average acceleration is plus 5 metres per second squared.",
        ),
        example(
            "A bus braking",
            "A bus moving at 20 metres per second brakes and stops in 5 seconds. Find its acceleration.",
            ["Change in velocity: 0 minus 20, which is minus 20 metres per second.", "Acceleration: minus 20 divided by 5, which is minus 4 metres per second squared."],
            "The acceleration is minus 4 metres per second squared. It is opposite to the velocity, so the bus slows down.",
        ),
        graph(
            "Velocity–time graph for uniform acceleration",
            ("Time", "second (s)"),
            ("Velocity v", "metre per second (m/s)"),
            "A straight line rising with constant slope, starting at 5 metres per second on the velocity axis.",
            [
                "At t equals 0 seconds, v equals 5 metres per second. This intercept is the initial velocity.",
                "At t equals 4 seconds, v equals 25 metres per second.",
            ],
            [
                "Slope equals change in v divided by change in t, which is 20 divided by 4, equal to 5 metres per second squared. The slope is the acceleration.",
                "The area under the line between t equals 0 and t equals 4 seconds is a trapezium with parallel sides 5 and 25 and width 4. "
                "Area equals one half times 5 plus 25, times 4, which is 60 metres. This area is the displacement.",
            ],
            (["Time (s)", "Velocity (m/s)"], [[0, 5], [1, 10], [2, 15], [3, 20], [4, 25]]),
        ),
        note(
            "common_mistake",
            "Zero velocity does not mean zero acceleration. A ball thrown straight up has zero velocity at its highest point, "
            "but its acceleration is still g, about 9.8 metres per second squared, directed downward.",
        ),
        key_points(
            "Average acceleration equals change in velocity divided by time taken.",
            "Instantaneous acceleration a equals d v by d t.",
            "Same signs of v and a: speeding up. Opposite signs: slowing down.",
            "On a velocity–time graph, slope gives acceleration and area under the graph gives displacement.",
        ),
    ],
)

T_EQUATIONS = lesson(
    "For motion along a straight line with constant acceleration, four simple equations connect initial velocity, final velocity, acceleration, time and displacement.",
    [
        "State the kinematic equations for uniformly accelerated motion.",
        "Know the condition under which they apply.",
        "Derive them from a velocity–time graph.",
        "Choose the right equation and solve problems, including free fall.",
    ],
    [
        note(
            "tip",
            "These equations are valid only when acceleration is constant in magnitude and direction, and the motion is along a straight line. "
            "Choose a positive direction first and give every quantity the correct sign.",
        ),
        equation(
            "First equation of motion",
            "v = u + at",
            "v equals u plus a t.",
            [
                var("v", "v", "final velocity", "m/s"),
                var("u", "u", "initial velocity", "m/s"),
                var("a", "a", "constant acceleration", "m/s²"),
                var("t", "t", "time taken", "s"),
            ],
            "Acceleration is the change in velocity per second, so after t seconds the velocity has changed by a times t.",
            "Constant acceleration.",
        ),
        equation(
            "Second equation of motion",
            "s = ut + ½at²",
            "s equals u t plus one half a t squared.",
            [
                var("s", "s", "displacement in time t", "m"),
                var("u", "u", "initial velocity", "m/s"),
                var("a", "a", "constant acceleration", "m/s²"),
                var("t", "t", "time taken", "s"),
            ],
            "u t is the displacement the object would have with no acceleration; one half a t squared is the extra displacement caused by acceleration.",
            "Constant acceleration.",
        ),
        equation(
            "Third equation of motion",
            "v² = u² + 2as",
            "v squared equals u squared plus 2 a s.",
            [
                var("v", "v", "final velocity", "m/s"),
                var("u", "u", "initial velocity", "m/s"),
                var("a", "a", "constant acceleration", "m/s²"),
                var("s", "s", "displacement", "m"),
            ],
            "Use this equation when time is not given and not asked.",
            "Constant acceleration.",
        ),
        equation(
            "Displacement from average velocity",
            "s = ((u + v) / 2) × t",
            "s equals u plus v, divided by 2, multiplied by t.",
            [var("s", "s", "displacement", "m"), var("u", "u", "initial velocity", "m/s"), var("v", "v", "final velocity", "m/s"), var("t", "t", "time", "s")],
            "When acceleration is constant, the average velocity is exactly halfway between u and v.",
            "Constant acceleration.",
        ),
        text(
            "Graphical derivation",
            "Draw a velocity–time graph for constant acceleration. It is a straight line starting at velocity u when t equals 0 and reaching velocity v at time t.",
            "The slope of this line is the acceleration: a equals v minus u, divided by t. Rearranging gives v equals u plus a t, the first equation.",
            "The displacement is the area under the line. This area is a rectangle of height u and width t, giving u t, plus a triangle of width t and height v minus u, which is a t. "
            "The triangle's area is one half times t times a t, which is one half a t squared. Adding: s equals u t plus one half a t squared, the second equation.",
            "Substituting t equals v minus u, divided by a, into s equals u plus v, divided by 2, times t gives s equals v squared minus u squared, divided by 2 a. "
            "Rearranging gives v squared equals u squared plus 2 a s, the third equation.",
        ),
        example(
            "Stopping distance of a car",
            "A car moving at 30 metres per second brakes with a constant acceleration of minus 5 metres per second squared. How far does it travel before stopping, and how long does it take?",
            [
                "Known: u equals 30 metres per second, v equals 0, a equals minus 5 metres per second squared. Time is not given, so use v squared equals u squared plus 2 a s.",
                "0 equals 30 squared plus 2 times minus 5 times s. That is 0 equals 900 minus 10 s.",
                "So s equals 900 divided by 10, which is 90 metres.",
                "For time, use v equals u plus a t: 0 equals 30 minus 5 t, so t equals 6 seconds.",
            ],
            "The car travels 90 metres and stops after 6 seconds.",
        ),
        example(
            "Ball thrown vertically upward",
            "A ball is thrown straight up with a speed of 20 metres per second. Taking g equals 10 metres per second squared and ignoring air resistance, find the maximum height and the time to reach it.",
            [
                "Take upward as positive. Then u equals plus 20 metres per second and a equals minus 10 metres per second squared. At the highest point v equals 0.",
                "Using v squared equals u squared plus 2 a s: 0 equals 400 minus 20 s, so s equals 20 metres.",
                "Using v equals u plus a t: 0 equals 20 minus 10 t, so t equals 2 seconds.",
            ],
            "Maximum height is 20 metres, reached after 2 seconds.",
        ),
        text(
            "Choosing an equation",
            "List the five quantities u, v, a, s and t. Write down the three you know and the one you need. "
            "Pick the equation that contains exactly those four. "
            "No time involved: v squared equals u squared plus 2 a s. No final velocity: s equals u t plus one half a t squared. No displacement: v equals u plus a t. No acceleration: s equals u plus v, over 2, times t.",
        ),
        key_points(
            "v equals u plus a t.",
            "s equals u t plus one half a t squared.",
            "v squared equals u squared plus 2 a s.",
            "Valid only for constant acceleration along a straight line; signs depend on the chosen positive direction.",
            "In free fall near Earth's surface, acceleration is g, about 9.8 metres per second squared, directed downward.",
        ),
    ],
)

T_GRAPHS = lesson(
    "Motion graphs show how position, velocity and acceleration change with time. Each graph has a shape, a slope and an area that carry physical meaning. "
    "Here every graph is described in words and as a data table so it can be understood without seeing it.",
    [
        "Describe position–time, velocity–time and acceleration–time graphs for common kinds of motion.",
        "Use slope to find velocity or acceleration.",
        "Use area under a velocity–time graph to find displacement.",
        "Read a multi-stage velocity–time graph from a data table.",
    ],
    [
        text(
            "How to read a graph without seeing it",
            "For each graph, first note what is on the horizontal axis and what is on the vertical axis, with units. "
            "Then note the shape: horizontal line, straight sloping line, or curve. "
            "Then ask two questions: what does the slope mean, and what does the area under the graph mean?",
        ),
        graph(
            "Position–time graph: object at rest",
            ("Time", "second (s)"),
            ("Position x", "metre (m)"),
            "Horizontal straight line.",
            ["Position stays at 10 metres at all times."],
            ["Slope is zero, so velocity is zero. The object is at rest."],
            (["Time (s)", "Position (m)"], [[0, 10], [2, 10], [4, 10]]),
        ),
        graph(
            "Position–time graph: uniform velocity",
            ("Time", "second (s)"),
            ("Position x", "metre (m)"),
            "Straight line sloping upward.",
            ["Starts at x equals 0. Rises by 3 metres every second."],
            ["Constant slope of 3 metres per second, so the velocity is constant at plus 3 metres per second.", "A line sloping downward would mean a constant negative velocity."],
            (["Time (s)", "Position (m)"], [[0, 0], [1, 3], [2, 6], [3, 9], [4, 12]]),
        ),
        graph(
            "Position–time graph: uniform positive acceleration from rest",
            ("Time", "second (s)"),
            ("Position x", "metre (m)"),
            "A curve that starts flat at the origin and becomes steeper and steeper, bending upward. This shape is part of a parabola, because x equals one half a t squared.",
            ["With a equals 2 metres per second squared: x is 0 at 0 seconds, 1 metre at 1 second, 4 metres at 2 seconds, 9 metres at 3 seconds."],
            ["The slope increases with time, so the velocity increases: the object is speeding up.", "Each second the position increases by more than the previous second: 1, then 3, then 5 metres."],
            (["Time (s)", "Position (m)"], [[0, 0], [1, 1], [2, 4], [3, 9], [4, 16]]),
        ),
        graph(
            "Velocity–time graph: uniform velocity",
            ("Time", "second (s)"),
            ("Velocity v", "metre per second (m/s)"),
            "Horizontal straight line at 3 metres per second.",
            ["Velocity is 3 metres per second at every instant."],
            ["Slope is zero, so acceleration is zero.", "Area under the line from 0 to 4 seconds is a rectangle: 3 times 4, which is 12 metres of displacement."],
            (["Time (s)", "Velocity (m/s)"], [[0, 3], [2, 3], [4, 3]]),
        ),
        graph(
            "Velocity–time graph: uniform acceleration",
            ("Time", "second (s)"),
            ("Velocity v", "metre per second (m/s)"),
            "Straight line sloping upward from the origin.",
            ["Velocity increases by 2 metres per second every second, from 0 to 8 metres per second in 4 seconds."],
            ["Slope equals 2 metres per second squared, the acceleration.", "Area is a triangle: one half times 4 times 8, which is 16 metres. This matches x equals one half a t squared with a equals 2 and t equals 4."],
            (["Time (s)", "Velocity (m/s)"], [[0, 0], [1, 2], [2, 4], [3, 6], [4, 8]]),
        ),
        graph(
            "Acceleration–time graph: uniform acceleration",
            ("Time", "second (s)"),
            ("Acceleration a", "metre per second squared (m/s²)"),
            "Horizontal straight line at 2 metres per second squared.",
            ["Acceleration is 2 metres per second squared throughout."],
            ["The area under an acceleration–time graph is the change in velocity: 2 times 4, which is 8 metres per second over 4 seconds."],
            (["Time (s)", "Acceleration (m/s²)"], [[0, 2], [2, 2], [4, 2]]),
        ),
        example(
            "Reading a three-stage journey",
            "A scooter's velocity–time data: it starts from rest and speeds up steadily to 10 metres per second in 5 seconds; "
            "it moves at a steady 10 metres per second from 5 to 10 seconds; then it slows steadily to rest from 10 to 15 seconds. "
            "Find the acceleration in each stage and the total displacement.",
            [
                "Stage 1, 0 to 5 seconds: acceleration equals 10 minus 0, divided by 5, which is 2 metres per second squared. Area is a triangle: one half times 5 times 10, which is 25 metres.",
                "Stage 2, 5 to 10 seconds: velocity is constant, so acceleration is 0. Area is a rectangle: 5 times 10, which is 50 metres.",
                "Stage 3, 10 to 15 seconds: acceleration equals 0 minus 10, divided by 5, which is minus 2 metres per second squared. Area is a triangle: 25 metres.",
                "Total displacement equals 25 plus 50 plus 25, which is 100 metres.",
            ],
            "Accelerations are plus 2, 0 and minus 2 metres per second squared. Total displacement is 100 metres.",
        ),
        graph(
            "Velocity–time graph of the three-stage scooter journey",
            ("Time", "second (s)"),
            ("Velocity v", "metre per second (m/s)"),
            "A trapezium shape: a straight line rising from 0 to 10 metres per second over the first 5 seconds, a flat line at 10 metres per second from 5 to 10 seconds, then a straight line falling to 0 at 15 seconds.",
            ["Corner points: (0 s, 0 m/s), (5 s, 10 m/s), (10 s, 10 m/s), (15 s, 0 m/s)."],
            ["Rising part: positive slope, speeding up. Flat part: zero slope, constant velocity. Falling part: negative slope, slowing down.", "Total area under the graph equals 100 metres, the displacement."],
            (["Time (s)", "Velocity (m/s)"], [[0, 0], [5, 10], [10, 10], [15, 0]]),
        ),
        note(
            "common_mistake",
            "On a velocity–time graph, a line falling towards the time axis means slowing down, not moving backwards. "
            "The object moves backwards only when the velocity itself becomes negative, that is, the graph goes below the time axis.",
        ),
        key_points(
            "Slope of position–time graph equals velocity.",
            "Slope of velocity–time graph equals acceleration.",
            "Area under velocity–time graph equals displacement; area under acceleration–time graph equals change in velocity.",
            "Uniform acceleration: velocity–time graph is a straight line and position–time graph is a parabola.",
        ),
    ],
)

TOPICS = {
    "position-and-displacement": T_POSITION,
    "speed-and-velocity": T_VELOCITY,
    "acceleration": T_ACCELERATION,
    "equations-of-motion": T_EQUATIONS,
    "motion-graphs": T_GRAPHS,
}

# Hindi draft of topic 1. Machine-assisted translation: kept in REVIEW status and therefore
# never shown to students until a human reviewer approves it.
T_POSITION_HI_DRAFT = lesson(
    "सरल रेखा में गति का वर्णन करने के लिए हम एक मूल बिंदु, एक धनात्मक दिशा और एक घड़ी चुनते हैं। स्थिति बताती है कि वस्तु कहाँ है; विस्थापन बताता है कि उसकी स्थिति कितनी बदली; पथ-लंबाई बताती है कि उसने वास्तव में कितनी दूरी तय की।",
    ["सरल रेखा में गति के लिए निर्देश-तंत्र का वर्णन करना।", "पथ-लंबाई और विस्थापन में अंतर करना।"],
    [
        definition("स्थिति (Position)", "चुने गए अक्ष पर मूल बिंदु से मापा गया निर्देशांक x। इसका चिह्न होता है।"),
        definition("विस्थापन (Displacement)", "स्थिति में परिवर्तन। यह एक सदिश राशि है।"),
        equation(
            "विस्थापन",
            "Δx = x₂ − x₁",
            "डेल्टा x बराबर x 2 घटा x 1। अर्थात् विस्थापन बराबर अंतिम स्थिति घटा प्रारंभिक स्थिति।",
            [var("Δx", "डेल्टा x", "विस्थापन", "मीटर (m)")],
        ),
    ],
)

SOURCES = [
    {
        "title": "Physics Part I, Textbook for Class XI, Chapter 2: Motion in a Straight Line",
        "publisher": "NCERT",
        "detail": "Rationalised edition (2023-24 onward). Used for curriculum alignment; explanations and examples in SAARTHI are original.",
        "url": "https://ncert.nic.in/textbook/pdf/keph102.pdf",
    },
    {
        "title": "CBSE Senior Secondary Curriculum, Physics (Class XI), Unit II: Kinematics",
        "publisher": "CBSE",
        "detail": "Syllabus scope reference.",
        "url": "https://cbseacademic.nic.in/curriculum_2026.html",
    },
]
