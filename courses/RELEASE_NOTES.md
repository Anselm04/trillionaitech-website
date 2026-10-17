# TrillionAI Tech paid course rebuild — release notes

Date: 18 October 2026
Branch: `fix/rebuild-paid-courses-as-real-workbooks`
PR: #5

## Why this rebuild exists

Manual review of the previous customer-facing courses showed that they were structurally complete but educationally too thin. They named concepts and gave instructions without consistently teaching a first-time learner what those concepts meant, demonstrating the skill, providing enough practice, or offering a reliable way to self-check the result.

## Rebuild delivered

- A new paid-course quality standard based on measurable learning objectives, alignment, worked examples, practice and assessment.
- Course-specific teaching depth for all eight paid products.
- Every module receives:
  - Explain-it-like-I’m-five/plain-language teaching
  - beginner teaching
  - practical real-world explanation
  - expert trade-offs/edge cases
  - instructor demonstration
  - guided practice
  - independent practice
  - model/checking guide
  - misconception corrections
- Expanded layered glossary for shared technical/business vocabulary.
- Shared workbook enhancer that inserts course-specific teaching and learner writing space into the real customer pages.
- A4 multi-page print stylesheet designed for full course-book printing / Save as PDF.
- All eight existing protected customer URLs preserved and wired to the corresponding depth pack.
- The flagship NZ$69 bundle remains an integration course and preserves links to all seven specialist courses.
- Stronger validation rules that check substantive teaching depth rather than only field/module presence.

## Commercial and delivery boundaries

- Existing catalogue prices are unchanged.
- Existing protected delivery URLs are unchanged.
- No course is delivered as a ZIP or compressed archive to customers.
- Customer delivery is intended to be directly readable in the browser, with normal print / Save as PDF support.
- No course guarantees revenue, profit, reach, virality or sales.

## Verification and approval

The corrective release gate is complete. Structural depth validation passed for all eight courses and 65 modules. Browser render and print QA passed for all eight products. Mobile customer views passed at 390px with no non-scrollable overflow. Readable PDF review copies were sent individually for inspection, and on 18 October 2026 the owner gave the explicit decision: **YES — okay to market**.

PR #5 was then merged to `main`.

## Production release

The live Cloudflare Worker has been updated with a production course-delivery layer while retaining the prior live Worker as `trillion-ai-tech-website-course-backup` for rollback safety. The course-delivery layer preserves the existing protected customer URLs and delegates all unrelated site traffic to the unchanged backup Worker.

The previous Cloudflare Git build connection points to an obsolete/disconnected repository and remains unsuitable as the source of truth; production release is therefore not relying on that stale Git connection.
