# Security and legal readiness

Last updated: 2026-12-20
Branch: security-legal-baseline
Scope: source-level review and draft implementation. This is not a penetration test, legal opinion, or proof that the deployed Supabase project matches the repository.

## Product description

VUDesk is an independent, adults-only creative job board for the IMVU community. It supports discovery of creative opportunities and creators, portfolios, applications and messaging. The 18+ rule is an eligibility condition for account features such as posting and applying. Signup DOB is self-reported; it is not identity verification, age assurance or a dating-related screening process.

VUDesk does not hold funds, provide escrow, process payments for creative work, guarantee payment or delivery, supervise work, or resolve private payment disputes. Legacy commission listing/request code remains in the repository and must not be described as a core payment or project-management service.

## 1. Privacy Policy

Implemented on this branch:
- Public draft page at /privacy.
- Footer link.
- Signup acknowledgement links to the Privacy Policy.
- Draft identifies the categories of information visible in the product and known infrastructure providers (Supabase and Cloudflare).

Not launch-ready until:
- Replace the operator legal-name placeholder.
- A monitored privacy contact has been added: vudesk.contact@gmail.com. Add the operator's legal name and any legally required business/postal address.
- Confirm the actual Supabase/Cloudflare regions, subprocessors, contracts and transfer safeguards.
- Set and document retention periods for account data, messages, reports, logs and backups.
- Inventory deployed analytics, cookies, pixels and third-party scripts.
- Review the final policy with a qualified privacy professional for the operator's actual jurisdictions and business model.

## 2. Terms of Service

Implemented on this branch:
- Public draft page at /terms.
- Footer link.
- Signup requires a checkbox acknowledging the Terms and Privacy Policy.
- Signup now records the accepted Terms and Privacy Policy version (`v1`) and timestamp in a private table; clients cannot create or edit consent records.
- Terms explain the 18+ eligibility rule, user responsibilities, independent member-to-member project agreements, no escrow/payment processing, no guarantee of work/payment, moderation and user-content responsibilities.

Not launch-ready until:
- Replace the legal identity placeholder; the support/legal contact is vudesk.contact@gmail.com.
- Complete governing law, jurisdiction and dispute provisions after legal review.
- Confirm any consumer, subscription or paid-feature terms before enabling paid plans.
- Ensure the product UI and marketing copy match the stated scope.

## 3. Copyright reporting

Existing implementation:
- The in-app report form already supports the reason `stolen_or_infringing_work`.
- This branch adds instructions to include the original work, reported content, links and the reporter's authority/ownership context.
- Public draft page at /copyright explains the in-app reporting route and what information a formal notice should contain.

Not launch-ready until:
- A copyright/legal contact has been added: vudesk.contact@gmail.com. Add required postal/designated-agent details where applicable.
- Establish a documented review queue, response ownership, evidence handling, repeat-infringer process, counter-notice process and legal deadlines.
- Obtain legal review for the jurisdictions the operator serves.
- Do not claim DMCA-agent registration unless actually completed.

## 4. Database and uploads

Source-level protections observed in migrations:
- RLS is enabled on core account, jobs, applications, messaging, portfolios and reporting tables; policies generally scope access to owners, participants, posters or moderators.
- DOB is held in private account data and the signup trigger rejects a self-declared DOB below 18 (migrations 0005, 0051 and 0052). This is eligibility enforcement, not independent age verification.
- Profile and portfolio media buckets are private and have owner/public-visibility policies (migrations 0014 and 0081).
- Application media is private, limited to 5 MB, restricted to JPEG/PNG/WebP/GIF and readable by the applicant and relevant job poster (migration 0018).
- Portfolio media is private, limited to 5 MB and restricted to JPEG/PNG/WebP/GIF (migration 0014).
- Profile media bucket is private (migration 0081); current application configuration has an 8 MB limit and image MIME allowlist.
- Message attachments and the obsolete message-media bucket were retired (migrations 0118 and 0119).

Remaining verification:
- Run the staging integration suite with unrelated accounts and confirm it reaches database/RLS checks; the most recent recorded run was blocked by browser-test failures.
- Test anonymous, owner, unrelated authenticated user, poster/applicant and moderator access for every table and storage bucket.
- Review every SECURITY DEFINER function, RPC grant, Edge Function, CORS allowlist and storage policy against the deployed project.
- Test malicious file contents, extension/MIME mismatches, oversized uploads, path traversal and upload cleanup.
- Verify backups and perform a restore drill.
- Do not claim a source migration review proves live database security.

## 5. Product descriptions

Updated README and public Terms draft to describe VUDesk as a job-discovery and creator-discovery platform, not a dating service, employer, recruitment agency, escrow service or payment processor. The signup copy explains the 18+ rule as adults-only eligibility for job-board account features.

Review all remaining landing-page, commission-board, pricing and promotional copy before launch. The legacy commission surfaces still exist and must not imply payment protection, guaranteed work, verified identities or guaranteed outcomes.

## Nigeria-specific privacy compliance checks

The operator appears to be operating from Nigeria, but the actual operator location and business structure must be confirmed. Before launch, obtain Nigerian privacy-law review against the Nigeria Data Protection Act 2023 and current NDPC guidance. In particular:
- Document the lawful basis for each processing purpose; do not treat a generic signup checkbox as a substitute for a lawful basis or a valid privacy notice.
- Confirm whether the operator is a data controller or processor of major importance and whether NDPC registration applies. The NDPC's current guidance includes a threshold involving processing personal data of more than 200 data subjects in six months, alongside other designation criteria; assess the actual facts and do not assume the threshold is the only route to designation.
- Confirm any applicable compliance-audit, DPO, recordkeeping and registration obligations for the operator's actual classification and scale.
- Maintain an incident-response procedure that can assess and meet the Act's breach-notification duties. Section 40(2) requires a controller to notify the Commission within 72 hours where a breach is likely to result in a risk to individuals' rights and freedoms; the exact notification and data-subject communication steps must be legally assessed for each incident.
- Document cross-border transfers and processor arrangements for Supabase, Cloudflare and any other provider, including actual regions, subprocessors and safeguards.
- Publish a working privacy-rights contact and an operational process to receive, verify, track and answer access/correction/deletion/objection requests within applicable deadlines.

Official starting points: Nigeria Data Protection Act 2023 and NDPC's Guidance Notice on registration of data controllers/processors of major importance. This checklist is not a legal classification or legal opinion.

## Build and dependency status

- CI now runs `npm audit --audit-level=high` after dependency installation.
- A committed package-lock.json is still missing. Do not switch CI to `npm ci` until a real lockfile is generated, reviewed and committed.
- Gitleaks secret scanning passed for the security branch commit; this is not a guarantee that no secret exists in external systems or unscanned history.
- A clean CI run is required before merging this branch.

## Release blockers

1. Legal operator identity and any legally required postal address are still missing; the monitored contact email is vudesk.contact@gmail.com.
2. Privacy retention schedule and processor/transfer inventory are unconfirmed.
3. Formal copyright notice and counter-notice handling is incomplete.
4. Runtime RLS/storage/Edge Function testing has not yet been completed for this branch.
5. Consent records cover new signups after migration 0121 is applied; existing accounts have no historical acceptance record and must not be backfilled as if they accepted.
6. The legal documents are still drafts; final operator identity, jurisdiction, retention and provider details must be completed before relying on them.
7. A dependency lockfile is still absent; secret scanning passed for the latest scanned commit.

These drafts are a starting point, not a guarantee against legal claims. A policy does not protect a platform if the product behaves differently from what the policy says.
