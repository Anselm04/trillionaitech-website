# TrillionAI Tech paid course rebuild — release notes

Date: 18 October 2026
Branch: `fix/rebuild-paid-courses-as-real-workbooks`
PR: #5

## Why this rebuild exists

Manual review of the previous customer-facing courses showed that they were structurally complete but educationally too thin. They named concepts and gave instructions without consistently teaching a first-time learner what those concepts meant, demonstrating the skill, providing enough practice, or offering a reliable way to self-check the result.

## Rebuild delivered on this branch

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

## Commercial and system boundaries preserved

- Existing catalogue prices are unchanged.
- Existing protected delivery URLs are unchanged.
- No Stripe payment URL or Make commerce workflow was intentionally changed.
- No course guarantees revenue, profit, reach, virality or sales.

## Verification status

The implementation is built but not yet labelled complete in the completion ledger. GitHub Actions currently fails before allocating/executing a runner, returning no workflow steps. A separate Vercel QA preview could not be created because the connected Vercel account returned a 403 project-creation permission error. Final customer-render / executable verification is therefore still required before production merge.

## Branch hygiene

A temporary QA placeholder file was accidentally created while switching connector actions and was removed immediately on the same QA branch. It was never present on `main` or the production site. The final PR changed-file list contains only the intended 26 course, QA and protected-delivery files.
