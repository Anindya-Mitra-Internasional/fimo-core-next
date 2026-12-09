---
name: verify-before-acting
description: Check the real branch, SHA, and pinned source before acting. Use at the start of every task, before reading code, writing code, or reporting anything about the repo.
---

# Verify Before Acting

## Check the real branch and SHA first

- Run `git rev-parse HEAD` and `git ls-remote origin <branch>` before doing anything. Confirm local and remote agree on the SHA you were told to work from.
- Never assume `main` has the code. In this repo `main` was intentionally an empty README until the final merge — tasks that started from `main` started from nothing and re-did work that already existed on slice branches.
- Always pin the latest slice branch as the base and write the branch + full SHA in the task. If the branch you were given does not exist on the remote (404), stop and report it instead of working from another base.

## Read pinned sources by exact location

- When a doc pins a stable source (file + line numbers + commit), read that exact location. Do not summarize from memory and do not quote a nearby file as the same evidence.
- When the pinned commit is not checked out locally, clone the stable repo and check out the pinned SHA into a separate read-only folder. Never use a downloaded ZIP as a working base, and never edit the reference checkout.

## Give only values you discovered

- Replace every placeholder in a command with a value you read from the machine, a verified listing, or the task. Never hand over a command that still contains an unfinished placeholder.
- Name the source of each pasted value (branch, SHA, file:line) so it can be checked without guessing.
- Say plainly when a checked value disagrees with the task, and stop instead of silently working from the wrong one.

## Why this exists

The rebuild's costliest incident was a wrong tree: a task started from `main` (empty) instead of the latest slice branch, and the work had to be re-done. Every later delay — the stale ZIP audit, the branch checkout failure — traced back to an unverified base.
