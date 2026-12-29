"""Practice and assessment for Organisms and Populations; original questions from lesson content."""
from app.seed.questions import mcq, num

QUESTIONS = {
 "population-growth-and-attributes": {
  "practice": [
   mcq("population-natality", "Natality refers to:", ["Deaths in a population", "Births in a population", "Movement out of a population", "Movement into a population"], 1, "Natality is the birth rate, adding new individuals through reproduction."),
   num("population-balance", "A population starts with 500 individuals, has 80 births, 30 deaths, 20 immigrants and 10 emigrants. What is the final population?", 560, "individuals", "500 plus 80 minus 30 plus 20 minus 10 equals 560.", tolerance=0),
   mcq("logistic-shape", "What is the characteristic shape of a logistic population growth curve?", ["J-shaped", "S-shaped", "A straight horizontal line from the start", "An inverted U"], 1, "Logistic growth is S-shaped because growth slows as population size approaches carrying capacity.")
  ],
  "assessment": [
   mcq("carrying-capacity", "In logistic growth, K represents:", ["Birth rate", "Carrying capacity", "Death rate", "Initial population"], 1, "K is the carrying capacity, the population size the environment can sustain under the stated conditions."),
   mcq("exponential-assumption", "Exponential population growth is most likely under which idealised condition?", ["Resources are unlimited", "Resources are severely limited", "Population is at carrying capacity", "All births stop"], 0, "The exponential model assumes effectively unlimited resources and favourable conditions."),
   num("population-growth-net", "A population has 120 births and 45 deaths during one year, with no migration. What is the net increase?", 75, "individuals", "Net increase equals births minus deaths: 120 minus 45 equals 75.", tolerance=0),
   mcq("population-density", "Which is an appropriate measure of population density?", ["Number of individuals per square kilometre", "Number of species in a food web", "Average body temperature", "Length of one organism"], 0, "Population density measures individuals or biomass per unit area or volume."),
   mcq("logistic-at-k", "At carrying capacity K in the ideal logistic model, the net population growth rate is:", ["Maximum", "Zero", "Negative infinity", "Equal to K"], 1, "At N equals K, the factor K minus N is zero, so dN by dt equals zero.")
  ]
 },
 "species-interactions-and-age-structure": {
  "practice": [
   mcq("mutualism-sign", "What signs represent mutualism?", ["Plus / plus", "Minus / minus", "Plus / zero", "Plus / minus"], 0, "In mutualism both interacting species benefit, so the signs are plus and plus."),
   mcq("parasitism-sign-practice", "What signs represent parasitism?", ["Minus / minus", "Plus / zero", "Plus / minus", "Plus / plus"], 2, "The parasite benefits while the host is harmed, so the signs are plus and minus."),
   mcq("expanding-age-pyramid", "An expanding population generally has which age-structure pattern?", ["Narrow pre-reproductive base", "Broad pre-reproductive base", "No young individuals", "Only post-reproductive individuals"], 1, "A broad pre-reproductive base means a large proportion of young individuals and potential future growth.")
  ],
  "assessment": [
   mcq("competition-sign", "Competition between two species is represented by:", ["Plus / plus", "Minus / minus", "Plus / zero", "Minus / zero"], 1, "Both species are negatively affected when they compete for a limited resource."),
   mcq("predation-sign", "Predation is represented by:", ["Plus / plus", "Minus / minus", "Plus / minus", "Plus / zero"], 2, "The predator benefits and the prey is harmed, so the interaction is plus / minus."),
   mcq("stable-age-pyramid", "A stable age structure is most consistent with:", ["A roughly balanced proportion across age groups", "A very broad young base only", "No reproductive individuals", "Only post-reproductive individuals"], 0, "A stable population has a comparatively balanced age distribution across the three broad age groups."),
   mcq("parasitism-sign", "In parasitism, the interaction effect is:", ["Both benefit", "Parasite benefits, host is harmed", "Host benefits, parasite is harmed", "Neither is affected"], 1, "The parasite obtains resources while harming its host, so the effect is plus / minus."),
   mcq("declining-age-pyramid", "A population with a much narrower pre-reproductive group than reproductive group is commonly described as:", ["Expanding", "Stable", "Declining", "Exponential"], 2, "A narrow young-age base suggests fewer individuals entering reproductive ages and a possible future decline.")
  ]
}
}
