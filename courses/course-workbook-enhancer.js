(() => {
  'use strict';

  const course = window.TRILLIONAI_COURSE;
  const depth = window.TRILLIONAI_DEPTH;
  if (!course || !depth) return;

  const esc = (value='') => String(value).replace(/[&<>\"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[ch]));
  const arr = value => Array.isArray(value) ? value : (value ? [value] : []);
  const list = (items, cls='') => `<ul class="${cls}">${arr(items).map(item => `<li>${item}</li>`).join('')}</ul>`;
  const ol = items => `<ol>${arr(items).map(item => `<li>${item}</li>`).join('')}</ol>`;

  function validate() {
    if (!Array.isArray(course.modules) || !Array.isArray(depth.modules)) {
      throw new Error('Course workbook depth data is missing modules.');
    }
    if (course.modules.length !== depth.modules.length) {
      throw new Error(`Course workbook depth mismatch: ${course.modules.length} course modules but ${depth.modules.length} depth modules.`);
    }
    depth.modules.forEach((module, index) => {
      const required = ['simple','beginner','practical','expert','demonstration','guidedPractice','independentPractice','answerGuide','misconceptions'];
      required.forEach(key => {
        if (module[key] == null || (Array.isArray(module[key]) && module[key].length === 0)) {
          throw new Error(`Depth module ${index + 1} is missing ${key}.`);
        }
      });
    });
  }

  function demonstrate(demo) {
    return `<section class="deep-card demonstration"><h3>Instructor demonstration — watch the whole skill once</h3>
      <p><strong>Scenario:</strong> ${demo.scenario}</p>
      ${demo.startingPoint ? `<p><strong>Starting point:</strong> ${demo.startingPoint}</p>` : ''}
      ${ol(demo.steps)}
      <p><strong>Finished result:</strong> ${demo.result}</p>
      <p><strong>Why this works:</strong> ${demo.why}</p>
    </section>`;
  }

  function guided(g) {
    return `<section class="deep-card guided"><h3>Guided practice — do it with support</h3>
      <p><strong>Your task:</strong> ${g.task}</p>
      <p><strong>Use these inputs/resources:</strong> ${g.inputs}</p>
      ${ol(g.steps)}
      <p><strong>Your finished output should contain:</strong> ${g.output}</p>
      <p><strong>Check before continuing:</strong> ${g.check}</p>
      <div class="workbook-writing"><strong>Your notes / working</strong><div class="writing-lines tall"></div></div>
    </section>`;
  }

  function independent(p) {
    return `<section class="deep-card independent"><h3>Independent practice — prove you can do it without copying</h3>
      <p><strong>Task:</strong> ${p.task}</p>
      <p><strong>Deliverable:</strong> ${p.output}</p>
      <p><strong>Pass standard:</strong> ${p.pass}</p>
      <p><strong>If you fail the check:</strong> ${p.repair}</p>
      <div class="workbook-writing"><strong>Your independent work</strong><div class="writing-lines extra-tall"></div></div>
    </section>`;
  }

  function answers(items) {
    return `<section class="deep-card answer-key"><h3>Model answer / checking guide</h3>${arr(items).map((item, i) => `
      <div class="answer-item"><h4>Check ${i + 1}</h4><p><strong>Good answer:</strong> ${item.answer}</p><p><strong>Why:</strong> ${item.why}</p>${item.redFlag ? `<p><strong>Red flag:</strong> ${item.redFlag}</p>` : ''}</div>`).join('')}</section>`;
  }

  function deepModule(m, d, index) {
    return `<div class="deep-learning-block">
      <section class="deep-card concept-ladder"><h3>Understand this module from first-timer to expert</h3>
        <div class="depth-level simple"><h4>Explain it like I’m five</h4><p>${d.simple}</p></div>
        <div class="depth-level"><h4>Beginner explanation</h4>${arr(d.beginner).map(x=>`<p>${x}</p>`).join('')}</div>
        <div class="depth-level"><h4>How this works in real life</h4>${arr(d.practical).map(x=>`<p>${x}</p>`).join('')}</div>
        <div class="depth-level expert"><h4>Expert detail, trade-offs and edge cases</h4>${list(d.expert)}</div>
      </section>
      ${demonstrate(d.demonstration)}
      ${guided(d.guidedPractice)}
      ${independent(d.independentPractice)}
      ${answers(d.answerGuide)}
      <section class="deep-card misconceptions"><h3>Common misunderstandings — and the correction</h3>${arr(d.misconceptions).map(x=>`<div class="misconception"><p><strong>Wrong idea:</strong> ${x.wrong}</p><p><strong>Correct understanding:</strong> ${x.correct}</p></div>`).join('')}</section>
      ${d.expertChecklist ? `<section class="deep-card"><h3>Expert-quality review checklist</h3>${list(d.expertChecklist,'checklist')}</section>` : ''}
    </div>`;
  }

  function courseOutcomes() {
    const outcomes = arr(depth.learningOutcomes);
    if (!outcomes.length) return '';
    return `<section class="book-section course-outcomes"><h2>What you will be able to do by the end</h2><p>These are practical outcomes. You should be able to demonstrate them, not merely recognise the terminology.</p>${list(outcomes,'checklist')}<h3>Before you begin — rate yourself</h3><p>For each outcome write 0 = never done it, 1 = need help, 2 = can do it alone, 3 = can explain/diagnose it for someone else.</p><div class="writing-lines tall"></div></section>`;
  }

  function finalSelfReview() {
    const outcomes = arr(depth.learningOutcomes);
    if (!outcomes.length) return '';
    return `<section class="book-section final-self-review"><h2>Final self-assessment</h2><p>Repeat the same 0–3 rating you completed at the start. Any outcome below 2 is a signal to revisit the relevant module before treating the course as complete.</p>${list(outcomes,'checklist')}<div class="writing-lines tall"></div></section>`;
  }

  function enhance() {
    validate();
    const shell = document.querySelector('.course-shell');
    const modules = document.querySelectorAll('.course-module');
    if (!shell || modules.length !== course.modules.length) return false;

    if (!document.querySelector('.course-outcomes')) {
      const toc = document.querySelector('.toc-page') || document.querySelector('.toc')?.closest('section');
      if (toc) toc.insertAdjacentHTML('beforebegin', courseOutcomes());
    }

    modules.forEach((element, index) => {
      if (element.querySelector('.deep-learning-block')) return;
      const firstConcept = element.querySelector('.terminology-lesson') || element.querySelector('.build-steps') || element.querySelector('.course-sub');
      const html = deepModule(course.modules[index], depth.modules[index], index);
      if (firstConcept) firstConcept.insertAdjacentHTML('afterend', html);
      else element.insertAdjacentHTML('beforeend', html);
    });

    if (!document.querySelector('.final-self-review')) {
      const references = [...document.querySelectorAll('.book-section, .course-shell > section')].find(s => /references/i.test(s.querySelector('h2')?.textContent || ''));
      if (references) references.insertAdjacentHTML('beforebegin', finalSelfReview());
      else shell.insertAdjacentHTML('beforeend', finalSelfReview());
    }

    document.documentElement.classList.add('course-workbook-ready');
    return true;
  }

  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    try {
      if (enhance() || attempts > 80) clearInterval(timer);
    } catch (error) {
      clearInterval(timer);
      console.error(error);
      const root = document.getElementById('course-root');
      if (root) root.insertAdjacentHTML('afterbegin', `<div class="callout warning"><strong>Course build error:</strong> ${esc(error.message)} Please contact support@trillionaitech.com.</div>`);
    }
  }, 50);
})();
