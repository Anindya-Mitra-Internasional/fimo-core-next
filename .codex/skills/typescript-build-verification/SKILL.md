---
name: typescript-build-verification
description: Verify a TypeScript app build with both its bundler and its typecheck before reporting it clean. Use after any code change in apps/web (Next.js) or apps/api (NestJS), before claiming a slice or fix is done.
---

# TypeScript Build Verification

## Treat bundler success as incomplete

- Run the typecheck after every bundler build, even when the bundler reports success. A bundler that transpiles without checking types can pass code that the typecheck rejects.
- Report a build as clean only when the bundler and the typecheck both pass, for every app/package you touched.
- Name both results in the build report, with the type error count when the typecheck fails.
- Treat a missing typecheck run as unrun, not as a pass. Say plainly that type safety is unverified when the typecheck cannot run.

## Fix type errors before claiming progress

- Record the type error count before editing, so new errors stand apart from pre-existing errors.
- Fix every new type error before reporting progress on the change. Missing identifiers, missing helpers, and mismatched props are type errors, not warnings to defer.
- Check files the typecheck names, even when you did not intend to change them. A helper used by a card or a component can break without a direct edit to that file.
- Do not report the bundler result as progress while type errors remain.

## Prove the verified build in the report

- Quote the bundler result and the typecheck result together in the final report.
- List the files you changed and the type errors you fixed, with the final error count.
- Do not call a build clean while any type error remains, even when every remaining error predates your change.

## Why this exists

During the FIMO Core Next rebuild, slice reports of "typecheck/build PASS" were the first thing the final audit re-ran live. A bundler-only pass would have hidden type errors until the audit. Both checks, every time, no exceptions.
