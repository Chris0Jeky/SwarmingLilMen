"""The landing page's clock on a made-up screen: how often each drawing is drawn, and that its time stays right."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path


@unittest.skipUnless(shutil.which("node"), "needs node")
class ClockTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", "clock_check.mjs"], cwd=Path(__file__).parent, capture_output=True, text=True, timeout=60)
        if run.returncode:
            raise AssertionError(run.stderr)
        cls.seen = json.loads(run.stdout)

    def test_every_drawing_moves_at_its_own_pace_on_any_screen(self):
        for hz in ("60", "75", "90", "120", "144"):
            with self.subTest(hz=hz):
                got = self.seen[hz]
                self.assertTrue(50 <= got["fast"] <= 62, got)
                self.assertTrue(12 <= got["slow"] <= 16, got)
                self.assertEqual(got["near"], 0, "a drawing that is only near the screen rests")
                self.assertAlmostEqual(got["fastTime"], 1, delta=.05)
                self.assertAlmostEqual(got["slowTime"], 1, delta=.05)

    def test_a_phone_that_saves_power_keeps_every_picture(self):
        self.assertGreaterEqual(self.seen["saving"]["fast"], 28)

    def test_drawings_that_take_turns_all_get_one(self):
        for name, count in self.seen["heavy"].items():
            self.assertGreater(count, 8, name)
        # Both at once take 66 ms, so fifteen pictures a second; one at a time takes 36.
        self.assertGreater(self.seen["heavyFrames"], 24)

    def test_with_motion_off_a_drawing_is_drawn_when_it_arrives_and_then_rests(self):
        self.assertTrue(self.seen["still"]["near"])
        self.assertEqual(self.seen["off"]["fast"], 0)


if __name__ == "__main__":
    unittest.main()
