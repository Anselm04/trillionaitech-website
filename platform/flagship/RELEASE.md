# TrillionAI Tech website qualification

Use the exact revision being considered for release. The GitHub Flutter site,
the unpublished Studio draft and the published HighLevel preview are separate
builds. Record a version and URL for each. A GitHub merge changes neither
HighLevel surface.

## Reproduce the checks

Use the pinned environment and commands in
[flagship-qualification.yml](../../.github/workflows/flagship-qualification.yml).
That workflow checks out the pull request and repeats the qualification
after merge on a clean checkout of main. For a local preview, follow
[PREVIEW.md](PREVIEW.md). Tests require disposable data, never a production
connection. Store the run link, commit, totals and any skips with the review.

| Required result | Where to reproduce | What still requires independent evidence |
| --- | --- | --- |
| All nine cards open the right product and stage. Nothing is for sale. | browser/qualify.mjs at 390, 768 and 1440 px, app/test/parity_test.dart, app/test/availability_copy_test.dart | Compare the approved branding and stage labels to the final publication candidate. |
| Navigation, direct URLs, history, search and empty results recover. | browser/qualify.mjs, tests/flagship-direct-links.test.mjs, app/test/search_navigation_test.dart, app/test/header_skip_test.dart and app/test/routes_test.dart | Check keyboard and screen reader navigation on target devices. |
| English and Spanish persist. Legal drafts and missing content are understandable. | app/test/locale_choice_test.dart, visitor_information_test.dart and browser/qualify.mjs | Review translations and privacy wording. The broader Studio language menu has not been reproduced in Flutter. |
| Each service and stage yields a local plan, which can be edited, copied or reset. | app/test/consultation_steps_test.dart, consultation_test.dart and the Chrome planning journey | This guide does not verify live AI, scheduling, quoting or automated follow-up. |
| A mobile visitor can review a prefilled Spanish brief, cancel and return with no email or consent retained. The saved text matches the edited brief after trimming. | browser/enquiry.mjs --consultation and the independent database checks in the Flutter job | Test receipts remain queued locally. |
| Reply consent is required. Product and service marketing have distinct subjects. Updates are optional and off by default. | browser/enquiry.mjs in the default, --service, --consultation and --timeout modes, app/test/enquiry_subject_test.dart and tests/flagship-enquiry-subjects.test.mjs and tests/flagship-consent-keys.test.mjs | Check the exact consent fields in the isolated destination. An opt-in test must not add a real subscriber. |
| Double activation, timeouts, lost replies, conflicting replays and database restarts preserve the receipt. | app/test/enquiry_network_test.dart, enquiry_retry_test.dart, all four Chrome intake runs and server/qualify-postgres.sh | A recorded receipt means the database accepted the enquiry. It does not prove a provider received it. |
| Failures retry safely. Concurrent workers cannot overwrite a newer result. | outbox/test/integration.test.ts, outbox/test/record-receipt.test.ts and outbox/test/pre-dispatch.test.ts | Verify real provider idempotence and recovery in the isolated location. |
| One CRM record and one internal alert exist for each independent enquiry. | Follow [the two-case procedure](outbox/README.md#checking-two-isolated-enquiries) and run outbox/src/check-run.ts. | Blocked until the isolated location and test inbox are available. A local fixture is never an external pass. |
| Preview pages request no indexing or crawling. Titles, descriptions and document language follow the route. | browser/preflight.mjs, browser/qualify.mjs, browser/preview.test.mjs, tests/flagship-direct-links.test.mjs, server/revalidation.test.ts and app/test/document_metadata_test.dart | Verify the final host's page URLs and crawlable HTML separately. Hash navigation and a client-side title do not prove search indexing. |

## Release boundaries

For the current storefront, see the [domain rehearsal and rollback plan](DOMAIN.md).

Keep the public warning while delivery remains unverified. Confirm what the
published server actually does only through a separately authorized, isolated
copy. Do not test its public submission path with visitor data. Verify every
promise about sending, booking, prices and availability against the release
candidate. Preserve closed checkout and crawler protections until separately
approved. Production integration, publication, DNS and payment changes are
independent decisions. Passing isolated tests authorizes none of them.

## Consultation agent and appointment checks

The on-page project planner remains separate. The **Talk to Our AI** dialog
uses a locally trained English and Spanish classifier and reviewed answers.
Run the [private calendar procedure](PREVIEW.md#try-the-ai-consultant-and-a-private-test-calendar).
The isolated calendar and Maildir support synthetic data only.

| Outcome | Reproduction | Release evidence still needed |
| --- | --- | --- |
| Product and service answers, a follow-up, booking intent, refusal and human help | server/consultant.test.ts and app/test/ai_consultant_test.dart | Review response accuracy and escalations against real customer needs. |
| Time selection, explicit consent, contention for the final slot, storage across restart and unchanged retries | server/calendar.test.ts and server/consultation.test.ts | Confirm owner-approved availability and conflicts on the intended calendar. |
| One private confirmation with a test calendar file and one internal notice for the same reference | server/confirmation.test.ts and browser/consultation.test.mjs | Independently read the approved external test calendar and inbox. No real invitations or customer sends. |

When automatic delivery is disabled, check the direct email handoff at all
three browser sizes. The Chrome check in `browser/qualify.mjs` captures
recipient-only links before a mail handler can start. It rejects write
requests. Neither a matching address nor a forwarding rule proves delivery.
The visitor chooses the message and sends it in their own email app.

Run the full compiled browser qualification in addition to the individual
tests. Keep delivery disabled until independent HighLevel evidence and
separate activation approval are recorded. Test bookings are never live appointments.

### Local model qualification

Run the [CPU and Chrome checks](PREVIEW.md#test-local-ai-suggestions)
with the pinned SmolLM2 weights. The local-planner job must generate three
verified suggestions through HTTP and preserve five unrelated answers.
The Flutter job must also show a suggestion before a private test booking,
deliver two matching local confirmations and export the same calendar UID.
Keep the default model-off checks. Verify previous purchase support, changes
to an existing appointment, declined bookings and customer scheduling
software requests with server/consultant.test.ts. The generated suggestion
cannot send, opt in, change consent or reserve a slot. Any claim of live
availability still requires verification on the intended host and calendar.
