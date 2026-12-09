# Verification checkpoint — Auth / platform

Stable presentation reference: `a07373c52568aa878d426fcf0f459cf0860e7a18` (v2.9.13).
Only synthetic data used in disposable local PostgreSQL databases and MinIO buckets.

- Business SQL/API regression: 94/94 (Bus 15, Pricing 11, Booking 36, SPM 12, Nota 9, Klaim 11).
- Native Auth/admin SQL/API: 13/13, including rate limits, session cap, default-off accounts, password reset, revocation, account removal, account/module restrictions, API restart, admin PNG upload/read/remove and first-admin bootstrap protection.
- Platform/browser suite: 5/5 after final presentation adjustment. Includes all eight platform pages, nine Agent scopes, Search/Workspace denial, light/dark and reduced-motion, desktop/mobile real login/admin/logout.
- Earlier stable comparison: 14/14 heading geometry checks across seven platform pages and two viewport sizes. This is not a whole-page pixel comparison.
- Auth stable comparison: 8/8 card/heading geometry checks on login, password change, user list and user detail, desktop/mobile; pinned stable components run with equivalent synthetic fixtures. Screenshots also captured. The access matrix now exposes each registered permission as required by the rebuild decision, using stable matrix classes.
- External bcrypt proof accepted: owner JSON reports PASS with correct password accepted and wrong password rejected, PostgreSQL 16.16 pgcrypto, bcrypt prefix `$2a$10$`, cost 10. No real hash/password was imported into this workspace or repository.
- Typecheck and Nest build passed. Next production build passed with TypeScript compiler API (`useTypeScriptCli: false`); detached TypeScript CLI returned empty output in this workspace.

Remaining acceptance: staging installation with native login, staging restart/readback, remote SHA verification. This checkpoint does not certify full release acceptance.
