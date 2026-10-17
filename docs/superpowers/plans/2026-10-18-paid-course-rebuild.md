# Paid Course Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the thin paid-course pages with genuinely instructional, beginner-to-expert, printable course books across all eight TrillionAI Tech paid products.

**Architecture:** Keep the existing protected URLs and course data. Add a course-specific depth layer consumed by a shared workbook enhancer, so each current module gains a full explanation, instructor demonstration, guided practice, independent practice, model answers, misconceptions and expert notes without duplicating the delivery shell. Extend print styling so the customer can print/save the entire course as a normal multi-page book. Strengthen CI to verify the depth layer exists for every module before release.

**Tech Stack:** Static HTML, JavaScript, CSS, GitHub Actions/Node validation.

**Spec:** `courses/COURSE_QUALITY_STANDARD.md`

## Global Constraints
- Preserve all eight existing protected delivery URLs.
- Preserve current prices and Stripe/payment wiring.
- Zero assumed knowledge: explain important vocabulary before requiring it.
- Teach from plain-language/child-simple through beginner, practical and expert levels.
- Every module must include worked demonstration, guided practice, independent practice, answer/checking guidance and observable pass evidence.
- Printing must produce a genuine multi-page A4 course/workbook; no long-container `break-inside: avoid` rules.
- Do not guarantee revenue, sales, virality, profit or other external outcomes.
- Keep time-sensitive claims sourced and dated.

## Review Focus
- A first-time learner can follow a module without searching basic vocabulary elsewhere.
- Advanced readers receive trade-offs, diagnostics, edge cases and failure modes rather than beginner-only copy.
- Practice tasks produce concrete artefacts and include model/checking guidance.
- The enhancer maps exactly one depth lesson to every course module and fails loudly if a module is missing.
- Print CSS allows long lesson text to flow across pages while intentionally page-breaking major sections.

---

### Task 1: Shared deep-learning renderer
**Files:**
- Create: `courses/course-workbook-enhancer.js`
- Create: `courses/course-book-print.css`

**Interfaces:**
- Consumes: `window.TRILLIONAI_COURSE`, `window.TRILLIONAI_DEPTH`, rendered `.course-module` elements.
- Produces: module deep-dive lessons and print-safe course-book sections.

- [ ] Add validation that depth module count equals course module count.
- [ ] Render beginner explanation, practical model, expert notes, instructor demonstration, guided practice, independent practice, answer guide and misconceptions for every module.
- [ ] Add a course-level learning outcomes page and learner self-assessment.
- [ ] Add A4 print rules with intentional module/major-section page breaks and normal internal flow.
- [ ] Verify syntax with `node --check`.

### Task 2: Eight course-specific depth packs
**Files:**
- Create: `courses/depth/starter-depth.js`
- Create: `courses/depth/content-planner-depth.js`
- Create: `courses/depth/offer-pricing-depth.js`
- Create: `courses/depth/automation-audit-depth.js`
- Create: `courses/depth/digital-launch-depth.js`
- Create: `courses/depth/90day-growth-depth.js`
- Create: `courses/depth/prompt-systems-depth.js`
- Create: `courses/depth/bundle-depth.js`

**Interfaces:**
- Produces: `window.TRILLIONAI_DEPTH` with one substantive entry for each module.

- [ ] Write measurable course-level learning outcomes.
- [ ] Write every module's beginner explanation and plain analogy.
- [ ] Add practical and expert detail with real failure modes/trade-offs.
- [ ] Add a complete instructor demonstration with concrete values/decisions.
- [ ] Add guided and independent exercises plus model answer/check rubric.
- [ ] Add misconceptions and corrective explanations.
- [ ] Verify all depth files parse with Node VM.

### Task 3: Customer delivery wiring
**Files:**
- Modify: all eight `downloads/r/*.html` paid delivery pages.

**Interfaces:**
- Loads the matching depth pack, existing course renderer, workbook enhancer and print stylesheet.

- [ ] Add matching depth pack script to each protected page.
- [ ] Add `course-book-print.css`.
- [ ] Add `course-workbook-enhancer.js` after the renderer.
- [ ] Preserve `noindex,nofollow`, prices, protected paths and existing specialist-course links.

### Task 4: Release QA
**Files:**
- Modify: `.github/workflows/validate-paid-courses.yml`
- Modify: `courses/COURSE_COMPLETION_LEDGER.md`

**Interfaces:**
- CI loads each base course and depth pack and validates module alignment and minimum educational substance.

- [ ] Fail if any course has fewer depth entries than modules.
- [ ] Fail if any depth entry lacks simple/beginner/practical/expert teaching, demonstration, guided practice, independent practice, answers and misconceptions.
- [ ] Fail if customer pages omit the matching depth pack/enhancer/print CSS.
- [ ] Keep ledger IN REBUILD until CI and customer-facing print review are actually complete.
- [ ] Run/inspect CI; do not merge while substantive validation is red.
