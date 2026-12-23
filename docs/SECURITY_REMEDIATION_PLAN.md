# Portal-Drive — Security Remediation & Migration Plan

> **Status:** Planning baseline  
> **Repository:** `candrairmawan-21/Portal-Drive` (currently public)  
> **Working branch:** `security-migration`  
> **Default branch:** `main`  
> **Plan owner:** Portal-Drive Creator / Workspace owner  
> **Execution model:** Human-operated Google Workspace actions + AI-assisted repository changes  
> **Cost target:** Use existing Google Workspace, Apps Script, GitHub Pages and Sheets/Drive capacity; avoid new paid services unless a documented requirement makes them unavoidable.

---

## 1. Agreed decisions and security objectives

The following decisions are the baseline for this plan:

- All intended users use the same Google Workspace domain: `mrdiy.com`.
- All users in that domain may be eligible to sign in to Portal-Drive, but **being in the domain does not grant every permission**. Access to modules, records and actions is controlled by server-side roles and permissions.
- Migration is incremental. One module is selected as a pilot, tested, and accepted before other modules are migrated.
- GitHub Pages may remain public for static frontend assets. Public source code must contain no credentials, secrets, private company data or security configuration values.
- Google Sheets and Drive files containing internal/company information must not rely on public CSV publishing or public link sharing as their access-control mechanism.
- Existing production deployments must not be disabled or have access settings changed until a tested replacement and rollback plan exist.

### Desired end state

1. A user signs in using a verifiable Google Workspace identity.
2. The backend independently verifies identity and obtains the user's active status, role and scope from a private trusted source.
3. Every backend action checks permission on the server. Browser-supplied `email`, `role`, `isAdmin`, `userId` or session storage values are never accepted as proof of identity or authorization.
4. Data access is limited to the user's authorized module, region/store and action.
5. Public frontend code contains only public configuration (for example, a public web-app URL), never credentials or private data.
6. Sensitive Drive/Sheets resources are private and accessible only to the required owner/service identity and authorized users.
7. Security-relevant events are logged without logging passwords, API keys, access tokens or unnecessary personal data.

---

## 2. What is known so far

The initial repository review and the supplied Apps Script deployment screenshot identified the following items. Treat these as **audit leads to verify**, not a complete security certification.

| ID | Preliminary finding | Evidence / scope | Initial severity | Next verification |
|---|---|---|---|---|
| F-01 | Frontend login and role state are implemented in client-side code/session storage | `js/app.js` | Critical | Trace every module and backend call; verify server authorization |
| F-02 | Three external-service passwords appear to be embedded/displayed in frontend code | `js/app.js` | Critical | Human owner identifies accounts, rotates credentials, reviews use |
| F-03 | A repository Apps Script manifest contains `USER_DEPLOYING` and `ANYONE_ANONYMOUS` | `backend/appsscript.json` | Critical | Compare manifest with each actual deployed Apps Script project |
| F-04 | Some frontend modules read Google Sheets published CSV URLs directly | `js/app.js`, `js/dashboard.js`, `js/monitoring.js`, `js/sales-dashboard.js`, architecture documentation | Critical where the data is internal | Build complete spreadsheet/GID inventory and classify data |
| F-05 | Maintenance backend accepts client-supplied role/user values in request payloads | `backend/maintenance-backend.gs` | Critical | Trace every action and test direct unauthenticated/forged requests in a safe test deployment |
| F-06 | Pengajuan backend accepts submission identity and request payload from the client; server-side authentication needs verification | `backend/pengajuan-backend.gs` | Critical | Review all handlers, deployment access and abuse controls |
| F-07 | SWIFT backend can process prompts and access SOP sources; authentication/rate limiting require verification | `backend/ai-sop-backend.gs` | High | Verify actual deployment, data exposure, Gemini key storage and quotas |
| F-08 | Monitoring/F003 send user or role values from the browser; complete backend review is outstanding | frontend files; backend source not fully available in repo | High / unknown | Locate authoritative Apps Script projects and source |
| F-09 | Maintenance / Store Layout deployment screenshot shows Execute as owner and Who has access: Anyone | User-provided screenshot of active deployment “Store Layout project 1” | Critical exposure configuration | Inventory all deployments; determine which endpoint and actions this URL serves |
| F-10 | Other Apps Script deployments may use `Anyone` or domain-only access | User report; not yet individually verified | Unknown | Record each active deployment's settings |

### Important interpretation

- `Anyone` and `Anyone, even anonymous` must be distinguished in the actual deployment UI. Record the exact option shown; do not infer it from a source manifest.
- An Apps Script URL or Spreadsheet ID being visible is not, by itself, proof of data compromise. The decisive controls are deployment access, server-side authorization and Drive/Sheets permissions.
- `USER_DEPLOYING` is not automatically unsafe in every architecture, but a publicly callable endpoint running as the owner is dangerous when identity and authorization checks are missing or bypassable.
- Google Apps Script identity APIs have context-dependent behaviour. The proposed identity mechanism must be tested using real `@mrdiy.com` accounts and the actual deployment configuration. Never silently accept a blank email.
- Do not assume that switching a deployment to domain-only will work with the current GitHub Pages frontend. Cross-origin, Google sign-in, identity availability and authorization must be tested first.

---

## 3. Work ownership: human vs AI

### Human / Creator / Workspace administrator — must take action

These actions require account ownership, Workspace privileges, knowledge of operational impact, or handling of live secrets. AI must not perform them by guessing or by committing secret values.

- Open each Apps Script project and inspect **Deploy → Manage deployments**.
- Record exact deployment settings: deployment name/ID, web-app URL (store securely; redact in shared documents), Execute as, Who has access, project owner and production/test status.
- Inspect Apps Script **Project Settings → Script Properties** locally. Record property *names and purpose only*; never paste values into chat, issues, commits or screenshots.
- Inspect Google Sheets sharing and Publish to web settings; identify owners, tabs/GIDs, data classification and business consumers.
- Inspect Google Drive folder/file sharing, including Anyone, Anyone with the link, external users and inherited folder access.
- Confirm Workspace domain policy and whether Apps Script / OAuth apps / external access are restricted by the administrator.
- Rotate/revoke exposed external-service passwords, API keys and tokens. AI can prepare a rotation checklist, but the account owner performs the rotation and verifies dependent integrations.
- Review GitHub repository collaborators, branch protection, secret-scanning alerts and security settings where permissions require an owner.
- Approve any production deployment, access revocation, data migration, or permission change.
- Supply missing authoritative backend source (F003, Monitoring update and any Apps Script project code not tracked in Git) through an approved private route; do not publish secrets.
- Confirm operational owners and pilot acceptance criteria.

### ChatGPT / Claude — can work directly on repository code

AI may inspect and change code in the dedicated branch, write tests and documentation, and open a pull request, subject to the guardrails below.

- Search the repository and commit history for likely secrets, public CSV URLs, hard-coded identities, role checks, endpoint definitions and unsafe file handling.
- Produce an inventory of frontend-to-backend calls and map each action to its server handler.
- Design and implement a shared authentication/authorization layer once the identity proof-of-concept has been approved.
- Refactor frontend login so browser storage is treated only as UI state, not authorization.
- Replace client-supplied role checks with server-side identity and permission checks.
- Add input validation, allowlisted actions, file type/size validation, safe error responses and abuse controls.
- Add audit logging that excludes secrets and unnecessary sensitive content.
- Add automated/static tests and negative test cases.
- Migrate one pilot module to private data access after its backend identity path has passed testing.
- Update technical documentation, deployment instructions, rollback instructions and handover notes.
- Open PRs against `main`; do not merge or deploy production changes without human approval.

### Shared work

- Agree the canonical user/role/permission schema.
- Review each module's data classification and access matrix.
- Review threat model, test evidence and rollback readiness.
- Compare ChatGPT and Claude changes before merging; only one AI should edit a given file/branch at a time to avoid conflicting commits.

---

## 4. Phased work plan

### Phase 0 — Stabilize the work and preserve rollback

**Owner:** Human + AI  
**Gate:** Complete before code changes affecting production behaviour.

- [ ] Confirm `security-migration` branch exists and is based on current `main`.
- [ ] Keep all security work on this branch or short-lived feature branches based on it.
- [ ] Capture current production deployment URLs/settings in a private owner-held inventory (not in Git).
- [ ] Export/backup critical Sheets and Drive data using approved Workspace procedures.
- [ ] Record current frontend/backend versions and identify which deployment each frontend module calls.
- [ ] Establish a rollback owner and rollback steps for every pilot change.
- [ ] Confirm no production deployment is changed during the audit-only stage.

**AI deliverables:** repository inventory, dependency map, backup/rollback template, change log.

**Human deliverables:** verified backup, private deployment inventory, confirmation of project ownership.

### Phase 1 — Complete the emergency exposure audit

**Owner:** Human performs cloud inspection; ChatGPT/Claude performs repository inspection.  
**Gate:** Do not revoke live access until the impact and replacement path are known.

#### 1A. Apps Script deployment inventory — HUMAN

For every project (at minimum Maintenance/Store Layout, Pengajuan SC/TF, SWIFT, Monitoring, F003/Official IT Report, Sales and any other endpoint discovered):

- [ ] Open Deploy → Manage deployments.
- [ ] Record active and archived deployments separately.
- [ ] Record exact **Execute as** value.
- [ ] Record exact **Who has access** value: Only myself / domain / anyone with Google account / anyone anonymous (use exact UI wording).
- [ ] Record deployment description, version, owner and which frontend uses it.
- [ ] Identify unused/obsolete deployments, but do not delete them yet.
- [ ] Record Script Property *names* and purpose; keep values private.
- [ ] Identify triggers, libraries and other projects that can invoke or access the backend.

**Deliverable:** private deployment register. Share a redacted copy with AI if code mapping requires it; omit full endpoint tokens and secrets.

#### 1B. Google Sheets and Drive exposure inventory — HUMAN

- [ ] List every published CSV URL and map it to spreadsheet, tab/GID, owner and frontend consumer.
- [ ] Classify each dataset: Public / Internal / Confidential / Restricted.
- [ ] Check file sharing and inherited folder permissions.
- [ ] Identify Anyone, Anyone with link, domain-wide link and external accounts.
- [ ] Check whether files contain employee, store, sales, operational or customer information.
- [ ] Identify files that are genuinely intended to be public.
- [ ] Do not unpublish or change sharing until the consumers and replacement are known.

**Deliverable:** private data-access register with owner, classification, sharing state and migration priority.

#### 1C. GitHub and source-code exposure — AI + HUMAN

AI:
- [ ] Scan current source for credential patterns, endpoint URLs, published CSV URLs, IDs, debug routes and insecure role checks.
- [ ] Map each hard-coded credential to its service without reproducing the secret in reports.
- [ ] Scan the complete reachable Git history where available; current files alone are insufficient.
- [ ] Inspect frontend build artifacts and documentation for copied secrets/data.
- [ ] Report file path and line number, but redact secret values.

Human:
- [ ] Review GitHub Security → Secret scanning alerts / push protection availability.
- [ ] Review repository collaborators and access.
- [ ] Rotate/revoke any credential that was ever committed publicly or otherwise exposed.
- [ ] Confirm rotation works in dependent services before removing the old value.
- [ ] Decide whether history rewriting is necessary after credential revocation; coordinate force-push carefully.

**Deliverable:** redacted findings list and credential-rotation completion record.

#### 1D. Missing backend source — HUMAN

- [ ] Locate authoritative source for F003 and Monitoring update endpoints.
- [ ] Confirm whether source is in another Apps Script project, another repository or an owner's local files.
- [ ] Provide source to the audit through a private/approved route.
- [ ] Do not put Script Properties, OAuth tokens or credentials into the repository.

**Phase 1 exit criteria:**
- [ ] All active deployments are inventoried.
- [ ] All published spreadsheets/CSV feeds are inventoried and classified.
- [ ] Drive/Sheets sharing has been mapped.
- [ ] Exposed live credentials have been rotated/revoked.
- [ ] GitHub history scan has been reviewed and any exposed secrets rotated.
- [ ] Missing backend source has been found or explicitly recorded as a blocker.
- [ ] Backup and rollback evidence exists.

### Phase 2 — Define the identity and permission model

**Owner:** AI drafts; Human/Creator approves; Workspace administrator validates domain constraints.

- [ ] Define canonical user record: immutable email, display name, active status, role(s), allowed modules, region/store scope and optional expiry.
- [ ] Define role-to-action permission matrix. Domain membership grants eligibility to sign in, not unrestricted access.
- [ ] Decide how BM, AM, Admin and Creator are represented, including multiple roles and scope inheritance.
- [ ] Choose a trusted private user registry (for initial no-cost implementation, a restricted Google Sheet may be suitable if ownership and access are tightly controlled).
- [ ] Prove how the backend obtains a trustworthy Workspace identity in the selected Apps Script deployment model.
- [ ] Test identity availability for real accounts in the same `mrdiy.com` domain.
- [ ] Test blank identity, outside-domain account, disabled/unregistered account and forged browser role.
- [ ] Define session/token handling only after the identity flow is proven. Never invent a custom token scheme without expiry, signature validation, replay protection and revocation strategy.

**Important design constraint:** Do not assume a static GitHub Pages frontend can securely authenticate simply by sending an email address to an Apps Script URL. The server must verify the identity cryptographically or through a supported Google-authenticated flow. A blank `Session.getActiveUser().getEmail()` must fail closed.

**Deliverable:** approved identity architecture, role matrix and proof-of-concept test report.

### Phase 3 — Build reusable backend security controls

**Owner:** AI implements; Human reviews and tests in a non-production deployment.

- [ ] Create shared identity verification and authorization helpers.
- [ ] Create a single server-side user/permission lookup path.
- [ ] Enforce authorization at every public handler and every action, not only in the UI.
- [ ] Validate action names against an allowlist.
- [ ] Validate all IDs, types, ranges, required fields and payload sizes.
- [ ] Apply upload restrictions: maximum size, allowed MIME/extensions, content checks where practical, safe file naming and private destination folders.
- [ ] Add rate limits/abuse controls appropriate to Apps Script quotas.
- [ ] Add audit events: actor, action, target identifier, timestamp, outcome and correlation ID. Do not log passwords, tokens, full sensitive payloads or unnecessary customer/employee data.
- [ ] Return generic errors to clients; keep detailed diagnostics in restricted logs.
- [ ] Protect privileged operations (user management, role changes, configuration and file deletion) with explicit Creator/Admin permission checks.
- [ ] Add tests proving that direct calls cannot bypass UI restrictions.

**Deliverable:** shared backend security layer, test suite and integration guide.

### Phase 4 — Pilot migration

**Proposed pilot:** Maintenance / Store Layout is the initial candidate because its active deployment was shown as owner-executed and accessible to Anyone, and the repository review found client-supplied role checks. Final pilot selection remains subject to Phase 1 data/dependency inventory.

**Owner:** AI prepares branch/PR; Human deploys test version and performs acceptance.

- [ ] Map every Store Layout frontend request to its backend action.
- [ ] Confirm the pilot's data sources and Drive folders are classified and backed up.
- [ ] Create a separate test deployment; do not overwrite the active production deployment.
- [ ] Configure test access to the company domain only if supported and compatible with the proven identity flow.
- [ ] Remove reliance on client-supplied `role` and `email`.
- [ ] Verify identity and permissions server-side on every read/write/upload/delete action.
- [ ] Ensure uploaded PDFs/layout files remain private.
- [ ] Test Creator, Admin, BM, AM, unregistered domain user and outside-domain user.
- [ ] Test forged role/email, direct endpoint calls, malformed payload, oversized file, wrong MIME, replay/duplicate submission and unauthorized store access.
- [ ] Compare pilot data and workflow with current production.
- [ ] Record performance, Apps Script quotas, errors and user feedback.
- [ ] Obtain explicit Creator/business-owner acceptance before switching production traffic.

**Pilot acceptance criteria:**
- [ ] Valid eligible user can complete approved workflows.
- [ ] Unregistered or outside-domain user is denied.
- [ ] Blank/unverifiable identity is denied.
- [ ] Forged browser role/email does not change permissions.
- [ ] Unauthorized store/action is denied by backend.
- [ ] No internal data is accessible through public CSV or public Drive links in the pilot scope.
- [ ] Audit log captures required security events without secrets.
- [ ] Rollback has been tested or rehearsed.

### Phase 5 — Migrate remaining modules one at a time

**Owner:** AI handles code per module; Human handles cloud configuration and acceptance.

Suggested order after the pilot (re-evaluate using Phase 1 data classification):

1. Pengajuan SC/TF — submission integrity, file uploads, email abuse and personal/business data.
2. SWIFT — SOP document access, prompt abuse, Gemini API key protection and quota controls.
3. Monitoring — update actions, identity, role and region/store-level access.
4. Sales dashboards — remove public CSV dependencies for internal sales data and enforce row/data scope.
5. F003 / Official IT Report — only after authoritative backend source is available.
6. Remaining utilities, reports and integrations discovered in the inventory.

For each module:
- [ ] Map frontend calls and backend handlers.
- [ ] Classify all data and files.
- [ ] Implement server-side identity and action authorization.
- [ ] Replace public data reads with authenticated/private data access.
- [ ] Test positive and negative cases.
- [ ] Deploy a parallel test version.
- [ ] Obtain business-owner acceptance.
- [ ] Switch frontend to the new endpoint.
- [ ] Monitor and keep rollback available.
- [ ] Only then disable the old public endpoint or unpublish old CSV sources.

### Phase 6 — GitHub hardening and release governance

**Owner:** AI proposes configuration/documentation; Human with repository admin rights applies settings.

- [ ] Enable/verify secret scanning and push protection if available for the repository/plan.
- [ ] Add secret scanning patterns or documented checks for company-specific credentials where supported.
- [ ] Protect `main`: require pull request review and passing checks where available.
- [ ] Restrict who can push directly to `main`.
- [ ] Add automated checks for accidental credential patterns and unsafe public CSV references.
- [ ] Add a PR security checklist.
- [ ] Keep environment-specific configuration separate from source; only publish values that are intentionally public.
- [ ] Review dependencies and third-party scripts for supply-chain risk.
- [ ] Keep production deployment approval with the human owner.

### Phase 7 — Ongoing monitoring and administration

**Owner:** AI can prepare reports and code; Human owns response and access decisions.

- [ ] Review user registry and remove/disable departed or unauthorized users promptly.
- [ ] Review privileged role assignments regularly.
- [ ] Review Apps Script deployments and access settings after every release.
- [ ] Review Drive/Sheets external sharing periodically.
- [ ] Monitor Apps Script quotas, errors and unexpected traffic.
- [ ] Review audit logs and investigate unusual upload/read/update patterns.
- [ ] Rotate credentials after suspected exposure and on the company's required schedule.
- [ ] Re-run source and history scans before public releases.
- [ ] Maintain a current architecture diagram, deployment register and recovery procedure.

---

## 5. Pilot test matrix

| Test identity / request | Expected result |
|---|---|
| Active `@mrdiy.com` user with permitted role and scope | Allow permitted actions only |
| Active domain user not registered in Portal-Drive registry | Deny protected data/actions |
| Outside-domain Google account | Deny |
| Anonymous request | Deny |
| Backend receives blank/unverifiable email | Deny |
| User changes `sessionStorage.portalRole` to Creator | No privilege increase |
| User sends forged `role: "Creator"` in payload | No privilege increase |
| User sends another person's email in payload | No identity substitution |
| BM requests a store outside assigned scope | Deny |
| User calls write/upload/delete endpoint directly | Same server-side authorization as UI |
| User uploads oversized or disallowed file | Deny safely |
| Duplicate request/replay | Handle idempotently; do not create duplicate side effects |
| Valid user requests permitted record | Return only permitted fields/records |

---

## 6. Change-control rules for ChatGPT and Claude

These rules apply to every AI-assisted change in this repository.

1. **Work only on `security-migration` or a dedicated feature branch.** Never make security changes directly on `main`.
2. **One AI editor per branch/file set at a time.** Avoid parallel edits to the same files.
3. **Read before editing.** Fetch the current file and understand all callers before changing a backend contract.
4. **Small, reviewable commits.** One logical security change per commit/PR.
5. **Never invent cloud facts.** If a deployment setting, Script Property, sheet permission or folder ACL is unknown, mark it as unverified and ask the owner to inspect it.
6. **Never copy secrets into GitHub.** Do not commit real API keys, passwords, OAuth tokens, deployment secrets or sensitive production data, even to a non-default branch of a public repository.
7. **Never expose secret values in audit output.** Report file and line only, with values redacted.
8. **Do not mass-replace Apps Script URLs.** Map each endpoint to its project, deployment and frontend consumer first.
9. **Do not disable old endpoints or unpublish CSVs before replacement validation.**
10. **Do not change production deployment settings, Drive sharing, Sheets sharing or Workspace policies.** These require explicit human action and approval.
11. **Add negative tests.** A security change is incomplete if it only demonstrates successful access for an authorized user.
12. **Open a PR with:** scope, risk addressed, files changed, tests run, manual steps, deployment impact, rollback instructions and unresolved questions.
13. **Human owner reviews and merges.** Production deployment is a separate, human-approved step.
14. **After deployment, verify actual cloud settings.** Source manifests and documentation do not prove the active deployment configuration.

### Suggested division between the two AIs

- **ChatGPT:** lead auditor/architect, cross-file dependency mapping, threat model, implementation plan, test design and review of Claude's PR.
- **Claude:** implementation agent for an explicitly assigned module or task, including code changes and tests.
- Either AI may implement a task, but the task must have one named editor and one reviewer. This is a workflow suggestion, not a technical access restriction.

Suggested task handoff format:

```text
Task ID:
Assigned AI:
Branch:
Files in scope:
Security objective:
Current behaviour:
Required behaviour:
Explicitly out of scope:
Tests required:
Manual human actions:
Acceptance criteria:
Rollback:
```

---

## 7. Immediate action list for the Creator

These are the next human actions, in order:

- [ ] **H-01 — Rotate the three external-service passwords** found in the public frontend. Do not send the new passwords to either AI or commit them.
- [ ] **H-02 — Complete Apps Script deployment register.** Start with Maintenance / Store Layout, whose screenshot showed Execute as: Me and Who has access: Anyone. Inspect Pengajuan, SWIFT, Monitoring, F003 and all other projects.
- [ ] **H-03 — Complete Sheets/CSV inventory.** Identify all published spreadsheet tabs and classify their data.
- [ ] **H-04 — Complete Drive sharing inventory.** Check folder inheritance and external/anyone links.
- [ ] **H-05 — Review GitHub security settings and historical secret exposure.**
- [ ] **H-06 — Locate missing authoritative backend source for F003 and Monitoring update.**
- [ ] **H-07 — Confirm a backup and rollback point for the Maintenance / Store Layout pilot.**
- [ ] **H-08 — Approve the pilot identity architecture after the Workspace identity proof-of-concept passes.**

Do not change the Maintenance deployment from Anyone to domain-only yet. First prove the replacement endpoint can authenticate the GitHub Pages user, verify the user's domain identity, enforce role/scope and preserve the Store Layout workflow.

---

## 8. Progress tracker

Update this table as evidence is collected. Do not mark a task complete based only on source-code changes when the required cloud setting has not been checked.

### H-01 progress — external service passwords

On 23 Dec 2026, the Creator confirmed they do not have administrator access to the three external services whose passwords were embedded in the public frontend. On the `security-migration` branch, the latest `js/app.js` and `index.html` were changed to remove the embedded password values and the password display/copy modal; the three service links remain available and open directly.

- [x] Remove the three exposed password values from the current frontend files on the working branch.
- [x] Remove the password display/copy modal from the current frontend files on the working branch.
- [ ] Ask each external service owner/administrator to rotate the old passwords.
- [ ] Review Git history for previously committed password values. Because the repository is public, assume old values may remain recoverable until history exposure is assessed; rotate them even if the current source no longer contains them.
- [ ] Test all three links and confirm the destination services' own sign-in process works as expected.
- [ ] Only merge the frontend change after review and functional testing.

**H-01 status:** current-source removal is complete on the working branch; credential rotation and Git-history review remain outstanding. Removal from the latest files does not invalidate old passwords or erase previous commits.

### Deployment inventory — owner-reported findings (23 Dec 2026)

The Creator reports that every Apps Script project checked, including Maintenance / Store Layout, Pengajuan SC/TF, SWIFT, Dashboard Sales, Monitoring, F003 / Official IT Report and the other Portal-Drive projects, has the same active Web App settings:

- **Execute as:** Me (candra.irmawan@mrdiy.com)
- **Who has access:** Anyone

This is an owner-reported inventory result, not an independent inspection of each project by the AI. Exact deployment names, URLs, versions, project IDs and any unexamined projects still need to be recorded in the private deployment register. Do not place full deployment URLs or secrets in this public repository.

**Immediate implication:** treat every such endpoint as publicly callable until its server-side authentication and authorization have been tested. Do not bulk-change access settings before a replacement path and rollback are ready.

| Phase | Status | Exit evidence |
|---|---|---|
| 0. Stabilize and backup | Not started / evidence pending | Branch, backup and rollback record |
| 1. Emergency exposure audit | In progress — deployment access settings reported for all checked projects; data, Drive and GitHub inventories still outstanding | Deployment, data, Drive and GitHub inventories |
| 2. Identity and permissions | Blocked by Phase 1 + Workspace identity test | Approved architecture and proof-of-concept |
| 3. Shared backend controls | Not started | Code review and negative tests |
| 4. Maintenance / Store Layout pilot | Candidate; not started | Acceptance test and rollback evidence |
| 5. Remaining module migrations | Not started | Per-module acceptance records |
| 6. GitHub hardening | Pending owner review | Repository settings and CI evidence |
| 7. Ongoing operations | Not started | Recurring review process |

**Current overall status:** initial repository audit has been documented; the Maintenance deployment screenshot confirms an active owner-executed deployment with access set to Anyone. Cloud-wide inventory, credential rotation and data-sharing review remain outstanding. No production access settings should be considered remediated yet.

---

## 9. Reference documents

- [Phase 1 Security Audit](SECURITY_AUDIT_PHASE1.md)
- [Portal-Drive repository](https://github.com/candrairmawan-21/Portal-Drive)
- [Google Apps Script web apps](https://developers.google.com/apps-script/guides/web)
- [Google Apps Script Session](https://developers.google.com/apps-script/reference/base/session)
- [GitHub secret scanning](https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning)
- [GitHub push protection](https://docs.github.com/en/code-security/secret-scanning/push-protection-for-repositories-and-organizations)

