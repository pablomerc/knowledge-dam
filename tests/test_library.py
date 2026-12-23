"""Runs every exercise in library/: solutions must pass their checks, starting
code must not, and puzzle answers must be true.

Run with: python3 -m unittest discover tests
Exercises that need a package you do not have are skipped.
"""

import ast
import importlib.util
import os
import re
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).parent.parent
RUNNER = ROOT / "python" / "run_answer.py"
CODE_KINDS = {"function", "component", "build"}
KINDS = CODE_KINDS | {"puzzle", "concept"}
LEVELS = {"starting out", "comfortable", "advanced"}


def read_library():
    for path in sorted((ROOT / "library").glob("*.md")):
        for block in re.split(r"^## ", path.read_text(encoding="utf-8"), flags=re.M)[1:]:
            head, *rest = re.split(r"^### (\w+)$", block, flags=re.M)
            title, about, question = head.split("\n", 2)
            kind, level = about.split(", ")
            parts = dict(zip(rest[::2], (part.strip() for part in rest[1::2])))
            yield {"name": f"{path.stem}: {title}", "kind": kind, "level": level, "question": question.strip(), **parts}


def code(part):
    return re.sub(r"^```python\n|\n?```$", "", part) + "\n"


def missing(text):
    names = re.findall(r"^\s*(?:import|from) (numpy|torch|jax)\b", text, flags=re.M)
    return [name for name in names if importlib.util.find_spec(name) is None]


def run(answer, checks):
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / "answer.py", Path(folder) / "checks.py"]
        paths[0].write_text(answer, encoding="utf-8")
        paths[1].write_text(checks, encoding="utf-8")
        done = subprocess.run([sys.executable, str(RUNNER), *map(str, paths)], capture_output=True, text=True, timeout=120)
    return done.returncode, done.stdout + done.stderr


LIBRARY = list(read_library())


class Library(unittest.TestCase):
    def test_every_exercise_is_complete(self):
        names = [one["name"] for one in LIBRARY]
        self.assertEqual(len(names), len(set(names)))
        for one in LIBRARY:
            with self.subTest(one["name"]):
                self.assertIn(one["kind"], KINDS)
                self.assertIn(one["level"], LEVELS)
                self.assertTrue(one["question"] and one["Answer"])
                wanted = {"Starter", "Checks", "Solution"} if one["kind"] in CODE_KINDS else set()
                self.assertTrue(wanted <= one.keys())
                self.assertNotIn("$$", one["question"])

    def test_solutions_and_answers(self):
        jobs, skipped = [], 0
        for one in LIBRARY:
            if one["kind"] in CODE_KINDS:
                pair = (code(one["Solution"]), code(one["Checks"]))
            elif "Proof" in one:
                pair = (code(one["Proof"]), "")
            else:
                continue
            if missing(pair[0]):
                skipped += 1
            else:
                jobs.append((one, pair))
        with ThreadPoolExecutor(min(5, os.cpu_count() or 1)) as pool:
            results = list(pool.map(lambda job: run(*job[1]), jobs))
        for (one, _), (status, output) in zip(jobs, results):
            with self.subTest(one["name"]):
                self.assertEqual(status, 0, output)
        print(f"\nran {len(jobs)} solutions and answers, skipped {skipped} that need other packages")

    def test_starting_code_reads_well_and_is_not_the_answer(self):
        for one in LIBRARY:
            if one["kind"] not in CODE_KINDS:
                continue
            with self.subTest(one["name"]):
                # A comment is not a body, so "pass" makes the starting code valid.
                filled = re.sub(r"^(\s+)# your code here", r"\1pass", code(one["Starter"]), flags=re.M)
                ast.parse(filled)
                self.assertNotEqual(filled.strip(), code(one["Solution"]).strip())


if __name__ == "__main__":
    unittest.main()
