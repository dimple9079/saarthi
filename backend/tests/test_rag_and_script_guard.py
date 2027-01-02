"""Regression tests for BM25 STEM synonym retrieval and Hindi script_mismatch tuning."""
from __future__ import annotations

import unittest

from app.ai.retrieval import Passage, retrieve, tokenize
from app.ai.teacher import script_mismatch


class RagSynonymAndScriptGuardTests(unittest.TestCase):
    def test_bio2_mutualism_retrieves_approved_species_interaction_passage(self):
        p_org = Passage(
            topic_id=10,
            topic_title="Species interactions and age structure",
            chapter_title="Organisms and Populations",
            subject="Biology",
            section="Overview",
            text="Species interactions in a population include competition, predation, parasitism, commensalism, and symbiosis where both species benefit (+ / +).",
        )
        p_org.tokens = tokenize(f"{p_org.topic_title} {p_org.section} {p_org.text}")
        p_phy = Passage(
            topic_id=1,
            topic_title="Motion graphs",
            chapter_title="Motion in a Straight Line",
            subject="Physics",
            section="Overview",
            text="Slope of velocity time graph equals acceleration.",
        )
        p_phy.tokens = tokenize(f"{p_phy.topic_title} {p_phy.section} {p_phy.text}")
        p_chem = Passage(
            topic_id=2,
            topic_title="Rate laws and graphs",
            chapter_title="Chemical Kinetics",
            subject="Chemistry",
            section="Overview",
            text="First order reaction graph of ln concentration versus time is a straight line.",
        )
        p_chem.tokens = tokenize(f"{p_chem.topic_title} {p_chem.section} {p_chem.text}")

        res = retrieve([p_org, p_phy, p_chem], "What does mutualism mean in ecology?")
        self.assertTrue(res.relevant)
        self.assertEqual(res.passages[0].topic_id, 10)

        oos = retrieve([p_org, p_phy, p_chem], "Who won the cricket world cup in 2011?")
        self.assertFalse(oos.relevant)

    def test_hindi_script_mismatch_allows_paren_english_and_si_units(self):
        valid_hi = (
            "वेग (velocity) एक सदिश राशि (vector quantity) है। "
            "त्वरण (acceleration) की इकाई m/s और kg है, और बल (force) N में मापा जाता है।"
        )
        self.assertFalse(script_mismatch(valid_hi, "hi"))

        english_only = "Velocity is a vector quantity measured in metres per second."
        self.assertTrue(script_mismatch(english_only, "hi"))

        too_short_dev = "वेग (velocity) is speed per direction in m/s."
        self.assertTrue(script_mismatch(too_short_dev, "hi"))


if __name__ == "__main__":
    unittest.main()
