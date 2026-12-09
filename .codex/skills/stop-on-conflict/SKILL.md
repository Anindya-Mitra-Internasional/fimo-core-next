---
name: stop-on-conflict
description: When the implementation plan conflicts with the stable source, stop before writing code and report the conflict. Use whenever two trusted sources disagree; never guess which one wins.
---

# Stop on Conflict

## The rule

- If the plan and the stable source disagree, STOP before writing any code for that part. Do not pick a side, do not average the two, and do not implement one while quietly noting the other.
- Report the conflict with exact citations from both sides: file + line + commit for the plan, and file + line + commit for the stable source. A conflict reported without citations cannot be decided.
- State what you have already done and what you have not touched, so the decision-maker knows the stop is clean.

## What belongs to the owner

- Business decisions (which total a document shows, which statuses are valid, which codes a penalty applies to) belong to the owner/Muse, not to the implementer.
- After the decision is given, record it in HANDOVER.md with the date and the exact wording, push it, and only then continue. The next agent must never hit the same conflict again.

## Why this exists

Three rebuild conflicts were decided this way and each one saved a rewrite: the Nota lifecycle (EDITED optional), the SPM clarification and OP-006 rules, and the Nota nominal (effective totals vs raw snapshot). In each case the agent stopped, Muse verified both sides against the stable source, and the decision went into HANDOVER.md. Guessing would have built the wrong thing twice.
