(() => {
  'use strict';
  const c = window.TRILLIONAI_COURSE;
  const root = document.getElementById('course-root');
  if (!c || !root) return;

  const esc = (v='') => String(v).replace(/[&<>\"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[ch]));
  const arr = v => Array.isArray(v) ? v : (v ? [v] : []);
  const list = (items, cls='') => `<ul class="${cls}">${arr(items).map(x=>`<li>${x}</li>`).join('')}</ul>`;
  const ol = items => `<ol>${arr(items).map(x=>`<li>${x}</li>`).join('')}</ol>`;
  const section = (title, body) => body && arr(body).length ? `<section class="course-sub"><h3>${title}</h3>${Array.isArray(body)?list(body):`<p>${body}</p>`}</section>` : '';
  const table = (headers, rows) => `<div class="table-wrap"><table class="simple-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  document.title = `${c.name} — TrillionAI Tech Course`;
  const modules = c.modules || [];
  root.innerHTML = `
    <article class="course-shell">
      <header class="course-hero">
        <p class="eyebrow">PURCHASE COMPLETE · FULL EDUCATIONAL COURSE</p>
        <h1>${c.name}</h1>
        <p class="course-promise">${c.promise}</p>
        <div class="course-meta"><span>${c.price}</span><span>${c.level || 'Beginner'}</span><span>Verified ${c.verifiedDate}</span><span>${modules.length} modules</span></div>
        <div class="callout"><strong>Controllable outcome:</strong> ${c.finishedOutput}</div>
        <div class="callout warning"><strong>Important limitation:</strong> ${c.limitations}</div>
        <div class="print-actions"><button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button><a class="btn btn-secondary" href="/">Return to TrillionAI Tech</a></div>
      </header>

      <section><h2>Who this is for</h2>${list(c.forWho)}</section>
      <section><h2>Who this is not for</h2>${list(c.notFor)}</section>
      <section><h2>Prerequisites</h2>${list(c.prerequisites)}</section>
      <section><h2>Complete tool and cost list</h2>${table(['Tool / resource','Required?','Cost model','Why it is used'], c.tools.map(t=>[t.name,t.required,t.cost,t.why]))}</section>
      <section><h2>System / process map</h2><pre class="architecture">${esc(c.architecture)}</pre><p>${c.architectureExplanation}</p></section>
      <section><h2>Table of contents</h2><ol class="toc">${modules.map((m,i)=>`<li><a href="#module-${i+1}">${i+1}. ${m.title}</a></li>`).join('')}</ol></section>

      ${modules.map((m,i)=>`
        <section class="course-module" id="module-${i+1}">
          <p class="module-number">MODULE ${i+1}</p><h2>${m.title}</h2>
          <div class="module-grid">
            <div><strong>Objective</strong><p>${m.objective}</p></div>
            <div><strong>You will have</strong><p>${m.finished}</p></div>
          </div>
          ${section('Why this matters', m.why)}
          ${section('Concept explanation', m.concepts)}
          ${section('Terminology', m.terminology)}
          ${section('Prerequisites for this module', m.prerequisites)}
          ${section('Tools required', m.tools)}
          <section class="course-sub"><h3>Build — exact steps</h3>${ol(m.steps)}</section>
          ${m.example ? `<section class="course-sub example"><h3>Complete worked example</h3><p>${m.example}</p></section>` : ''}
          ${m.exercise ? `<section class="course-sub"><h3>Your exercise</h3><p>${m.exercise}</p></section>` : ''}
          ${section('Expected result', m.expected)}
          <section class="course-sub verify"><h3>Verification test</h3><p>${m.verification}</p></section>
          <section class="course-sub"><h3>PASS GATE — do not continue until</h3>${list(m.pass, 'checklist')}</section>
          ${section('Failure criteria', m.fail)}
          ${section('Common mistakes', m.mistakes)}
          ${m.troubleshooting?.length ? `<section class="course-sub"><h3>Troubleshooting</h3>${table(['Symptom','Likely cause','How to check','Fix / retest'],m.troubleshooting.map(x=>[x.symptom,x.cause,x.check,x.fix]))}</section>`:''}
          ${section('Security / privacy', m.security)}
          ${section('Cost considerations', m.costs)}
          ${section('Alternatives', m.alternatives)}
          <section class="course-sub"><h3>Completion checklist</h3>${list(m.checklist || m.pass, 'checklist')}</section>
          <p class="next-step"><strong>Next:</strong> ${m.next}</p>
        </section>`).join('')}

      <section><h2>Complete worked example</h2><p>${c.workedExample.intro}</p>${ol(c.workedExample.steps)}<div class="callout"><strong>Example result:</strong> ${c.workedExample.result}</div></section>
      <section><h2>Tools, calculators and worksheets</h2>${c.resources.map(r=>`<div class="resource"><h3>${r.name}</h3><p><strong>Purpose:</strong> ${r.purpose}</p><p><strong>Use it when:</strong> ${r.when}</p><p><strong>Instructions:</strong> ${r.instructions}</p><p><strong>Completed example:</strong> ${r.example}</p><p><strong>Blank version:</strong> ${r.blank}</p><p><strong>Interpretation:</strong> ${r.interpretation}</p></div>`).join('')}</section>
      <section><h2>AI workflows</h2>${c.ai.map(a=>`<div class="resource"><h3>${a.name}</h3><p><strong>Purpose:</strong> ${a.purpose}</p><p><strong>Inputs:</strong> ${a.inputs}</p><pre class="prompt">${esc(a.prompt)}</pre><p><strong>Expected output:</strong> ${a.output}</p><p><strong>Check it:</strong> ${a.check}</p><p><strong>What could be wrong:</strong> ${a.risks}</p><p><strong>Must verify:</strong> ${a.verify}</p><p><strong>If poor:</strong> ${a.repair}</p></div>`).join('')}</section>
      <section><h2>Common failure library</h2>${table(['Symptom','Likely cause','How to check','Fix','Retest'],c.failures.map(f=>[f.symptom,f.cause,f.check,f.fix,f.retest]))}</section>
      <section><h2>Final real project</h2><p>${c.finalProject.description}</p>${list(c.finalProject.deliverables,'checklist')}<div class="callout"><strong>Final pass condition:</strong> ${c.finalProject.pass}</div></section>
      <section><h2>End-to-end acceptance test</h2>${ol(c.acceptance)}</section>
      <section><h2>Customer completion checklist</h2>${list(c.completion,'checklist')}</section>
      <section><h2>Next 30 / 60 / 90 days</h2>${table(['Period','Focus','Required evidence'],c.plan.map(p=>[p.period,p.focus,p.evidence]))}</section>
      <section><h2>References and verification sources</h2><p>These sources were checked on ${c.verifiedDate}. Re-check current pricing, interfaces and law before relying on time-sensitive details.</p><ul>${c.references.map(r=>`<li><a href="${r.url}" target="_blank" rel="noopener">${r.name}</a> — ${r.use}</li>`).join('')}</ul></section>
      <section><h2>Final limitations and dependencies</h2>${list(c.dependencies)}<p class="download-note">Personal-use licence. Do not resell or publicly redistribute this course. Support: <a href="mailto:support@trillionaitech.com">support@trillionaitech.com</a>.</p></section>
    </article>`;
})();