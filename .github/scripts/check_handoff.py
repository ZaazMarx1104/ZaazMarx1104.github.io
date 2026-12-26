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
    if git("ls-tree", "--name-only", head, "--", PLAN).strip() != PLAN:
        return [f"{PLAN} is missing"]
    allowed = allowed_files(git("show", f"{head}:{PLAN}"))
    if not allowed:
        return [f"{PLAN} lists no paths under '## Allowed files'"]

    problems = []
    started = False
    for commit in commits:
        label = f"{commit[:7]} {subjects[commit]}"
        red = commit in reds
        started = started or red
        if red:
            # The reviewer confirms that each of these came from the test writer.
            print("Test commit:", label)
        for name in files[commit]:
            if red:
                fine = name.startswith((".agent/", "tests/"))
            elif not started:
                fine = name.startswith(".agent/")
            else:
                fine = not name.startswith(PROTECTED) and any(fnmatchcase(name, p) for p in allowed)
            if not fine:
                problems.append(f"{label}: may not change {name}")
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
