"""Reviewer-ready DRAFT content package for CBSE Class XI Physics Chapter 4: Laws of Motion.

CRITICAL ACADEMIC GOVERNANCE:
- Every topic, lesson block, FBD template, practice question, and assessment question in this module is strictly DRAFT.
- Nothing in this module is approved for student publication.
- Requires independent subject-teacher review through the existing /review workflow before publication.
- Does not invent NCERT textbook editions, page numbers, external citations, or approval records.
- Braille-maths strings follow linear ASCII/Nemeth-style notation as draft guidance awaiting lou_translate
  and independent Braille-teacher verification.
"""
from __future__ import annotations

LAWS_OF_MOTION_CHAPTER_TITLE = "Laws of Motion"
LAWS_OF_MOTION_CLASS_LEVEL = 11
LAWS_OF_MOTION_SUBJECT_SLUG = "physics"
LAWS_OF_MOTION_PROVENANCE = (
    "SAARTHI internal draft aligned with CBSE Class XI Physics Ch 4 (Laws of Motion). "
    "NCERT edition/page citation NOT yet verified — teacher must attach verified source. "
    "Status: draft / awaiting independent review."
)

DRAFT_TOPICS: list[dict] = [
    {
        "slug": "newtons-three-laws-and-inertia",
        "order": 1,
        "title": "Newton's three laws of motion and inertia",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": (
            "Inertia and mass as a measure of inertia, Newton's first, second, and third laws of motion, "
            "derivation of F_net = m a from rate of change of linear momentum, SI units, and action-reaction pairs."
        ),
        "learning_objectives": [
            "State Newton's first, second, and third laws clearly in words, equations, spoken maths, and SI units.",
            "Distinguish inertia from force and explain why mass is the quantitative measure of inertia.",
            "Derive F_net = m a from F_net = dp/dt for constant mass.",
            "Explain why action-reaction forces act on different bodies and therefore never cancel on a single object.",
        ],
        "misconceptions": [
            "A moving object does not require a continuous net force to keep moving at constant velocity; zero net force maintains uniform motion.",
            "Action and reaction act on TWO DIFFERENT objects, so they never cancel each other on the same free-body diagram.",
            "Inertia is a property of matter, NOT a force measured in newtons.",
        ],
        "sections": [
            {
                "type": "text",
                "heading": "Why do objects keep moving or resist change?",
                "paragraphs": [
                    "Before Newton, many people assumed that a continuous push is needed to keep any object moving. "
                    "In everyday experience, a sliding book stops because friction opposes it. When external resistive forces "
                    "are removed, an object moving at constant velocity keeps moving in a straight line without any net push.",
                    "Mass is the quantitative measure of inertia: a heavier suitcase needs a greater net force than an empty "
                    "school bag to produce the same acceleration.",
                ],
            },
            {
                "type": "definition",
                "term": "Inertia and Newton's First Law (Law of Inertia)",
                "definition": (
                    "Every body continues in its state of rest or of uniform motion in a straight line unless compelled by "
                    "an external net force to change that state. Inertia is the inherent tendency of a body to resist any "
                    "change in its state of rest, speed, or direction of motion."
                ),
            },
            {
                "type": "definition",
                "term": "Newton's Second Law of Motion",
                "definition": (
                    "The rate of change of linear momentum of a body is directly proportional to the applied net external "
                    "force and takes place in the direction of that force."
                ),
            },
            {
                "type": "equation",
                "label": "Newton's Second Law (Constant Mass)",
                "notation": "F_net = m × a",
                "spoken": "F net equals m times a. In words: net external force equals mass multiplied by acceleration.",
                "braille_maths": "F_net = m*a (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "F_net", "spoken": "F net", "meaning": "vector sum of all external forces on the body", "unit": "newton (N)"},
                    {"symbol": "m", "spoken": "m", "meaning": "mass of the body (assumed constant)", "unit": "kilogram (kg)"},
                    {"symbol": "a", "spoken": "a", "meaning": "acceleration of the body", "unit": "metre per second squared (m/s²)"},
                ],
                "conditions": "Valid in an inertial frame of reference when mass m is constant.",
                "explanation": "Derivation: F_net = k × (dp/dt) = k × d(m v)/dt. For constant mass m, F_net = k × m × (dv/dt) = k × m × a. In SI units, 1 N is defined as the force that gives 1 kg an acceleration of 1 m/s², so k = 1.",
            },
            {
                "type": "definition",
                "term": "Newton's Third Law of Motion",
                "definition": (
                    "To every action there is always an equal and opposite reaction. Whenever body A exerts a force F_AB on "
                    "body B, body B simultaneously exerts a force F_BA = −F_AB on body A."
                ),
            },
            {
                "type": "table",
                "caption": "Accessible comparison of action-reaction force pairs",
                "spoken_summary": "Three everyday examples showing the two separate bodies on which action and reaction act.",
                "columns": ["Situation", "Action force (body on body)", "Reaction force (body on body)", "Why they do not cancel"],
                "rows": [
                    ["Book on a table", "Book pushes table downward", "Table pushes book upward (normal reaction)", "One acts on table; one acts on book"],
                    ["Walking forward", "Foot pushes ground backward", "Ground pushes foot forward (static friction)", "One acts on ground; one acts on foot"],
                    ["Swimmer pushing wall", "Hands push wall backward", "Wall pushes swimmer forward", "One acts on wall; one acts on swimmer"],
                ],
            },
            {
                "type": "worked_example",
                "title": "Acceleration under a net horizontal force",
                "problem": "A net horizontal force of 20 N acts on a 4 kg block on a smooth surface. Find the acceleration.",
                "steps": [
                    "Identify given quantities: F_net = 20 N, m = 4 kg.",
                    "Apply Newton's Second Law along the horizontal axis: F_net = m × a.",
                    "Solve for acceleration: a = F_net / m = 20 / 4 = 5 m/s².",
                ],
                "answer": "a = 5 m/s² in the direction of the net force.",
            },
            {
                "type": "key_points",
                "items": [
                    "1 newton (N) = 1 kg·m/s².",
                    "Zero net force implies zero acceleration, meaning either rest OR constant velocity.",
                    "Action and reaction are equal in magnitude, opposite in direction, simultaneous, of the same nature, and act on DIFFERENT bodies.",
                ],
            },
            {
                "type": "note",
                "kind": "common_mistake",
                "body": "Students often claim a book's weight mg and the table's normal reaction N form an action-reaction pair. They do not: both act on the book and are both balanced because acceleration is zero.",
            },
            {
                "type": "note",
                "kind": "syllabus",
                "body": "Draft lesson pending independent Physics teacher review. Spoken/Braille equation guidance and NCERT textbook citation must be verified before publication.",
            },
        ],
    },
    {
        "slug": "momentum-impulse-and-conservation",
        "order": 2,
        "title": "Momentum, impulse, and conservation of momentum",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": (
            "Linear momentum p = m v, impulse J = F_avg Δt = Δp, derivation of conservation of linear momentum "
            "for an isolated system, and recoil/collision numericals."
        ),
        "learning_objectives": [
            "Calculate linear momentum and impulse with sign conventions and SI units (kg·m/s or N·s).",
            "Explain why increasing collision duration reduces average impact force for the same momentum change.",
            "Derive and apply conservation of total linear momentum p_initial = p_final to isolated two-body systems.",
        ],
        "misconceptions": [
            "Momentum is a vector, so opposite directions must carry opposite signs before adding.",
            "Internal forces during a collision cancel in pairs and cannot change the total momentum of an isolated system.",
            "Impulse equals the CHANGE in momentum (p_final − p_initial), not the momentum itself.",
        ],
        "sections": [
            {
                "type": "definition",
                "term": "Linear Momentum",
                "definition": (
                    "The linear momentum p of a body is the product of its mass m and velocity v. It is a vector quantity "
                    "pointing in the same direction as velocity, with SI unit kg·m/s."
                ),
            },
            {
                "type": "equation",
                "label": "Linear Momentum",
                "notation": "p = m × v",
                "spoken": "p equals m times v. Linear momentum equals mass multiplied by velocity.",
                "braille_maths": "p = m*v (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "p", "spoken": "p", "meaning": "linear momentum", "unit": "kg·m/s"},
                    {"symbol": "m", "spoken": "m", "meaning": "mass", "unit": "kilogram (kg)"},
                    {"symbol": "v", "spoken": "v", "meaning": "velocity", "unit": "metre per second (m/s)"},
                ],
                "conditions": "Valid for non-relativistic speeds (v much smaller than the speed of light).",
                "explanation": "A small mass at high speed can have the same momentum magnitude as a heavy mass at low speed.",
            },
            {
                "type": "definition",
                "term": "Impulse and Impulse-Momentum Theorem",
                "definition": (
                    "Impulse J is the product of average net force F_avg and the short time interval Δt for which it acts. "
                    "It equals the total change in linear momentum Δp of the body."
                ),
            },
            {
                "type": "equation",
                "label": "Impulse-Momentum Theorem",
                "notation": "J = F_avg × Δt = p_final − p_initial",
                "spoken": "J equals F average times delta t, which equals p final minus p initial.",
                "braille_maths": "J = F_avg * Delta t = p_f - p_i (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "J", "spoken": "J", "meaning": "impulse imparted", "unit": "newton-second (N·s) or kg·m/s"},
                    {"symbol": "F_avg", "spoken": "F average", "meaning": "average net force during contact", "unit": "newton (N)"},
                    {"symbol": "Δt", "spoken": "delta t", "meaning": "duration of force application", "unit": "second (s)"},
                    {"symbol": "p_final − p_initial", "spoken": "p final minus p initial", "meaning": "change in linear momentum", "unit": "kg·m/s"},
                ],
                "conditions": "Direction of impulse matches the direction of Δp.",
                "explanation": "For a fixed momentum change Δp, doubling the stopping time Δt halves the average force F_avg. That is why cricketers pull their hands back while catching a ball.",
            },
            {
                "type": "text",
                "heading": "Derivation: Conservation of Linear Momentum",
                "paragraphs": [
                    "Consider two isolated bodies A and B interacting during a time interval Δt with zero net external force. "
                    "By Newton's Third Law, the internal forces satisfy F_AB = −F_BA.",
                    "Applying the impulse-momentum theorem to each body gives: Δp_A = F_BA × Δt and Δp_B = F_AB × Δt. "
                    "Adding the two equations gives Δp_A + Δp_B = (F_BA + F_AB) × Δt = 0.",
                    "Therefore, p_A,initial + p_B,initial = p_A,final + p_B,final. Total linear momentum of an isolated system stays constant.",
                ],
            },
            {
                "type": "worked_example",
                "title": "Recoil speed of a rifle",
                "problem": "A 0.02 kg bullet is fired horizontally at 200 m/s from a 4 kg rifle initially at rest. Find the recoil velocity of the rifle.",
                "steps": [
                    "Initial total momentum of the rifle-bullet system is 0 kg·m/s (both at rest).",
                    "Choose the bullet's direction as positive: v_bullet = +200 m/s.",
                    "By conservation of linear momentum: 0 = m_bullet × v_bullet + m_rifle × v_rifle.",
                    "Substitute values: 0 = (0.02 × 200) + (4 × v_rifle) = 4 + 4 × v_rifle.",
                    "Solve for v_rifle: v_rifle = −4 / 4 = −1.0 m/s.",
                ],
                "answer": "v_rifle = −1.0 m/s (recoil speed is 1.0 m/s opposite to the bullet's motion).",
            },
            {
                "type": "key_points",
                "items": [
                    "1 N·s is dimensionally identical to 1 kg·m/s.",
                    "Always include signs for opposite velocities when computing Δp or total momentum.",
                    "Internal forces can change individual momenta but never the total momentum of an isolated system.",
                ],
            },
            {
                "type": "note",
                "kind": "syllabus",
                "body": "Draft lesson pending independent Physics teacher review. Spoken/Braille equation guidance and NCERT textbook citation must be verified before publication.",
            },
        ],
    },
    {
        "slug": "equilibrium-friction-and-inclined-plane",
        "order": 3,
        "title": "Equilibrium of forces, friction, and inclined planes",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": (
            "Concurrent force equilibrium (ΣF = 0), static, limiting, kinetic, and rolling friction, "
            "inclined-plane component resolution with accessible FBD data, and dynamics of circular motion on level and banked roads."
        ),
        "learning_objectives": [
            "State the condition for equilibrium of concurrent forces (ΣF_x = 0, ΣF_y = 0).",
            "Distinguish static friction (self-adjusting up to μ_s N), kinetic friction (μ_k N), and rolling friction.",
            "Resolve weight mg into mg sin θ (parallel to slope) and mg cos θ (perpendicular to slope) with an explicit gravity value g.",
            "Calculate maximum safe speed on a level curved road and optimum speed on a banked road.",
            "Disclose the simplified μ_s = μ_k = μ assumption used in the interactive inclined-plane preview.",
        ],
        "misconceptions": [
            "Normal reaction on an incline is mg cos θ, NOT mg.",
            "Static friction is not always equal to μ_s N; it adjusts to oppose the applied tendency up to the limiting value μ_s N.",
            "On a banked road, the optimum speed v₀ = √(r g tan θ) does NOT depend on the mass of the vehicle.",
        ],
        "assumptions": [
            "Interactive FBD preview uses a simplified single-coefficient model (μ_s = μ_k = μ), NOT universal for real surfaces.",
            "Rigid block with no rotation or air resistance.",
            "Always state the chosen value of g explicitly (standard g = 9.8 m/s² or exam approximation g = 10 m/s²).",
        ],
        "sections": [
            {
                "type": "definition",
                "term": "Equilibrium of Concurrent Forces",
                "definition": (
                    "Forces acting at a single point are in equilibrium when their vector sum is zero: ΣF = 0. "
                    "In two perpendicular axes this means ΣF_x = 0 and ΣF_y = 0, so acceleration is zero."
                ),
            },
            {
                "type": "text",
                "heading": "Static, kinetic, and rolling friction",
                "paragraphs": [
                    "Static friction (f_s) acts when two surfaces are in contact without slipping. It is self-adjusting: "
                    "it matches the applied tendency to slip up to a maximum (limiting) value f_s,max = μ_s × N.",
                    "Once sliding begins, kinetic friction (f_k = μ_k × N) opposes relative motion. For most solid surface pairs, "
                    "μ_k is slightly smaller than μ_s.",
                    "Rolling friction acts when a wheel or ball rolls without slipping over a surface. Because contact deformation "
                    "is far smaller than sliding interlocking, rolling friction is much smaller than both static and kinetic sliding friction. "
                    "Ball bearings and tyres rely on this principle.",
                ],
            },
            {
                "type": "table",
                "caption": "Accessible FBD breakdown: 10 kg block on a 30° frictionless incline (g = 10 m/s²)",
                "spoken_summary": "Weight of 100 N resolves into 50 N down the slope and 86.6 N into the slope; normal reaction balances the perpendicular component.",
                "columns": ["Force", "Magnitude (N)", "Direction", "Parallel ∥ (N)", "Perpendicular ⊥ (N)"],
                "rows": [
                    ["Weight (mg)", "100", "Vertically downward", "+50", "−86.603"],
                    ["Normal reaction (N)", "86.603", "Outward perpendicular to incline", "0", "+86.603"],
                    ["Net force (no friction)", "50", "Down the incline", "+50", "0"],
                ],
            },
            {
                "type": "text",
                "heading": "Dynamics of circular motion: level and banked roads",
                "paragraphs": [
                    "To turn along a circular curve of radius r at speed v, a vehicle needs a centripetal force m v² / r directed "
                    "towards the centre of the circle.",
                    "On a level (flat) road, static friction between the tyres and road provides this centripetal force. "
                    "Since f_s ≤ μ_s N = μ_s m g, the maximum safe speed without skidding is v_max = √(μ_s r g).",
                    "On a banked road tilted inward at angle θ to the horizontal, the horizontal component of the normal reaction "
                    "N sin θ helps provide centripetal force even without friction. Vertical equilibrium gives N cos θ = m g, "
                    "and horizontal circular motion gives N sin θ = m v₀² / r. Dividing the two equations cancels m and N, "
                    "yielding tan θ = v₀² / (r g), so the optimum speed is v₀ = √(r g tan θ).",
                ],
            },
            {
                "type": "equation",
                "label": "Maximum Safe Speed on a Level Road",
                "notation": "v_max = √(μ_s × r × g)",
                "spoken": "v max equals square root of mu s times r times g.",
                "braille_maths": "v_max = sqrt(mu_s * r * g) (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "v_max", "spoken": "v max", "meaning": "maximum safe turning speed without skidding", "unit": "m/s"},
                    {"symbol": "μ_s", "spoken": "mu s", "meaning": "coefficient of static friction between tyres and road", "unit": "dimensionless"},
                    {"symbol": "r", "spoken": "r", "meaning": "radius of the circular turn", "unit": "metre (m)"},
                    {"symbol": "g", "spoken": "g", "meaning": "acceleration due to gravity (state 9.8 or 10 explicitly)", "unit": "m/s²"},
                ],
                "conditions": "Flat horizontal curve; vehicle modelled as a point mass without tipping.",
                "explanation": "If the vehicle exceeds v_max, required centripetal force exceeds limiting static friction and the vehicle skids outward.",
            },
            {
                "type": "equation",
                "label": "Optimum Speed on a Banked Road (No Friction)",
                "notation": "v₀ = √(r × g × tan θ)",
                "spoken": "v naught equals square root of r times g times tan theta.",
                "braille_maths": "v_0 = sqrt(r * g * tan(theta)) (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "v₀", "spoken": "v naught", "meaning": "optimum speed requiring zero lateral friction", "unit": "m/s"},
                    {"symbol": "r", "spoken": "r", "meaning": "radius of curvature", "unit": "metre (m)"},
                    {"symbol": "g", "spoken": "g", "meaning": "acceleration due to gravity", "unit": "m/s²"},
                    {"symbol": "θ", "spoken": "theta", "meaning": "banking angle above the horizontal", "unit": "degree or radian"},
                ],
                "conditions": "Zero lateral friction needed at this exact speed; with static friction μ_s, safe speeds lie within a range around v₀.",
                "explanation": "Mass m cancels out, so the optimum speed is identical for a light car and a heavy truck.",
            },
            {
                "type": "worked_example",
                "title": "Level road maximum turning speed",
                "problem": "Find the maximum safe speed on a flat circular curve of radius r = 45 m if μ_s = 0.5 (take g = 10 m/s²).",
                "steps": [
                    "Identify given quantities: r = 45 m, μ_s = 0.5, g = 10 m/s².",
                    "Apply v_max = √(μ_s × r × g).",
                    "Compute inside the square root: 0.5 × 45 × 10 = 225.",
                    "Take the square root: √225 = 15 m/s.",
                ],
                "answer": "v_max = 15 m/s.",
            },
            {
                "type": "note",
                "kind": "common_mistake",
                "body": "The interactive FBD preview uses a simplified single-coefficient model (μ_s = μ_k = μ). Real materials usually have μ_k < μ_s. Also always verify whether a problem specifies g = 9.8 m/s² or g = 10 m/s².",
            },
            {
                "type": "note",
                "kind": "syllabus",
                "body": "Draft lesson pending independent Physics teacher review. Spoken/Braille equation guidance and NCERT textbook citation must be verified before publication.",
            },
        ],
    },
    {
        "slug": "free-body-diagrams-and-atwood-machine",
        "order": 4,
        "title": "Free-body diagrams and connected bodies (Atwood machine)",
        "status": "draft",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
        "summary": (
            "Nonvisual step-by-step free-body diagram construction, complete Atwood machine derivation "
            "for acceleration a and tension T, explicit gravity consistency (g = 9.8 vs 10 m/s²), and ideal pulley assumptions."
        ),
        "learning_objectives": [
            "Construct a nonvisual structured force list containing name, magnitude (N), direction, and components for one isolated body.",
            "Write Newton's Second Law separately for each mass in an ideal Atwood machine.",
            "Derive and apply a = (m₁ − m₂)g / (m₁ + m₂) and T = 2 m₁ m₂ g / (m₁ + m₂).",
        ],
        "misconceptions": [
            "String tension equals m₁g only when acceleration is zero. When m₁ accelerates downward and m₂ accelerates upward, m₂g < T < m₁g.",
            "Only forces acting ON the isolated body belong in its free-body diagram — never forces exerted BY that body on other objects.",
        ],
        "assumptions": [
            "Massless, inextensible string and ideal massless, frictionless pulley (so tension T is uniform throughout the string and both masses share the same magnitude of acceleration a).",
            "No air resistance.",
            "Always specify the chosen gravity value g explicitly (9.8 m/s² standard vs 10 m/s² exam approximation).",
        ],
        "sections": [
            {
                "type": "text",
                "heading": "Building a free-body diagram without sight",
                "paragraphs": [
                    "A free-body diagram (FBD) does not require a picture. For blind learners, the clearest and most rigorous FBD "
                    "is a structured force table for ONE isolated body at a time.",
                    "Step 1: Choose the body to isolate. Step 2: List every external field force (weight mg) and contact force "
                    "(normal reaction, tension, friction, applied push/pull) acting ON that body. Step 3: Choose perpendicular "
                    "coordinate axes and state each force's magnitude, direction, and axis components. Step 4: Write ΣF = m a along each axis.",
                ],
            },
            {
                "type": "text",
                "heading": "Derivation: Ideal Atwood machine",
                "paragraphs": [
                    "Suppose two masses m₁ and m₂ (with m₁ > m₂) hang vertically from the ends of a massless, inextensible string "
                    "passing over a massless, frictionless pulley. Because the string is inextensible, m₁ accelerates downward at "
                    "magnitude a while m₂ accelerates upward at the same magnitude a. Because the pulley and string are massless and "
                    "frictionless, tension T is identical on both sides.",
                    "For m₁ (taking downward as positive): m₁ g − T = m₁ a  ... (Equation 1).",
                    "For m₂ (taking upward as positive): T − m₂ g = m₂ a  ... (Equation 2).",
                    "Add Equation 1 and Equation 2 so T cancels: (m₁ − m₂) g = (m₁ + m₂) a. Therefore a = (m₁ − m₂) g / (m₁ + m₂).",
                    "Substitute a back into Equation 2: T = m₂ (g + a) = m₂ g × [1 + (m₁ − m₂)/(m₁ + m₂)] = 2 m₁ m₂ g / (m₁ + m₂).",
                ],
            },
            {
                "type": "equation",
                "label": "Atwood Machine Acceleration",
                "notation": "a = (m₁ − m₂) × g / (m₁ + m₂)",
                "spoken": "a equals m 1 minus m 2, times g, divided by m 1 plus m 2.",
                "braille_maths": "a = ((m_1 - m_2)*g)/(m_1 + m_2) (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "a", "spoken": "a", "meaning": "common magnitude of acceleration", "unit": "m/s²"},
                    {"symbol": "m₁, m₂", "spoken": "m 1 and m 2", "meaning": "hanging masses (m₁ > m₂ moves downward)", "unit": "kilogram (kg)"},
                    {"symbol": "g", "spoken": "g", "meaning": "acceleration due to gravity (explicitly state 9.8 or 10)", "unit": "m/s²"},
                ],
                "conditions": "Massless, inextensible string; massless, frictionless pulley; no air resistance.",
                "explanation": "If m₁ = m₂, acceleration is zero and T = m₁ g. If m₂ approaches zero, a approaches g (free fall).",
            },
            {
                "type": "equation",
                "label": "Atwood Machine String Tension",
                "notation": "T = 2 × m₁ × m₂ × g / (m₁ + m₂)",
                "spoken": "T equals 2 times m 1 times m 2 times g, divided by m 1 plus m 2.",
                "braille_maths": "T = (2*m_1*m_2*g)/(m_1 + m_2) (draft linear ASCII/Nemeth guidance; verify via lou_translate)",
                "variables": [
                    {"symbol": "T", "spoken": "T", "meaning": "uniform tension in the ideal string", "unit": "newton (N)"},
                    {"symbol": "m₁, m₂", "spoken": "m 1 and m 2", "meaning": "hanging masses", "unit": "kilogram (kg)"},
                    {"symbol": "g", "spoken": "g", "meaning": "acceleration due to gravity", "unit": "m/s²"},
                ],
                "conditions": "Same ideal Atwood assumptions as acceleration equation.",
                "explanation": "Check limit: when m₁ > m₂, T always lies strictly between m₂ g and m₁ g.",
            },
            {
                "type": "table",
                "caption": "Accessible FBD: Atwood machine m₁ = 6 kg, m₂ = 4 kg (g = 10 m/s²)",
                "spoken_summary": "For m1 = 6 kg and m2 = 4 kg with g = 10 m/s², acceleration is 2 m/s² and tension is 48 N. Note that using g = 9.8 m/s² gives a = 1.96 m/s² and T = 47.04 N.",
                "columns": ["Isolated body", "Force", "Magnitude (N)", "Direction", "Net force along motion"],
                "rows": [
                    ["m₁ (6 kg)", "Weight (m₁g)", "60", "Downward", "60 − 48 = 12 N downward"],
                    ["m₁ (6 kg)", "Tension (T)", "48", "Upward", "a = 12 / 6 = 2 m/s² downward"],
                    ["m₂ (4 kg)", "Weight (m₂g)", "40", "Downward", "48 − 40 = 8 N upward"],
                    ["m₂ (4 kg)", "Tension (T)", "48", "Upward", "a = 8 / 4 = 2 m/s² upward"],
                ],
            },
            {
                "type": "worked_example",
                "title": "Atwood machine using g = 10 m/s² (matches FBD preview selector)",
                "problem": "In an ideal Atwood machine, m₁ = 6 kg and m₂ = 4 kg. Taking g = 10 m/s², find the acceleration and tension.",
                "steps": [
                    "Calculate acceleration: a = (m₁ − m₂)g / (m₁ + m₂) = (6 − 4) × 10 / (6 + 4) = 20 / 10 = 2 m/s².",
                    "Calculate tension: T = 2 m₁ m₂ g / (m₁ + m₂) = 2 × 6 × 4 × 10 / 10 = 48 N.",
                    "Cross-check on m₁: m₁g − T = 60 − 48 = 12 N = 6 kg × 2 m/s².",
                    "Cross-check on m₂: T − m₂g = 48 − 40 = 8 N = 4 kg × 2 m/s².",
                ],
                "answer": "a = 2 m/s² (m₁ downward, m₂ upward) and T = 48 N.",
            },
            {
                "type": "note",
                "kind": "tip",
                "body": "In the Free-Body Diagram Explorer, use the Gravity g selector to switch explicitly between 9.8 m/s² (standard) and 10 m/s² (exam approximation) so calculated values match the problem statement.",
            },
            {
                "type": "note",
                "kind": "syllabus",
                "body": "Draft lesson pending independent Physics teacher review. Spoken/Braille equation guidance and NCERT textbook citation must be verified before publication.",
            },
        ],
    },
]

DRAFT_PRACTICE_QUESTIONS: list[dict] = [
    {
        "topic_slug": "newtons-three-laws-and-inertia",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A net force of 20 N acts on a 4 kg block along a smooth horizontal surface. What is the acceleration of the block in m/s²?",
        "expected_numeric": 5.0,
        "unit": "m/s²",
        "explanation": "By Newton's Second Law, a = F_net / m = 20 / 4 = 5 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 2 kg object moves at 6 m/s. What is the magnitude of its linear momentum in kg·m/s?",
        "expected_numeric": 12.0,
        "unit": "kg·m/s",
        "explanation": "Linear momentum p = m × v = 2 × 6 = 12 kg·m/s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A constant force of 15 N acts on a body for 0.4 s. Calculate the magnitude of impulse imparted in N·s.",
        "expected_numeric": 6.0,
        "unit": "N·s",
        "explanation": "Impulse J = F × Δt = 15 × 0.4 = 6.0 N·s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 0.02 kg bullet is fired horizontally at 200 m/s from a 4 kg rifle initially at rest. What is the magnitude of the rifle's recoil speed in m/s?",
        "expected_numeric": 1.0,
        "unit": "m/s",
        "explanation": "By conservation of linear momentum, 0 = 0.02 × 200 + 4 × v_rifle, giving v_rifle = −1.0 m/s (magnitude 1.0 m/s).",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "equilibrium-friction-and-inclined-plane",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 10 kg block is placed on a smooth (frictionless) 30° incline (take g = 10 m/s²). What is the magnitude of the down-slope component of its weight (mg sin θ) in N?",
        "expected_numeric": 50.0,
        "unit": "N",
        "explanation": "mg sin 30° = 10 × 10 × 0.5 = 50 N down the incline (no friction acts to hold the block at rest).",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "In an ideal Atwood machine with m1 = 6 kg and m2 = 4 kg (take g = 10 m/s²), calculate the magnitude of acceleration in m/s².",
        "expected_numeric": 2.0,
        "unit": "m/s²",
        "explanation": "a = (m1 - m2)g / (m1 + m2) = (6 - 4) × 10 / (6 + 4) = 20 / 10 = 2 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "status": "draft",
        "qtype": "numeric",
        "prompt": "In an ideal Atwood machine with m1 = 6 kg and m2 = 4 kg (take g = 10 m/s²), calculate the tension in the massless, inextensible string in N.",
        "expected_numeric": 48.0,
        "unit": "N",
        "explanation": "T = 2 m1 m2 g / (m1 + m2) = 2 × 6 × 4 × 10 / 10 = 48 N.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
]

# Balanced draft assessment questions (3 per topic: conceptual MCQ, numerical, application).
# Every item remains strictly DRAFT with difficulty=None until classified by an independent Physics teacher.
DRAFT_ASSESSMENT_QUESTIONS: list[dict] = [
    # Topic 21 — Newton's three laws and inertia
    {
        "topic_slug": "newtons-three-laws-and-inertia",
        "order": 1,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "According to Newton's third law, why do an action force and its reaction force NOT cancel each other out?",
        "options": [
            {"id": "a", "text": "They have unequal magnitudes."},
            {"id": "b", "text": "They act on two different bodies."},
            {"id": "c", "text": "They act at different times."},
            {"id": "d", "text": "They point in the same direction."},
        ],
        "correct_option": "b",
        "explanation": "Action and reaction forces are equal and opposite and act simultaneously, but they act on TWO different bodies, so they cannot cancel on a single free-body diagram.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "newtons-three-laws-and-inertia",
        "order": 2,
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A net external force of 30 N acts on a 6 kg box along a smooth horizontal floor. Calculate the magnitude of its acceleration in m/s².",
        "expected_numeric": 5.0,
        "tolerance": 0.01,
        "unit": "m/s²",
        "explanation": "Using F_net = m × a, a = 30 / 6 = 5.0 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "newtons-three-laws-and-inertia",
        "order": 3,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "A standing passenger lurches forward when a moving bus brakes suddenly. Which concept explains this?",
        "options": [
            {"id": "a", "text": "Inertia of motion"},
            {"id": "b", "text": "Action-reaction cancellation"},
            {"id": "c", "text": "Rolling friction"},
            {"id": "d", "text": "Centripetal acceleration"},
        ],
        "correct_option": "a",
        "explanation": "The passenger's upper body tends to keep moving forward at the bus's previous velocity due to inertia of motion while the feet slow down with the floor.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    # Topic 22 — Momentum, impulse, and conservation
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "order": 1,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "Which physical quantity is always conserved in an isolated two-body collision with zero net external force?",
        "options": [
            {"id": "a", "text": "Individual velocity of each body"},
            {"id": "b", "text": "Total linear momentum of the system"},
            {"id": "c", "text": "Average force during the collision"},
            {"id": "d", "text": "Impulse on a single body"},
        ],
        "correct_option": "b",
        "explanation": "Internal forces cancel in equal and opposite pairs (Newton's third law), so total linear momentum of an isolated system remains constant.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "order": 2,
        "status": "draft",
        "qtype": "numeric",
        "prompt": "A 0.5 kg ball moving at +10 m/s rebounds straight back at −6 m/s after hitting a wall. Calculate the magnitude of the impulse imparted by the wall in N·s.",
        "expected_numeric": 8.0,
        "tolerance": 0.01,
        "unit": "N·s",
        "explanation": "Δp = m(v_final − v_initial) = 0.5 × (−6 − 10) = −8.0 kg·m/s. The magnitude of impulse is 8.0 N·s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "momentum-impulse-and-conservation",
        "order": 3,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "Why does a cricket fielder lower their hands while catching a fast-moving ball?",
        "options": [
            {"id": "a", "text": "To decrease the mass of the ball"},
            {"id": "b", "text": "To increase the change in momentum"},
            {"id": "c", "text": "To increase the stopping time and reduce average impact force"},
            {"id": "d", "text": "To eliminate gravity acting on the ball"},
        ],
        "correct_option": "c",
        "explanation": "For a fixed momentum change Δp, increasing Δt lowers F_avg = Δp / Δt, reducing the sting and chance of injury.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    # Topic 23 — Equilibrium, friction, inclined plane & circular motion
    {
        "topic_slug": "equilibrium-friction-and-inclined-plane",
        "order": 1,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "For the same pair of solid surfaces under the same normal load, which type of friction is smallest?",
        "options": [
            {"id": "a", "text": "Limiting static friction"},
            {"id": "b", "text": "Kinetic sliding friction"},
            {"id": "c", "text": "Rolling friction"},
            {"id": "d", "text": "All three are always equal"},
        ],
        "correct_option": "c",
        "explanation": "Rolling without slipping involves minimal surface deformation compared with sliding, so rolling friction is much smaller than sliding friction.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "equilibrium-friction-and-inclined-plane",
        "order": 2,
        "status": "draft",
        "qtype": "numeric",
        "prompt": "Calculate the maximum safe speed (in m/s) for a car taking a flat level circular turn of radius 45 m when μ_s = 0.5 (take g = 10 m/s²).",
        "expected_numeric": 15.0,
        "tolerance": 0.05,
        "unit": "m/s",
        "explanation": "v_max = √(μ_s × r × g) = √(0.5 × 45 × 10) = √225 = 15.0 m/s.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "equilibrium-friction-and-inclined-plane",
        "order": 3,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "On a frictionless banked road of radius r and banking angle θ, the optimum speed v₀ = √(r g tan θ) depends on which factors?",
        "options": [
            {"id": "a", "text": "Vehicle mass and radius only"},
            {"id": "b", "text": "Radius r, gravity g, and banking angle θ (independent of mass)"},
            {"id": "c", "text": "Vehicle mass and banking angle only"},
            {"id": "d", "text": "Only the coefficient of rolling friction"},
        ],
        "correct_option": "b",
        "explanation": "Vehicle mass cancels when dividing N sin θ = m v₀² / r by N cos θ = m g, leaving v₀ = √(r g tan θ).",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    # Topic 24 — FBDs and Atwood machine
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "order": 1,
        "status": "draft",
        "qtype": "mcq",
        "prompt": "In an ideal accelerating Atwood machine with m₁ > m₂, how does the string tension T compare to the weights m₁ g and m₂ g?",
        "options": [
            {"id": "a", "text": "T = m₁ g"},
            {"id": "b", "text": "T = m₂ g"},
            {"id": "c", "text": "m₂ g < T < m₁ g"},
            {"id": "d", "text": "T = (m₁ + m₂) g"},
        ],
        "correct_option": "c",
        "explanation": "Because m₁ accelerates downward (m₁ g − T > 0) and m₂ accelerates upward (T − m₂ g > 0), tension strictly satisfies m₂ g < T < m₁ g.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "order": 2,
        "status": "draft",
        "qtype": "numeric",
        "prompt": "In an ideal Atwood machine with m₁ = 5 kg and m₂ = 3 kg (take g = 10 m/s²), calculate the magnitude of acceleration in m/s².",
        "expected_numeric": 2.5,
        "tolerance": 0.01,
        "unit": "m/s²",
        "explanation": "a = (m₁ − m₂)g / (m₁ + m₂) = (5 − 3) × 10 / (5 + 3) = 20 / 8 = 2.5 m/s².",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
    {
        "topic_slug": "free-body-diagrams-and-atwood-machine",
        "order": 3,
        "status": "draft",
        "qtype": "numeric",
        "prompt": "In an ideal Atwood machine with m₁ = 5 kg and m₂ = 3 kg (take g = 10 m/s²), calculate the uniform string tension T in N.",
        "expected_numeric": 37.5,
        "tolerance": 0.01,
        "unit": "N",
        "explanation": "T = 2 m₁ m₂ g / (m₁ + m₂) = 2 × 5 × 3 × 10 / (5 + 3) = 300 / 8 = 37.5 N.",
        "sources": [LAWS_OF_MOTION_PROVENANCE],
    },
]
