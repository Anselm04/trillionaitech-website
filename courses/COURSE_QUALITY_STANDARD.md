# TrillionAI Tech paid-course quality standard

This standard replaces the previous "structured course page" threshold. A product is not release-ready merely because it has modules, steps, checklists, or a print button.

## Research basis

The rebuild follows established online-course design principles reflected in Quality Matters, Coursera, Udemy, LinkedIn Learning and evidence on worked examples/scaffolding:

- Define specific, measurable learning objectives and align teaching, activities and assessment to them.
- Give clear learner instructions and explain why activities exist.
- Use worked examples before expecting independent performance.
- Move from full demonstration to guided practice to independent practice.
- Include a meaningful practice activity in every section/module.
- Supply the worksheet, template, example, source material or other resource needed to perform each activity.
- Include knowledge checks and a way for learners to judge whether their answer/work is acceptable.
- Use a real project to prove end-to-end competence.
- State prerequisites, tools, costs, limitations and current-source dependencies before learners encounter them.
- Make course materials accessible and usable offline/printed where the product promises printable content.

Research references used for this standard (checked 18 October 2026):
- Quality Matters — Ten Things to Look for When Purchasing Online/Blended Courses
- Quality Matters — Eight Ways to Clean Up Your Courses
- Coursera — Building skills through online learning: data-driven best practices
- Coursera — Commitment to Learning / alignment of objectives, assessment and instructional material
- Udemy — Understanding Curriculum Items for Your Course
- Udemy — Course material basics / practice activity per section
- Udemy — Outline your course / backward design
- LinkedIn Learning — course navigation, chapter quizzes and exercise files
- Education Endowment Foundation — worked examples, fading, alternation, mistakes and explanation

## Required teaching depth

Every important new term or concept must be taught in layers.

1. **Explain it to a five-year-old** — one concrete sentence with ordinary words and no unexplained jargon.
2. **Beginner explanation** — what it is, why it exists, where the learner sees it and what it affects.
3. **Practical working explanation** — how the learner uses it in the actual workflow, with inputs, actions and outputs.
4. **Expert detail** — edge cases, trade-offs, failure modes, measurement/technical nuance and when the simple rule stops being enough.
5. **Concrete example** — a realistic example with actual values/decisions where possible.
6. **Do not confuse it with** — identify at least one adjacent concept that beginners commonly mix up.

A term being present in a glossary is not enough if a lesson depends on it. The explanation must appear where the learner first needs it.

## Required lesson sequence

Every substantive lesson must contain:

1. Why this lesson exists
2. What the learner will be able to do
3. Prerequisite knowledge
4. New terms and concepts taught at the required depth
5. Instructor demonstration / complete worked example
6. Guided practice (partially scaffolded)
7. Independent practical exercise
8. Expected output or completed example
9. Knowledge check
10. Answer/checking guide
11. Common wrong answers/mistakes and why they are wrong
12. Troubleshooting
13. Security/privacy/compliance implications where applicable
14. Cost implications where applicable
15. PASS gate based on observable evidence
16. What to save for the final project

## Beginner-to-expert rule

Zero knowledge is assumed. A learner must never be told to "set up a webhook", "calculate contribution", "create a CTA", "configure an API", "build a funnel", "use a CRM", or similar unless the course first explains what that thing is, why it exists, what it looks like, the exact inputs/outputs, and a safe worked example.

Advanced readers must also receive useful depth: assumptions, edge cases, limitations, trade-offs, diagnostics, architecture/measurement implications, and criteria for choosing alternatives.

## Practice and assessment rule

Every module must include at least one practical activity. Reading a checklist is not an activity.

Activities must specify:
- task
- supplied inputs/resources
- exact output to produce
- worked example or model answer
- checking method
- pass/fail criteria
- what to do if it fails

Every course must include:
- module knowledge checks
- answer/checking guidance
- one complete worked case study that develops across the course
- one independent final project
- one end-to-end acceptance test

## Printable course-book rule

Every paid course must print/save to PDF as a genuine multi-page course book.

Required print structure:
- cover page
- course promise and limitations
- who it is/is not for
- prerequisites/tools/costs
- how to use the course
- table of contents
- foundations/glossary as needed
- each module starts on a new page
- lesson text may flow across pages normally
- exercises and worksheets get writing space
- worked examples and answer guides are retained
- final project and acceptance test
- complete glossary
- references and verification date

Do **not** use CSS that tries to keep an entire long module on one page. Avoid blank/clipped pages caused by `break-inside: avoid` on large containers.

## Value-for-money release gate

Before sale/re-release, a reviewer must be able to answer YES to all of these:

- Could a complete beginner follow this without Googling the basic vocabulary the course itself relies on?
- Does every module teach rather than merely instruct?
- Is there a complete worked example before independent work?
- Does every module contain meaningful practice?
- Can the learner verify their own work?
- Are advanced caveats and failure modes present?
- Are all tools and costs disclosed before use?
- Are time-sensitive claims sourced and dated?
- Does the final project prove the advertised controllable outcome?
- Does the printed PDF look like a course book/workbook rather than a one-page web dump?
- Would the delivered substance reasonably match what the sales page says the buyer receives?

Until all answers are YES, the product is not marked COMPLETE.