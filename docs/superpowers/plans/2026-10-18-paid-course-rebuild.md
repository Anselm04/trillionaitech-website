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
- [x] Add validation that depth module count equals course module count.
- [x] Render beginner explanation, practical model, expert notes, instructor demonstration, guided practice, independent practice, answer guide and misconceptions for every module.
- [x] Add a course-level learning outcomes page and learner self-assessment.
- [x] Add A4 print rules with intentional module/major-section page breaks and normal internal flow.
- [ ] Verify syntax with executable `node --check` (GitHub runner currently fails before executing; independent runner still required).

### Task 2: Eight course-specific depth packs
- [x] Write measurable course-level learning outcomes.
- [x] Write every module's beginner explanation and plain analogy.
- [x] Add practical and expert detail with real failure modes/trade-offs.
- [x] Add a complete instructor demonstration with concrete values/decisions.
- [x] Add guided and independent exercises plus model answer/check rubric.
- [x] Add misconceptions and corrective explanations.
- [ ] Verify all depth files parse with Node VM (runner unavailable; executable verification pending).

### Task 3: Customer delivery wiring
- [x] Add matching depth pack script to each protected page.
- [x] Add `course-book-print.css`.
- [x] Add `course-workbook-enhancer.js` after the renderer.
- [x] Preserve `noindex,nofollow`, prices, protected paths and existing specialist-course links.

### Task 4: Release QA
- [x] Fail if any course has fewer depth entries than modules.
- [x] Fail if any depth entry lacks simple/beginner/practical/expert teaching, demonstration, guided practice, independent practice, answers and misconceptions.
- [x] Fail if customer pages omit the matching depth pack/enhancer/print CSS.
- [x] Keep ledger IN REBUILD until CI and customer-facing print review are actually complete.
- [ ] Run/inspect executable validation; do not merge while substantive validation is unproven. GitHub Actions currently fails before runner startup, and Vercel preview-project creation is denied (403).
