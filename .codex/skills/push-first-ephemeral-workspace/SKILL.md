---
name: push-first-ephemeral-workspace
description: Commit and push early and often because the workspace is ephemeral. Use during every coding task so finished work never lives only in a workspace that can disappear.
---

# Push First — the Workspace Is Ephemeral

## The rule

- Your workspace is ephemeral. It can vanish with no warning — credits exhausted, session ended, machine replaced. Work that exists only there does not exist.
- Commit and push at least once per completed step (migration, API, page, tests), not once at the end of the module. Push first, then report.
- After every push, verify the remote SHA (`git ls-remote origin <branch>`) and report that SHA. A local commit is not a delivered commit.

## What a finished step reports

- The branch name and the verified remote SHA.
- The test results for that step (SQL/API/build, with counts).
- What is still open, with nothing hidden. A report that omits open items is a false completion.

## Handover is part of the work

- When a module is done or paused, update HANDOVER.md and CHANGELOG.md on the branch and push them too. The next agent starts from HANDOVER.md — if the state is only in chat, the next agent starts blind.
- Never leave a module unpushed overnight. If you must stop mid-module, push whatever is done, record the exact stopping point in HANDOVER.md, and stop.

## Why this exists

A 250-million-token exhaustion once left module work living only in an ephemeral workspace, and a handover checkpoint once feared a whole slice was lost because its push could not be seen. The fix that stuck: push first per module, verify the SHA on the remote, and treat the push as the deliverable — the report is only the receipt.
