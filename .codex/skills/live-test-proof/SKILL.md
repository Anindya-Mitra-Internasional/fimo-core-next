---
name: live-test-proof
description: Prove a slice works live — SQL checks, API checks, and a restart proof — before reporting it done. Use before marking any module complete; typecheck and build alone are not proof.
---

# Live Test Proof

## What "done" requires

- SQL checks: run the module's SQL test queries against a real local PostgreSQL and report pass/total (e.g. 12/12).
- API checks: run the module's API checks against the running API and report pass/total (e.g. 13/13).
- Restart proof: restart the services, then confirm the data and the behavior survive — sessions, grants, and stored rows still there, key endpoints still 200.
- Typecheck + build PASS is required but not sufficient. It proves the code compiles, not that the slice works.

## Regression is part of the proof

- Re-run the previous modules' SQL/API checks after your change and report them too. A new module that breaks an old one is not done.
- Report the numbers for your module and for the regressions separately, so a regression failure cannot hide inside your module's pass count.

## When a dependency is unavailable, record the stand-in

- If a required service cannot run in this environment (for example the MinIO image cannot be pulled from its registry), use the documented stand-in — RustFS 1.0.7 as a local S3-compatible server, started with `rustfs server` — and say so in the report.
- Never silently test against a different service and report it as the real one. Name the stand-in, its version, and which checks ran against it.
- Keep the real deployment reference unchanged (docker-compose.yml still points at `minio/minio:latest`); the stand-in is for local tests only.

## Why this exists

Every slice in the rebuild reported SQL/API counts plus a restart proof, and the final audit re-ran them live. Slices that only had build claims were the ones that hid real bugs until the audit. Live numbers are the proof; everything else is a claim.
