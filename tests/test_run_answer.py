"""Tests for python/run_answer.py. Run with: python3 -m unittest discover tests"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RUNNER = Path(__file__).parent.parent / "python" / "run_answer.py"


def run(answer, checks=None):
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / "answer.py"]
        paths[0].write_text(answer)
        if checks is not None:
            paths.append(Path(folder) / "checks.py")
            paths[1].write_text(checks)
        command = [sys.executable, str(RUNNER), *map(str, paths)]
        done = subprocess.run(command, capture_output=True, text=True, timeout=20)
    return done.returncode, done.stdout


class RunAnswer(unittest.TestCase):
    def test_right_answer(self):
        code, out = run("def double(x):\n    return 2 * x\n", "assert double(2) == 4")
        self.assertEqual(code, 0)
        self.assertIn("1 of 1 checks passed", out)

    def test_wrong_answer_shows_what_came_back(self):
        code, out = run("def double(x):\n    return x\n", "assert double(2) == 4")
        self.assertEqual(code, 1)
        self.assertIn("got: 2", out)

    def test_float_check_shows_both_values(self):
        _, out = run("def half(x):\n    return 0.0\n", "assert abs(half(3) - 1.5) < 1e-6")
        self.assertIn("got: 0.0, expected: 1.5", out)

    def test_syntax_error_points_at_the_line(self):
        code, out = run("x = 1\ndef f(x)\n    return x\n")
        self.assertEqual(code, 1)
        self.assertIn("line 2", out)
        self.assertIn("SyntaxError", out)

    def test_error_hides_the_runner(self):
        _, out = run("def f():\n    return 1 / 0\n", "assert f() == 1")
        self.assertIn("ZeroDivisionError", out)
        self.assertNotIn("run_answer.py", out)

    def test_missing_package(self):
        _, out = run("import no_such_package\n")
        self.assertIn("'no_such_package' is not installed", out)


if __name__ == "__main__":
    unittest.main()
