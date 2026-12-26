"""Check the handoff rules against small throwaway git histories.

Run with python .github/scripts/test_check_handoff.py. Standard library only.
"""

import contextlib
import io
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

from check_handoff import PLAN, check

A, B, TEST = "src/a.ts", "src/b.ts", "tests/new.py"


def plan(*paths: str) -> str:
    # Paths in comments and in other sections must not count as allowed.
    bullets = "\n".join(f"- `{path}`" for path in paths)
    return f"# Plan\n\n## Allowed files\n\n<!-- - `src/hidden.ts` -->\n{bullets}\n\n## Disputes\n\n- `src/other.ts`\n"


class Handoff(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        self.git("init", "-q")
        for key, value in {"user.name": "Test", "user.email": "test@example.test",
                           "commit.gpgsign": "false", "core.autocrlf": "false"}.items():
            self.git("config", key, value)
        self.commit("base", {A: "a", B: "b", "tests/old.py": "t", ".github/w.yml": "w"})
        self.base = self.head()

    def git(self, *args: str) -> str:
        return subprocess.run(["git", *args], check=True, capture_output=True, encoding="utf-8").stdout

    def head(self) -> str:
        return self.git("rev-parse", "HEAD").strip()

    def commit(self, subject: str, files: dict):
        """Write each file, or delete it when its text is None."""
        for name, text in files.items():
            path = Path(name)
            if text is None:
                path.unlink()
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text, encoding="utf-8")
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", subject)

    def problems(self) -> list[str]:
        with contextlib.redirect_stdout(io.StringIO()):
            return check(self.base, "HEAD")

    def passes(self):
        self.assertEqual(self.problems(), [])

    def fails(self, text: str):
        found = self.problems()
        self.assertTrue(any(text in problem for problem in found), found)

    def start(self, *paths: str):
        self.commit("plan: x", {PLAN: plan(*(paths or (A,)))})
        self.commit("test(red): x", {TEST: "1"})

    # Allowed histories

    def test_roles_in_order(self):
        self.start()
        self.commit("feat: x", {A: "1"})
        self.passes()

    def test_change_without_plan_is_skipped(self):
        self.commit("fix: x", {B: "1", "tests/old.py": "1"})
        self.passes()

    def test_revised_plan_allows_later_code(self):
        self.start()
        self.commit("feat: x", {A: "1"})
        self.commit("test(red): settle dispute", {PLAN: plan(B), TEST: "2"})
        self.commit("feat: y", {B: "1"})
        self.passes()

    def test_new_plan_replaces_inherited_one(self):
        self.commit("plan: old", {PLAN: plan(A)})
        self.base = self.head()
        self.start(B)
        self.commit("feat: x", {B: "1"})
        self.passes()

    # Order

    def test_tests_before_plan(self):
        self.commit("test(red): x", {TEST: "1"})
        self.commit("test(red): late plan", {PLAN: plan(A)})
        self.commit("feat: x", {A: "1"})
        self.fails("needs an earlier commit")

    def test_plan_in_first_test_commit(self):
        self.commit("test(red): x", {PLAN: plan(A), TEST: "1"})
        self.fails("needs an earlier commit")

    def test_inherited_plan(self):
        self.commit("plan: old", {PLAN: plan(A)})
        self.base = self.head()
        self.commit("test(red): x", {TEST: "1"})
        self.commit("feat: x", {A: "1"})
        self.fails("needs an earlier commit")

    def test_no_test_commit(self):
        self.commit("plan: x", {PLAN: plan(A)})
        self.commit("feat: x", {A: "1"})
        self.fails("no commit starts with")

    def test_empty_test_commit(self):
        self.commit("plan: x", {PLAN: plan(A)})
        self.commit("test(red): x", {})
        self.fails("must change tests/")

    def test_code_before_tests(self):
        self.commit("plan: x", {PLAN: plan(A)})
        self.commit("feat: x", {A: "1"})
        self.commit("test(red): x", {TEST: "1"})
        self.fails(f"may not change {A}")

    # Files

    def test_later_plan_does_not_excuse_earlier_code(self):
        self.start()
        self.commit("feat: x", {B: "1"})
        self.commit("test(red): widen", {PLAN: plan(A, B)})
        self.fails(f"may not change {B}")

    def test_file_outside_plan(self):
        self.start()
        self.commit("feat: x", {B: "1"})
        self.fails(f"may not change {B}")

    def test_paths_in_comments_and_other_sections(self):
        self.start()
        self.commit("feat: x", {"src/hidden.ts": "1", "src/other.ts": "1"})
        self.fails("src/hidden.ts")
        self.fails("src/other.ts")

    def test_protected_files_even_if_listed(self):
        self.start("*")
        self.commit("feat: x", {"tests/old.py": "1", ".github/w.yml": "1", PLAN: plan("*", A)})
        for name in ("tests/old.py", ".github/w.yml", PLAN):
            self.fails(f"may not change {name}")

    def test_reverted_test_edit(self):
        self.start()
        self.commit("feat: x", {"tests/old.py": "1"})
        self.commit("feat: undo", {"tests/old.py": "t"})
        self.fails("may not change tests/old.py")

    def test_moved_test(self):
        self.start("src/*")
        self.commit("feat: x", {"tests/old.py": None, "src/old.py": "t"})
        self.fails("may not change tests/old.py")

    def test_code_in_test_commit(self):
        self.commit("plan: x", {PLAN: plan(A)})
        self.commit("test(red): x", {TEST: "1", A: "1"})
        self.fails(f"may not change {A}")

    # Plans and merges

    def test_plan_without_allowed_files(self):
        self.commit("plan: x", {PLAN: plan()})
        self.commit("test(red): x", {TEST: "1"})
        self.fails("lists no paths")

    def test_plan_removed_then_restored(self):
        self.start()
        self.commit("test(red): drop", {PLAN: None})
        self.commit("test(red): restore", {PLAN: plan(A)})
        self.fails("lists no paths")

    def test_merge_commit(self):
        self.start()
        self.git("checkout", "-q", "-b", "side", self.base)
        self.commit("side", {B: "1"})
        self.git("checkout", "-q", "-")
        self.git("merge", "-q", "--no-edit", "side")
        self.fails("Merge commits")


if __name__ == "__main__":
    unittest.main()
