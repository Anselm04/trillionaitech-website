(() => {
  'use strict';

  const c = window.TRILLIONAI_COURSE;
  const root = document.getElementById('course-root');
  if (!c || !root) return;

  const esc = (v='') => String(v).replace(/[&<>\"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[ch]));
  const arr = v => Array.isArray(v) ? v : (v ? [v] : []);
  const list = (items, cls='') => `<ul class="${cls}">${arr(items).map(x=>`<li>${x}</li>`).join('')}</ul>`;
  const ol = items => `<ol>${arr(items).map(x=>`<li>${x}</li>`).join('')}</ol>`;
  const section = (title, body, cls='') => body && arr(body).length ? `<section class="course-sub ${cls}"><h3>${title}</h3>${Array.isArray(body)?list(body):`<p>${body}</p>`}</section>` : '';
  const table = (headers, rows) => `<div class="table-wrap"><table class="simple-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const normalize = (s='') => s.toLowerCase().replace(/\([^)]*\)/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const termName = (line='') => line.split(/\s+[—-]\s+/)[0].trim();
  const termDefinition = (line='') => line.split(/\s+[—-]\s+/).slice(1).join(' — ').trim();

  async function loadGlossary() {
    try {
      const response = await fetch('/courses/course-glossary.json?v=20261018', { cache: 'no-store' });
      if (!response.ok) return {};
      return await response.json();
    } catch (_) {
      return {};
    }
  }

  function glossaryMatch(glossary, rawTerm) {
    const key = normalize(rawTerm);
    if (glossary[key]) return glossary[key];
    const aliases = {
      'minimum useful product':'mvp',
      'minimum viable product':'mvp',
      'multi factor authentication':'mfa',
      'goods and services tax':'gst',
      'new zealand business number':'nzbn',
      'call to action':'cta',
      'click through rate':'ctr',
      'standard operating procedure':'sop',
      'application programming interface':'api',
      'customer relationship management':'crm'
    };
    return glossary[aliases[key]] || null;
  }

  function teachingCard(line, glossary) {
    const name = termName(line);
    const basic = termDefinition(line);
    const g = glossaryMatch(glossary, name);
    if (!g) {
      return `<article class="term-card"><h4>${esc(name)}</h4><div class="term-level"><strong>Plain meaning</strong><p>${esc(basic || line)}</p></div><div class="term-level"><strong>Beginner check</strong><p>Explain this term back in your own words and identify where it appears in the workflow for this module. If you cannot do that yet, do not move on.</p></div></article>`;
    }
    return `<article class="term-card">
      <h4>${esc(name)}</h4>
      <div class="term-level level-simple"><strong>Explain it like I’m five</strong><p>${esc(g.simple)}</p></div>
      <div class="term-level"><strong>Beginner explanation</strong><p>${esc(g.beginner)}</p></div>
      <div class="term-level"><strong>How you use it in real work</strong><p>${esc(g.practical)}</p></div>
      <div class="term-level"><strong>Expert detail</strong><p>${esc(g.expert)}</p></div>
      <div class="term-example"><strong>Concrete example</strong><p>${esc(g.example)}</p></div>
      <div class="term-warning"><strong>Do not confuse it with…</strong><p>${esc(g.confuse)}</p></div>
    </article>`;
  }

  function terminologyLesson(terms, glossary) {
    if (!arr(terms).length) return '';
    return `<section class="course-sub terminology-lesson"><h3>Teach the terminology — from first-timer to expert</h3><p class="teaching-note">Do not memorise the label only. Read each layer, then explain the idea aloud in your own words before continuing.</p><div class="term-grid">${arr(terms).map(t=>teachingCard(t, glossary)).join('')}</div></section>`;
  }

  function guidedPractice(m) {
    const terms = arr(m.terminology).map(termName);
    return `<section class="course-sub guided-practice">
      <h3>Guided practice — do this with the lesson beside you</h3>
      <ol>
        <li>Copy the module’s worked example into your notes and label which part of the example demonstrates each important concept${terms.length ? `: ${terms.map(esc).join(', ')}` : ''}.</li>
        <li>Change one important detail in the example to match your own situation. Write down what changes and what stays the same.</li>
        <li>Complete the first half of the exercise while referring back to the steps. Mark any step you cannot explain in your own words.</li>
        <li>Check your work against the Expected Result and PASS Gate before attempting the independent exercise.</li>
      </ol>
    </section>`;
  }

  function independentPractice(m) {
    return `<section class="course-sub independent-practice"><h3>Independent practice — close the example and prove you can do it</h3><p>${m.exercise || 'Repeat the module task using your own real situation without copying the worked example.'}</p><div class="worksheet-space"><strong>Your work / notes</strong><div class="writing-lines"></div></div></section>`;
  }

  function knowledgeCheck(m, i) {
    const terms = arr(m.terminology).map(termName);
    const q = [];
    if (terms[0]) q.push(`Without looking back, explain “${esc(terms[0])}” in ordinary language and give one example from your own situation.`);
    if (terms[1]) q.push(`What is the practical difference between “${esc(terms[1])}” and the nearest idea it could be confused with?`);
    q.push(`What is the single most important output you must have at the end of Module ${i+1}?`);
    q.push('Name one failure criterion for this module and explain how you would detect it before moving on.');
    q.push('What evidence proves you passed this module rather than merely reading it?');
    return `<section class="course-sub knowledge-check"><h3>Knowledge check</h3><ol>${q.map(x=>`<li>${x}<div class="answer-lines"></div></li>`).join('')}</ol><div class="answer-guide"><strong>Checking guide:</strong><p>Your answer should agree with the terminology teaching, Expected Result, Failure Criteria and PASS Gate above. A correct answer is specific enough that another person could inspect your evidence and reach the same conclusion.</p></div></section>`;
  }

  function usedGlossary(modules, glossary) {
    const names = [];
    modules.forEach(m => arr(m.terminology).forEach(t => {
      const n = termName(t);
      if (!names.some(x => normalize(x) === normalize(n))) names.push(n);
    }));
    return names.map(n => ({name:n, data:glossaryMatch(glossary,n)})).filter(x=>x.data);
  }

  async function render() {
    const glossary = await loadGlossary();
    document.title = `${c.name} — TrillionAI Tech Course`;
    const modules = c.modules || [];
    const glossaryUsed = usedGlossary(modules, glossary);

    root.innerHTML = `
      <article class="course-shell">
        <header class="course-cover">
          <p class="eyebrow">TRILLIONAI TECH · COMPLETE PRINTABLE COURSE</p>
          <h1>${c.name}</h1>
          <p class="course-promise">${c.promise}</p>
          <div class="course-meta"><span>${c.price}</span><span>${c.level || 'Beginner'}</span><span>Verified ${c.verifiedDate}</span><span>${modules.length} modules</span></div>
          <div class="callout"><strong>What you can control and build:</strong> ${c.finishedOutput}</div>
          <div class="callout warning"><strong>What this course cannot guarantee:</strong> ${c.limitations}</div>
          <div class="print-actions"><button class="btn btn-primary" onclick="window.print()">Print / Save full course as PDF</button><a class="btn btn-secondary" href="/">Return to TrillionAI Tech</a></div>
        </header>

        <section class="front-matter"><h2>How to use this course</h2>
          <p>This is designed as a course book and workbook, not a checklist. Complete it in order. When a new term appears, learn the plain-language explanation first, then the beginner, practical and expert layers. Study the worked example before doing guided practice. Then complete the independent exercise without copying the example. Do not continue until the PASS Gate is supported by evidence.</p>
          <div class="learning-path"><strong>LEARN → WATCH THE EXAMPLE → GUIDED PRACTICE → INDEPENDENT PRACTICE → CHECK → PASS GATE → CONTINUE</strong></div>
        </section>

        <section><h2>Who this is for</h2>${list(c.forWho)}</section>
        <section><h2>Who this is not for</h2>${list(c.notFor)}</section>
        <section><h2>Prerequisites</h2>${list(c.prerequisites)}</section>
        <section><h2>Complete tool and cost list</h2>${table(['Tool / resource','Required?','Cost model','Why it is used'], c.tools.map(t=>[t.name,t.required,t.cost,t.why]))}</section>
        <section><h2>System / process map</h2><pre class="architecture">${esc(c.architecture)}</pre><p>${c.architectureExplanation}</p></section>
        <section class="toc-page"><h2>Table of contents</h2><ol class="toc">${modules.map((m,i)=>`<li><a href="#module-${i+1}">${i+1}. ${m.title}</a></li>`).join('')}</ol><li class="toc-extra">Complete worked example</li><li class="toc-extra">Tools, calculators and worksheets</li><li class="toc-extra">AI workflows</li><li class="toc-extra">Final project and acceptance test</li><li class="toc-extra">Glossary and references</li></section>

        ${modules.map((m,i)=>`
          <section class="course-module" id="module-${i+1}">
            <div class="module-heading"><p class="module-number">MODULE ${i+1}</p><h2>${m.title}</h2></div>
            <div class="module-grid">
              <div><strong>What you will learn to do</strong><p>${m.objective}</p></div>
              <div><strong>Evidence you must finish with</strong><p>${m.finished}</p></div>
            </div>
            ${section('Why this matters', m.why, 'lesson-text')}
            ${section('Concept lesson', m.concepts, 'lesson-text')}
            ${terminologyLesson(m.terminology, glossary)}
            ${section('What you need before starting', m.prerequisites)}
            ${section('Tools required', m.tools)}
            <section class="course-sub build-steps"><h3>Instructor walkthrough — exact build steps</h3><p class="teaching-note">Do not race through these. For every step, be able to answer: What am I doing? Why am I doing it? What evidence should exist when I am finished?</p>${ol(m.steps)}</section>
            ${m.example ? `<section class="course-sub example"><h3>Complete worked example — study this before practising</h3><p>${m.example}</p><div class="think-aloud"><strong>Think-aloud prompt:</strong> Explain why each decision in the example makes sense. If you cannot explain a decision, return to the concept and terminology sections before continuing.</div></section>` : ''}
            ${guidedPractice(m)}
            ${independentPractice(m)}
            ${section('Expected result — what good work looks like', m.expected)}
            <section class="course-sub verify"><h3>Verification test</h3><p>${m.verification}</p></section>
            ${knowledgeCheck(m,i)}
            <section class="course-sub"><h3>PASS GATE — do not continue until</h3>${list(m.pass, 'checklist')}</section>
            ${section('Failure criteria — signs you are not ready to continue', m.fail)}
            ${section('Common mistakes and traps', m.mistakes)}
            ${m.troubleshooting?.length ? `<section class="course-sub"><h3>Troubleshooting</h3>${table(['Symptom','Likely cause','How to check','Fix / retest'],m.troubleshooting.map(x=>[x.symptom,x.cause,x.check,x.fix]))}</section>`:''}
            ${section('Security / privacy', m.security)}
            ${section('Cost considerations', m.costs)}
            ${section('Alternatives and when to use them', m.alternatives)}
            <section class="course-sub"><h3>Module completion checklist</h3>${list(m.checklist || m.pass, 'checklist')}</section>
            <section class="save-for-project"><strong>Save this work:</strong> Keep the evidence, worksheet and decisions from this module. You will need them in the final project.</section>
            <p class="next-step"><strong>Next:</strong> ${m.next}</p>
          </section>`).join('')}

        <section class="book-section"><h2>Complete worked example</h2><p>${c.workedExample.intro}</p>${ol(c.workedExample.steps)}<div class="callout"><strong>Example result:</strong> ${c.workedExample.result}</div></section>
        <section class="book-section"><h2>Tools, calculators and worksheets</h2>${c.resources.map(r=>`<div class="resource"><h3>${r.name}</h3><p><strong>Purpose:</strong> ${r.purpose}</p><p><strong>Use it when:</strong> ${r.when}</p><p><strong>Instructions:</strong> ${r.instructions}</p><p><strong>Completed example:</strong> ${r.example}</p><p><strong>Blank version:</strong> ${r.blank}</p><p><strong>How to interpret your result:</strong> ${r.interpretation}</p><div class="worksheet-space"><strong>Your version</strong><div class="writing-lines tall"></div></div></div>`).join('')}</section>
        <section class="book-section"><h2>AI workflows</h2>${c.ai.map(a=>`<div class="resource"><h3>${a.name}</h3><p><strong>Purpose:</strong> ${a.purpose}</p><p><strong>Inputs:</strong> ${a.inputs}</p><pre class="prompt">${esc(a.prompt)}</pre><p><strong>Expected output:</strong> ${a.output}</p><p><strong>Check it:</strong> ${a.check}</p><p><strong>What could be wrong:</strong> ${a.risks}</p><p><strong>Must verify:</strong> ${a.verify}</p><p><strong>If poor:</strong> ${a.repair}</p></div>`).join('')}</section>
        <section class="book-section"><h2>Common failure library</h2>${table(['Symptom','Likely cause','How to check','Fix','Retest'],c.failures.map(f=>[f.symptom,f.cause,f.check,f.fix,f.retest]))}</section>
        <section class="book-section"><h2>Final real project</h2><p>${c.finalProject.description}</p>${list(c.finalProject.deliverables,'checklist')}<div class="callout"><strong>Final pass condition:</strong> ${c.finalProject.pass}</div><div class="worksheet-space"><strong>Final-project evidence / reviewer notes</strong><div class="writing-lines tall"></div></div></section>
        <section class="book-section"><h2>End-to-end acceptance test</h2>${ol(c.acceptance)}</section>
        <section class="book-section"><h2>Customer completion checklist</h2>${list(c.completion,'checklist')}</section>
        <section class="book-section"><h2>Next 30 / 60 / 90 days</h2>${table(['Period','Focus','Required evidence'],c.plan.map(p=>[p.period,p.focus,p.evidence]))}</section>

        ${glossaryUsed.length ? `<section class="book-section glossary-appendix"><h2>Course glossary — beginner to expert</h2><p>These are the important terms used in this course. The glossary repeats the teaching layers so the printed PDF remains useful as a reference after completion.</p>${glossaryUsed.map(x=>teachingCard(`${x.name} —`, glossary)).join('')}</section>` : ''}

        <section class="book-section"><h2>References and verification sources</h2><p>These sources were checked on ${c.verifiedDate}. Re-check current pricing, interfaces and law before relying on time-sensitive details.</p><ul>${c.references.map(r=>`<li><a href="${r.url}" target="_blank" rel="noopener">${r.name}</a> — ${r.use}</li>`).join('')}</ul></section>
        <section class="book-section"><h2>Final limitations and dependencies</h2>${list(c.dependencies)}<p class="download-note">Personal-use licence. Do not resell or publicly redistribute this course. Support: <a href="mailto:support@trillionaitech.com">support@trillionaitech.com</a>.</p></section>
      </article>`;
  }

  render();
})();