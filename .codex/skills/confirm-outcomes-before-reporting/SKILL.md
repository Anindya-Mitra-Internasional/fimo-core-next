---
name: confirm-outcomes-before-reporting
description: Prove a push, deploy, write, or status change took effect from fresh evidence before reporting it as done. Use before every status report to Muse or the owner.
---

# Confirm an Outcome Before You Report It

## Prove the push landed before reporting a SHA

- A `git push` returning exit zero proves the request was accepted, not that the remote has the commit. Verify with `git ls-remote origin <branch>` or the GitHub commit list, and confirm the SHA matches your local HEAD.
- Never report a SHA as pushed until the remote shows it. Twice during the rebuild, "done" was reported while the push had not landed — the check, not the claim, is what is trusted.
- Quote the verified remote SHA in the report, not the local one alone.

## Prove a deploy or restart from fresh evidence

- After any deploy, restart, or config change, collect fresh evidence that the new process is actually running before reporting success.
- Read the startup log and look for the line that names the new version or config. A log that still shows the old one is proof the change did not take effect.
- Check a timestamp only the new run can produce: a fresh start time, a new process id, or a health response that reports the new version.
- Verify the changed behavior end to end with one real request.

## Read back stored rows after a write

- After a database write, read the stored rows back and compare the stored count and the stored total with the intended count and total.
- Report the write as saved only when the read-back count and totals match.
- Derive a next sequence number from the maximum existing number for its prefix, never from a count of rows. Abort when the read that supplies the next number fails instead of guessing.

## Stop after a repeated failure

- When the same command fails twice, stop and replan instead of rerunning it a third time. The second identical failure is evidence the approach is wrong.
- Read and keep the full error body before classifying a failure.
