"""Runs a student's code, then the exercise's checks, and prints what happened.

Usage: python run_answer.py ANSWER.py [CHECKS.py]

Errors are shown the way Python shows them, with line numbers that match the
student's code and without this file's own lines. Needs only the standard
library, and works on Python 3.8 or later.
"""

import ast
import linecache
import sys
import traceback

ANSWER = "your code"
CHECKS = "checks"


def load(path, name):
    with open(path, encoding="utf-8") as file:
        source = file.read()
    # Lets a traceback show the line, although no file has this name.
    linecache.cache[name] = (len(source), None, source.splitlines(True), name)
    return source


def show_error(error):
    """Print the error with only the student's and the checks' lines."""
    sys.stdout.flush()
    if isinstance(error, SyntaxError) and error.filename in (ANSWER, CHECKS):
        lines = traceback.format_exception_only(type(error), error)
    else:
        frames = traceback.extract_tb(error.__traceback__)
        while frames and frames[0].filename == __file__:
            frames.pop(0)
        lines = ["Traceback (most recent call last):\n"] if frames else []
        lines += traceback.format_list(frames)
        lines += traceback.format_exception_only(type(error), error)
    print("".join(lines), end="")
    if isinstance(error, ModuleNotFoundError):
        print(f"\n'{error.name}' is not installed in this Python: {sys.executable}")


def evaluate(node, scope):
    return eval(compile(ast.Expression(node), CHECKS, "eval"), scope)


def difference(node):
    """The two sides of `abs(a - b)`, or None if the code is something else."""
    is_abs = isinstance(node, ast.Call) and getattr(node.func, "id", "") == "abs" and len(node.args) == 1
    if is_abs and isinstance(node.args[0], ast.BinOp) and isinstance(node.args[0].op, ast.Sub):
        return node.args[0].left, node.args[0].right
    return None


def run_check(node, source, scope):
    """Run one line of the checks. Returns True, False, or None if it was no check."""
    text = ast.get_source_segment(source, node) or "check"
    if not isinstance(node, ast.Assert):
        exec(compile(ast.Module([node], []), CHECKS, "exec"), scope)
        return None
    test = node.test
    if isinstance(test, ast.Compare) and len(test.ops) == 1:
        # Work out both sides once, so a failure can show what came back.
        sides = difference(test.left)
        if sides is None:
            left = evaluate(test.left, scope)
            got = f"{left!r}"
        else:
            # For abs(a - b) < 1e-6, show a and b: the difference explains little.
            a, b = evaluate(sides[0], scope), evaluate(sides[1], scope)
            left = abs(a - b)
            got = f"{a!r}, expected: {b!r}"
        right = evaluate(test.comparators[0], scope)
        names = [ast.Name("_left", ast.Load()), ast.Name("_right", ast.Load())]
        compare = ast.fix_missing_locations(
            ast.Expression(ast.Compare(names[0], test.ops, [names[1]]))
        )
        passed = bool(eval(compile(compare, CHECKS, "eval"), {"_left": left, "_right": right}))
        got = "" if passed else f"\n      got: {got}"
    else:
        passed = bool(evaluate(test, scope))
        got = ""
    shown = text[len("assert"):].strip()
    print(f"{'PASS' if passed else 'FAIL'}  {shown}{got}")
    return passed


def main(paths):
    scope = {"__name__": "__main__"}
    try:
        exec(compile(load(paths[0], ANSWER), ANSWER, "exec"), scope)
    except SystemExit:
        pass
    except BaseException as error:  # the student should see any error at all
        show_error(error)
        return 1
    if len(paths) < 2:
        return 0

    results = []
    try:
        source = load(paths[1], CHECKS)
        for node in ast.parse(source, CHECKS).body:
            results.append(run_check(node, source, scope))
    except BaseException as error:
        show_error(error)
        results.append(False)
    results = [one for one in results if one is not None]
    if results:
        print(f"\n{sum(results)} of {len(results)} checks passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
