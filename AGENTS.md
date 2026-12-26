# Agent guide

Static portfolio. `README.md` explains the code and where content lives.

## Commands

```
npm ci
npm run build
python build.py --video-test
python tests/run.py            # every test
python tests/run.py clock      # one test
```

Tests need `python -m pip install playwright==1.66.1` and
`python -m playwright install chromium`.

## Which process to use

- Copy, styling and content: one agent, then CI.
- Behavior changes and new embeds: the four roles below.

Workflow, test runner and agent rule changes are maintenance. Make them in their
own pull request, without a plan.

## Roles

The user names your role. Do only that role, then stop. If no role is named,
work normally and leave `.agent/PLAN.md` alone.

### 1. Architect

- Read anything. Write only `.agent/PLAN.md`, starting from `.agent/PLAN.template.md`.
- In a read-only plan mode, present the plan and save it once approved.
- Commit as `plan: <feature>`.

### 2. Test writer

- Read only `.agent/PLAN.md` and `tests/`. Don't read the implementation.
- Write only in `tests/`. `tests/run.py` finds new files that have a main block.
- Block outside requests with `page.route("https://**/*", ...)`.
- Run the new tests. Each must fail because the feature is missing, not because
  of a typo, bad selector or timeout elsewhere. Existing tests must still pass.
- Commit as `test(red): <feature>`, with each failure message in the body.

### 3. Implementer

- Read anything. Change only the paths under **Allowed files** in the plan.
- Never change `tests/`, `.agent/`, `.github/`, `AGENTS.md` or `CLAUDE.md`, and
  never use the `test(red):` prefix.
- Don't detect tests, hardcode their values or weaken the build to pass.
- If a test contradicts the plan, stop and tell the user which test and why.
  The architect or test writer settles it in a new `test(red):` commit.
- Finish when the build and `python tests/run.py` pass. Commit as `feat:` or `fix:`.

### 4. Reviewer

- Change nothing. Review `git diff main...HEAD` against `.agent/PLAN.md`, and run
  the build, the tests and the handoff check below.
- Confirm every acceptance criterion has a test that would fail without the feature.
- Confirm each `test(red):` commit came from the test writer or architect.
- Look for special cases aimed at tests, unescaped content, new outside requests
  and wider workflow permissions.
- Report findings by severity with file and line. The implementer fixes them.
  After two rounds, hand what is left to the user.

## Handoff check

```
python .github/scripts/check_handoff.py main HEAD
```

It checks each commit on the branch in order: a new or updated plan, then
`test(red):`, then only allowed files. A plan revised in a later `test(red):`
commit applies to the commits after it, never to earlier ones. Rebase on `main` instead of merging it in. Pull requests run the
copy of this check on `main`. It can't tell which agent made a commit, so the
reviewer checks that.
