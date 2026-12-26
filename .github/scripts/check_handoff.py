"""Check that a planned change kept to its roles.

Usage: python .github/scripts/check_handoff.py <base> <head>

Reads git history only. It never runs code from the branch being checked.
Branches that leave .agent/PLAN.md alone and have no test(red) commit are skipped.
"""

import re
import subprocess
import sys
from fnmatch import fnmatchcase

PLAN = ".agent/PLAN.md"
RED = "test(red):"
PROTECTED = (".agent/", ".github/", "tests/", "AGENTS.md", "CLAUDE.md")


def git(*args: str) -> str:
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout


def changed(commit: str) -> list[str]:
    # Without rename detection, a moved file reports both its old and new path.
    names = git("diff-tree", "--root", "--no-commit-id", "--no-renames", "--name-only", "-r", "-z", commit)
    return [name for name in names.split("\0") if name]


def allowed_files(plan: str) -> list[str]:
    """The backticked paths listed under the plan's Allowed files heading."""
    plan = re.sub(r"<!--.*?-->", "", plan, flags=re.S)
    section = re.search(r"^## Allowed files[ \t]*\r?\n(.*?)(?=^## |\Z)", plan, re.M | re.S)
    return re.findall(r"^[-*] `([^`]+)`", section.group(1), re.M) if section else []


def plan_at(commit: str) -> list[str]:
    if not git("ls-tree", "--name-only", commit, "--", PLAN).strip():
        return []
    return allowed_files(git("show", f"{commit}:{PLAN}"))


def check(base: str, head: str) -> list[str]:
    commits = git("rev-list", "--reverse", "--topo-order", f"{base}..{head}").split()
    subjects = {c: git("log", "-1", "--format=%s", c).strip() for c in commits}
    files = {c: changed(c) for c in commits}
    reds = [c for c in commits if subjects[c].startswith(RED)]
    if not reds and not any(PLAN in names for names in files.values()):
        print("No plan in this change. Nothing to check.")
        return []
    if not reds:
        return [f"{PLAN} changed, but no commit starts with '{RED}'"]
    if git("rev-list", "--merges", f"{base}..{head}").strip():
        return ["Merge commits can hide edits. Rebase on main instead."]

    # Walk forward so a later plan can't excuse an earlier commit.
    problems = []
    planned = started = False
    allowed: list[str] = []
    for commit in commits:
        label = f"{commit[:7]} {subjects[commit]}"
        names = files[commit]
        if commit in reds:
            # The reviewer confirms that each of these came from the test writer.
            print("Test commit:", label)
            if not started:
                if not planned:
                    problems.append(f"{label}: needs an earlier commit with this change's {PLAN}")
                if not any(name.startswith("tests/") for name in names):
                    problems.append(f"{label}: the first test commit must change tests/")
            started = True
            # A revised plan applies from here on, not to commits before it.
            allowed = plan_at(commit)
            if not allowed:
                problems.append(f"{label}: {PLAN} lists no paths under '## Allowed files'")
            wrong = [name for name in names if not name.startswith((".agent/", "tests/"))]
        elif not started:
            planned = planned or PLAN in names
            wrong = [name for name in names if not name.startswith(".agent/")]
        else:
            wrong = [name for name in names if name.startswith(PROTECTED)
                     or not any(fnmatchcase(name, pattern) for pattern in allowed)]
        problems += [f"{label}: may not change {name}" for name in wrong]
    return problems


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    problems = check(*sys.argv[1:])
    for problem in problems:
        print("FAIL", problem)
    if not problems:
        print("Handoff check passed.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
