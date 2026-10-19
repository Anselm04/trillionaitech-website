(() => {
  'use strict';

  const STORAGE_KEY = 'trillionai:starter:gold:v1';
  const BADGES = [
    {name:'First Step',icon:'🚀',desc:'Complete your first module'},
    {name:'Momentum',icon:'⚡',desc:'Complete four modules'},
    {name:'Quiz Ace',icon:'🧠',desc:'Get eight module quizzes correct'},
    {name:'Launch Ready',icon:'🏆',desc:'Complete all modules and the final challenge'}
  ];

  const progressPercent = (done, total) => total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
  const xpFor = ({completedModules=0, quizCorrect=0, challengeComplete=false}={}) => completedModules * 100 + quizCorrect * 25 + (challengeComplete ? 150 : 0);
  const badgesFor = ({completedModules=0, quizCorrect=0, challengeComplete=false}={}) => {
    const out=[];
    if (completedModules >= 1) out.push('First Step');
    if (completedModules >= 4) out.push('Momentum');
    if (quizCorrect >= 8) out.push('Quiz Ace');
    if (completedModules >= 8 && challengeComplete) out.push('Launch Ready');
    return out;
  };
  const canUseVR = nav => Boolean(nav && nav.xr);

  const safeParse = raw => {
    try { return JSON.parse(raw || '{}') || {}; } catch (_) { return {}; }
  };
  const loadState = () => {
    const base = {completed:{}, quizzes:{}, notes:{}, challengeComplete:false, learnerName:''};
    try { return Object.assign(base, safeParse(localStorage.getItem(STORAGE_KEY))); } catch (_) { return base; }
  };
  const saveState = state => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function stats(state, total) {
    const completedModules = Object.values(state.completed || {}).filter(Boolean).length;
    const quizCorrect = Object.values(state.quizzes || {}).filter(Boolean).length;
    return {completedModules, quizCorrect, challengeComplete:Boolean(state.challengeComplete), xp:xpFor({completedModules,quizCorrect,challengeComplete:state.challengeComplete}), progress:progressPercent(completedModules,total)};
  }

  function moduleVisual(i, m) {
    const iconSets = [['🎯','👥','✅'],['🔎','🗣️','📊'],['🧭','⚖️','📦'],['💰','🧮','📈'],['🛡️','🏛️','✅'],['🛒','💳','📬'],['📣','📡','📏'],['🗓️','⚙️','🚀']];
    const icons = iconSets[i % iconSets.length];
    const title = esc(m.title || `Module ${i+1}`);
    const finished = esc(m.finished || 'A useful completed output');
    return `<section class="gold-visual" aria-label="Visual lesson map for ${title}">
      <div class="gold-visual-head"><div><div class="gold-visual-title">See the lesson before you build it</div><div class="gold-visual-sub">A fast visual map of what changes in this module.</div></div><span aria-hidden="true">MODULE ${i+1}</span></div>
      <div class="gold-map">
        <div class="gold-map-node"><span class="icon">${icons[0]}</span><strong>Start here</strong><small>Understand the real situation and evidence.</small></div>
        <div class="gold-map-node"><span class="icon">${icons[1]}</span><strong>Build it</strong><small>Follow the practical steps with your own business.</small></div>
        <div class="gold-map-node"><span class="icon">${icons[2]}</span><strong>Finish with proof</strong><small>${finished}</small></div>
      </div>
    </section>`;
  }

  function microShort(i, m) {
    const objective = esc(m.objective || 'Build the next practical part of your business.');
    const finished = esc(m.finished || 'Finish with evidence you can inspect.');
    return `<section class="gold-video" data-short="${i}">
      <div class="gold-video-header"><div><strong>60-second visual short</strong><div class="gold-visual-sub">A friendly animated recap you can replay anytime.</div></div><button class="gold-video-play" type="button" aria-label="Play visual short">▶</button></div>
      <div class="gold-video-stage" aria-live="polite">
        <div class="gold-video-scene active"><div><span>WHY THIS MATTERS</span><strong>${objective}</strong></div></div>
        <div class="gold-video-scene"><div><span>YOUR JOB</span><strong>Make one useful decision, then prove it with real evidence.</strong></div></div>
        <div class="gold-video-scene"><div><span>FINISH STRONG</span><strong>${finished}</strong></div></div>
      </div>
    </section>`;
  }

  function quizFor(i, m) {
    const correct = esc(m.finished || 'Finish the module output with evidence.');
    return `<section class="gold-quiz" data-quiz="${i}"><h3>Quick challenge · +25 XP</h3><p>Which result best proves you have actually completed this module?</p><div class="gold-quiz-options">
      <label class="gold-quiz-option"><input type="radio" name="gold-q-${i}" value="0"> I read the lesson and understand the idea.</label>
      <label class="gold-quiz-option"><input type="radio" name="gold-q-${i}" value="1"> ${correct}</label>
      <label class="gold-quiz-option"><input type="radio" name="gold-q-${i}" value="2"> I added extra features before testing the core result.</label>
    </div><div class="gold-quiz-feedback" role="status"></div></section>`;
  }

  function interactiveFor(i, m, state) {
    const note = esc((state.notes || {})[i] || '');
    const done = Boolean((state.completed || {})[i]);
    return `<section class="gold-interactive" data-workbook="${i}"><h3>Build it here</h3><p>${esc(m.exercise || 'Apply this lesson to your own real situation.')}</p><textarea class="gold-note" data-note="${i}" placeholder="Write your own answers, evidence, decisions and next actions here…">${note}</textarea><div class="gold-save-state">Saved automatically on this device.</div><button class="gold-complete-button ${done?'completed':''}" type="button" data-complete="${i}">${done?'✓ Module complete':'Mark module complete · +100 XP'}</button></section>`;
  }

  function hero(course) {
    return `<section class="gold-hero-upgrade"><div class="gold-hero-content"><div><div class="gold-kicker">TRILLIONAI GOLD STANDARD COURSE</div><h2>Build a real business idea without the overwhelm.</h2><p>You are not here to memorise business jargon. You are here to make one useful decision at a time, test it in the real world and finish with something you can actually launch.</p><div class="gold-journey"><div class="gold-journey-step"><b>01 · Find</b><span>A real customer problem</span><em>Evidence before assumptions.</em></div><div class="gold-journey-step"><b>02 · Shape</b><span>A clear useful offer</span><em>Small enough to test.</em></div><div class="gold-journey-step"><b>03 · Price</b><span>Economics that make sense</span><em>Know the numbers.</em></div><div class="gold-journey-step"><b>04 · Launch</b><span>A working sales path</span><em>Measure, learn, improve.</em></div></div></div><div><div class="gold-visual" style="margin:0"><div class="gold-visual-title">Your finish line</div><p>${esc(course.finishedOutput || '')}</p><div class="gold-map"><div class="gold-map-node"><span class="icon">💡</span><strong>Idea</strong><small>Make it specific.</small></div><div class="gold-map-node"><span class="icon">🧪</span><strong>Test</strong><small>Collect evidence.</small></div><div class="gold-map-node"><span class="icon">🚀</span><strong>Launch</strong><small>Ship the useful version.</small></div></div></div></div></div></section>`;
  }

  function dashboard() {
    return `<div class="gold-dashboard" role="region" aria-label="Course progress"><div class="gold-brand"><span class="gold-brand-mark">T</span><span>TrillionAI · Gold Standard</span></div><div class="gold-progress"><div class="gold-progress-track"><div class="gold-progress-fill"></div></div><div class="gold-progress-label">0% complete</div></div><div class="gold-xp"><strong>0 XP</strong></div><button class="gold-badges-button" type="button">Badges</button><button class="gold-vr-toggle" type="button">Enter VR / Immersive</button></div>`;
  }

  function badgeDrawer() {
    return `<aside class="gold-badge-drawer" aria-label="Achievements"><h3>Your achievements</h3><p class="gold-visual-sub">Small wins count. Keep building.</p><div class="gold-badge-grid">${BADGES.map(b=>`<div class="gold-badge" data-badge="${esc(b.name)}"><span>${b.icon}</span><strong>${esc(b.name)}</strong><small>${esc(b.desc)}</small></div>`).join('')}</div></aside>`;
  }

  function assistant() {
    return `<div class="gold-assistant"><button class="gold-assistant-toggle" type="button">✨ Ask Course Coach</button><div class="gold-assistant-panel"><strong>Course Coach</strong><p class="gold-visual-sub">Ask for a simpler explanation, what to do next, or where a topic appears in the course.</p><input class="gold-assistant-input" type="text" placeholder="Example: explain pricing simply"><div><button class="gold-assistant-chip" data-prompt="Explain this simply">Explain simply</button><button class="gold-assistant-chip" data-prompt="What should I do next?">What next?</button><button class="gold-assistant-chip" data-prompt="How do I know I passed?">How do I pass?</button></div><div class="gold-assistant-answer">I use the course itself to point you to the most relevant lesson and next action.</div></div></div>`;
  }

  function immersive() {
    return `<div class="gold-immersive" aria-hidden="true"><div class="gold-immersive-card"><button class="gold-immersive-close" type="button">Exit immersive</button><div><div class="gold-kicker">IMMERSIVE LEARNING MODE</div><h2>See the business as a connected system.</h2><div class="gold-immersive-orbit" aria-hidden="true"></div><p>Customer → Problem → Offer → Price → Sales Path → Evidence → Improve</p><p class="gold-visual-sub">On supported headsets, the button attempts WebXR. Everywhere else, this focus mode gives you a distraction-free spatial overview.</p></div></div></div>`;
  }

  function certificate(state, s) {
    const locked = !(s.completedModules >= 8 && state.challengeComplete);
    return `<section class="gold-certificate ${locked?'locked':''}" id="gold-certificate"><h2>${locked?'Your certificate is waiting':'You did it — certificate unlocked!'}</h2><p>${locked?'Complete all eight modules and the final launch challenge to unlock it.':'Add your name and create a printable completion certificate.'}</p><input class="gold-name" type="text" value="${esc(state.learnerName||'')}" placeholder="Your name" ${locked?'disabled':''}><button class="gold-certificate-button" type="button" ${locked?'disabled':''}>Create certificate</button></section>`;
  }

  function refresh(root, state, total) {
    const s = stats(state,total);
    const fill = root.querySelector('.gold-progress-fill');
    const label = root.querySelector('.gold-progress-label');
    const xp = root.querySelector('.gold-xp strong');
    if(fill) fill.style.width = `${s.progress}%`;
    if(label) label.textContent = `${s.progress}% complete · ${s.completedModules}/${total} modules`;
    if(xp) xp.textContent = `${s.xp} XP`;
    root.querySelectorAll('[data-badge]').forEach(el=>el.classList.toggle('earned',badgesFor(s).includes(el.dataset.badge)));
    root.querySelectorAll('[data-complete]').forEach(btn=>{
      const i=btn.dataset.complete; const done=Boolean(state.completed[i]);
      btn.classList.toggle('completed',done); btn.textContent=done?'✓ Module complete':'Mark module complete · +100 XP';
      const module=btn.closest('.course-module');
      module?.querySelectorAll('.gold-map-node').forEach(n=>n.classList.toggle('done',done));
    });
    const cert=root.querySelector('#gold-certificate');
    if(cert){const fresh=document.createElement('div');fresh.innerHTML=certificate(state,s);cert.replaceWith(fresh.firstElementChild);bindCertificate(root,state,total);}
  }

  function findCoachAnswer(course, query) {
    const q = String(query || '').trim().toLowerCase();
    if(!q) return 'Ask me about a topic in the course and I’ll point you to the best lesson.';
    if(q.includes('simple') || q.includes('five')) return 'Keep it simple: choose one specific customer, one painful problem, one useful result, then test whether real people care before adding complexity.';
    if(q.includes('next')) return 'Open the first incomplete module. Finish its evidence output, complete the quick challenge, then mark the module complete. Do not jump ahead just because a later module looks more exciting.';
    if(q.includes('pass')) return 'A module is passed when you have the evidence listed in its PASS GATE — not when you have merely read it. Use the verification test before marking it complete.';
    let best=null,bestScore=0;
    (course.modules||[]).forEach((m,i)=>{
      const hay=[m.title,m.objective,m.why,m.finished,...(m.concepts||[]),...(m.terminology||[])].join(' ').toLowerCase();
      const words=q.split(/\s+/).filter(w=>w.length>3); const score=words.filter(w=>hay.includes(w)).length;
      if(score>bestScore){bestScore=score;best={m,i};}
    });
    return best ? `Go to Module ${best.i+1}: “${best.m.title}”. Your key outcome there is: ${best.m.finished}` : 'I could not match that clearly. Try asking about customers, evidence, competitors, pricing, compliance, checkout, marketing, metrics or the 30-day launch plan.';
  }

  function bindCertificate(root,state,total){
    const name=root.querySelector('.gold-name'); const btn=root.querySelector('.gold-certificate-button');
    name?.addEventListener('input',()=>{state.learnerName=name.value;saveState(state);});
    btn?.addEventListener('click',()=>{
      const s=stats(state,total); if(s.completedModules<8||!state.challengeComplete)return;
      const learner=(name?.value||'Course Graduate').trim();
      const w=window.open('','_blank','width=900,height=650'); if(!w)return;
      w.document.write(`<!doctype html><html><head><title>TrillionAI Certificate</title><style>body{font-family:Arial,sans-serif;background:#06101f;color:#111;padding:30px}.c{background:white;border:12px solid #16234a;outline:3px solid #25f4ff;padding:70px;text-align:center;min-height:430px}h1{font-size:54px;margin:10px}.brand{letter-spacing:.18em;color:#35527b}.name{font-size:38px;border-bottom:2px solid #bbb;display:inline-block;padding:10px 40px}.course{font-size:24px;color:#16234a}.seal{font-size:50px}</style></head><body><div class="c"><div class="brand">TRILLIONAI TECH</div><h1>Certificate of Completion</h1><p>This certifies that</p><div class="name">${esc(learner)}</div><p>completed the Gold Standard course</p><div class="course">AI Business Starter Kit</div><p>and completed the practical launch-readiness challenge.</p><div class="seal">🏆</div><p>${new Date().toLocaleDateString()}</p><button onclick="window.print()">Print / Save PDF</button></div></body></html>`);w.document.close();
    });
  }

  async function tryWebXR(overlay) {
    const nav = window.navigator || navigator;
    if(!canUseVR(nav) || !nav.xr.isSessionSupported) return false;
    try {
      const supported = await nav.xr.isSessionSupported('immersive-vr');
      if(!supported) return false;
      const session = await nav.xr.requestSession('immersive-vr', {optionalFeatures:['local-floor']});
      overlay.classList.add('open'); overlay.setAttribute('aria-hidden','false');
      session.addEventListener('end',()=>{overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true');},{once:true});
      overlay.querySelector('.gold-immersive-close')?.addEventListener('click',()=>session.end(),{once:true});
      return true;
    } catch (_) { return false; }
  }

  function enhance() {
    const root=document.getElementById('course-root'); const course=window.TRILLIONAI_COURSE;
    if(!root||!course||root.dataset.goldEnhanced==='1') return;
    root.dataset.goldEnhanced='1';
    const state=loadState(); const modules=course.modules||[];
    root.insertAdjacentHTML('afterbegin',dashboard()+hero(course)+badgeDrawer());
    document.body.insertAdjacentHTML('beforeend',assistant()+immersive());
    const moduleEls=[...root.querySelectorAll('.course-module')];
    moduleEls.forEach((el,i)=>{
      const m=modules[i]||{};
      const heading=el.querySelector('.module-heading');
      heading?.insertAdjacentHTML('afterend',moduleVisual(i,m)+microShort(i,m));
      el.insertAdjacentHTML('beforeend',interactiveFor(i,m,state)+quizFor(i,m));
    });
    const finalProject=[...root.querySelectorAll('.book-section')].find(s=>/Final real project/i.test(s.querySelector('h2')?.textContent||''));
    if(finalProject){finalProject.insertAdjacentHTML('beforeend','<section class="gold-interactive"><h3>Final launch challenge · +150 XP</h3><p>Complete the real final project and acceptance test, then confirm only when you have the evidence.</p><button class="gold-complete-button" type="button" data-final-challenge>Complete final challenge</button></section>');}
    root.insertAdjacentHTML('beforeend',certificate(state,stats(state,modules.length)));

    root.addEventListener('input',e=>{const i=e.target?.dataset?.note;if(i!==undefined){state.notes[i]=e.target.value;saveState(state);const status=e.target.parentElement?.querySelector('.gold-save-state');if(status){status.textContent='Saved ✓';setTimeout(()=>status.textContent='Saved automatically on this device.',900);}}});
    root.addEventListener('click',e=>{
      const complete=e.target.closest?.('[data-complete]');
      if(complete){const i=complete.dataset.complete;state.completed[i]=!state.completed[i];saveState(state);refresh(root,state,modules.length);return;}
      const play=e.target.closest?.('.gold-video-play');
      if(play){const wrap=play.closest('.gold-video');const stage=wrap.querySelector('.gold-video-stage');const scenes=[...wrap.querySelectorAll('.gold-video-scene')];stage.classList.add('active');let idx=0;scenes.forEach((s,j)=>s.classList.toggle('active',j===0));const timer=setInterval(()=>{idx++;if(idx>=scenes.length){clearInterval(timer);return;}scenes.forEach((s,j)=>s.classList.toggle('active',j===idx));},2200);return;}
      const option=e.target.closest?.('.gold-quiz-option');
      if(option){const quiz=option.closest('.gold-quiz');const i=quiz.dataset.quiz;const input=option.querySelector('input');input.checked=true;const good=input.value==='1';const feedback=quiz.querySelector('.gold-quiz-feedback');feedback.className=`gold-quiz-feedback ${good?'good':'try'}`;feedback.textContent=good?'Correct — that is evidence of completion. +25 XP':'Not yet. Reading or adding extras is not proof. Choose the result that creates inspectable evidence.';if(good){state.quizzes[i]=true;saveState(state);refresh(root,state,modules.length);}return;}
      const final=e.target.closest?.('[data-final-challenge]');
      if(final){state.challengeComplete=!state.challengeComplete;final.classList.toggle('completed',state.challengeComplete);final.textContent=state.challengeComplete?'✓ Final challenge complete':'Complete final challenge';saveState(state);refresh(root,state,modules.length);return;}
    });

    const badgesBtn=root.querySelector('.gold-badges-button'), drawer=root.querySelector('.gold-badge-drawer');
    badgesBtn?.addEventListener('click',()=>drawer?.classList.toggle('open'));
    const assistToggle=document.querySelector('.gold-assistant-toggle'),assistPanel=document.querySelector('.gold-assistant-panel'),assistInput=document.querySelector('.gold-assistant-input'),assistAnswer=document.querySelector('.gold-assistant-answer');
    assistToggle?.addEventListener('click',()=>assistPanel?.classList.toggle('open'));
    const answer=()=>{if(assistAnswer)assistAnswer.textContent=findCoachAnswer(course,assistInput?.value||'');};
    assistInput?.addEventListener('keydown',e=>{if(e.key==='Enter')answer();});
    document.querySelectorAll('.gold-assistant-chip').forEach(ch=>ch.addEventListener('click',()=>{if(assistInput)assistInput.value=ch.dataset.prompt||'';answer();}));
    const overlay=document.querySelector('.gold-immersive'),vr=root.querySelector('.gold-vr-toggle');
    vr?.addEventListener('click',async()=>{if(await tryWebXR(overlay))return;overlay?.classList.add('open');overlay?.setAttribute('aria-hidden','false');});
    overlay?.querySelector('.gold-immersive-close')?.addEventListener('click',()=>{overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true');});
    bindCertificate(root,state,modules.length);refresh(root,state,modules.length);
  }

  window.TrillionGoldCourse={progressPercent,xpFor,badgesFor,canUseVR,loadState,saveState,enhance};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>setTimeout(enhance,0),{once:true}); else setTimeout(enhance,0);
})();
