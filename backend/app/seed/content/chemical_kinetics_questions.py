"""Practice and assessment for Chemical Kinetics; numeric answers checked from stated equations."""
from app.seed.questions import mcq, num

QUESTIONS = {
 "rate-laws-and-graphs": {
  "practice": [
   mcq("zero-order-rate", "For a zero-order reaction, the rate is:", ["k[A]", "k[A] squared", "k", "k divided by [A]"], 2, "For a zero-order reaction, rate equals k and is independent of reactant concentration."),
   num("zero-order-k", "A zero-order concentration falls from 0.80 to 0.60 mol per litre in 10 seconds. Find k in mol per litre per second.", 0.02, "mol L⁻¹ s⁻¹", "For zero order, [A] equals [A] zero minus kt. k equals (0.80 minus 0.60) divided by 10, which is 0.02.", tolerance=0.0001),
   mcq("first-order-plot", "Which plot is a straight line for a first-order reaction?", ["[A] against time", "ln[A] against time", "1/[A] against time", "Rate against time"], 1, "The first-order integrated equation is ln[A] equals ln[A] zero minus kt, a straight line with slope minus k.")
  ],
  "assessment": [
   num("first-order-half-life", "A first-order reaction has k = 0.0693 per minute. Find its half-life in minutes.", 10, "min", "t half equals 0.693 divided by k. 0.693 divided by 0.0693 equals 10 minutes.", tolerance=0.01),
   mcq("order-experiment", "How is the order of a reaction determined?", ["Only from balanced equation coefficients", "Experimentally from the rate law", "From the colour of reactants", "From the reaction vessel volume"], 1, "Reaction order is obtained experimentally from the rate law; it need not equal stoichiometric coefficients."),
   num("first-order-k-from-slope", "A plot of ln[A] against time has slope minus 0.04 per second. What is k in per second?", 0.04, "s⁻¹", "For a first-order plot the slope is minus k, so k is the positive magnitude 0.04 per second.", tolerance=0),
   num("zero-order-half-life", "A zero-order reaction has initial concentration 0.60 mol per litre and k = 0.03 mol per litre per minute. Find its half-life in minutes.", 10, "min", "For zero order, t half equals [A] zero divided by 2k: 0.60 divided by 0.06 equals 10 minutes.", tolerance=0.01),
   mcq("zero-order-graph-slope", "On a plot of concentration [A] against time for a zero-order reaction, the slope is:", ["k", "minus k", "minus 1/k", "zero"], 1, "The integrated zero-order equation [A] equals [A] zero minus kt has slope minus k.")
  ]
 },
 "arrhenius-and-activation-energy": {
  "practice": [
   mcq("arrhenius-slope", "For a plot of ln k against 1/T, the slope is:", ["Ea divided by R", "minus Ea divided by R", "minus R divided by Ea", "ln A"], 1, "The logarithmic Arrhenius equation is ln k equals ln A minus Ea over RT, so the slope against 1/T is minus Ea over R."),
   mcq("temperature-rate", "For most reactions, increasing temperature increases the rate constant because:", ["Activation energy becomes zero", "A larger fraction of molecules can cross the energy barrier", "The reactants become heavier", "The rate law changes order automatically"], 1, "At higher temperature, a larger fraction of molecules has energy at least equal to the activation energy."),
   num("activation-energy-from-slope", "An Arrhenius plot has slope minus 6000 kelvin. Using R = 8.314 joule per mole per kelvin, estimate Ea in kilojoules per mole.", 49.884, "kJ mol⁻¹", "The slope is minus Ea over R. Ea equals 6000 times 8.314 joule per mole, or 49.884 kilojoules per mole.", tolerance=0.02)
  ],
  "assessment": [
   mcq("arrhenius-units", "What temperature scale must be used in the Arrhenius equation?", ["Celsius", "Fahrenheit", "Kelvin", "Any scale"], 2, "The Arrhenius equation uses absolute temperature in kelvin."),
   num("ln-ratio-arrhenius", "Ea is 50.0 kJ per mole. Estimate ln(k2/k1) from 300 K to 310 K using R = 8.314 J mol⁻¹ K⁻¹. Round to 2 decimal places.", 0.65, "", "Use Ea/R times (1/T1 minus 1/T2). This gives approximately 0.647, which rounds to 0.65.", tolerance=0.02),
   mcq("catalyst-effect", "A catalyst increases reaction rate mainly by:", ["Increasing the enthalpy change", "Lowering activation energy through an alternative pathway", "Increasing equilibrium constant", "Increasing reactant concentration"], 1, "A catalyst provides an alternative pathway with lower activation energy; it does not change the equilibrium constant."),
   mcq("arrhenius-intercept", "For a plot of ln k against 1/T, the vertical intercept is:", ["Ea", "R", "ln A", "minus k"], 2, "The equation ln k equals ln A minus Ea over R times 1/T has intercept ln A."),
   num("activation-from-slope-2", "An Arrhenius plot slope is minus 4000 kelvin. Using R = 8.314, estimate activation energy in kilojoules per mole.", 33.256, "kJ mol⁻¹", "Ea equals the magnitude of slope multiplied by R: 4000 times 8.314 joule per mole equals 33.256 kilojoules per mole.", tolerance=0.02)
  ]
 }
}
