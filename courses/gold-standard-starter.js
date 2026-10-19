(() => {
  'use strict';

  const STORAGE_KEY = 'trillionai:starter:gold:v2';
  const MIN_WORKBOOK_CHARS = 80;
  const MIN_FINAL_CHARS = 160;

  const QUIZZES = [
    [
      {q:'Which customer definition is strongest for an early test?',a:1,o:['Everyone who wants to save time','Self-employed residential tradespeople who prepare quotes after hours','Small businesses in New Zealand']},
      {q:'What should a problem statement still explain if your product name is removed?',a:2,o:['Your planned technology stack','Your brand story','Who has the problem, what goes wrong, and the wanted outcome']},
      {q:'What is a buying trigger?',a:0,o:['An event that makes the problem urgent enough to act on','A social-media like','A feature in your product']}
    ],
    [
      {q:'Which evidence is usually stronger?',a:2,o:['A friend saying “great idea”','A poll asking whether people might buy','A target customer describing what they did last time the problem occurred']},
      {q:'Why separate observations from assumptions?',a:1,o:['To make the spreadsheet longer','So guesses do not get mistaken for evidence','So you can avoid speaking with customers']},
      {q:'Which question is least leading?',a:0,o:['Tell me about the last time this problem happened','Would you buy my solution for $49?','Don’t you think this would save you time?']}
    ],
    [
      {q:'Which can be a real competitor?',a:2,o:['Only a company selling the same software','Only a paid product','A spreadsheet, manual process, agency, free tool, or doing nothing']},
      {q:'What is the goal of a minimum useful offer?',a:0,o:['Deliver one meaningful outcome with the least unnecessary scope','Include as many bonuses as possible','Match every competitor feature']},
      {q:'What should an offer specification include?',a:1,o:['Only benefits','Inclusions, exclusions, delivery method, and support boundary','Only your logo and price']}
    ],
    [
      {q:'Contribution per sale equals:',a:1,o:['Fixed costs minus price','Selling price minus variable cost per sale','Revenue minus tax only']},
      {q:'A break-even calculation proves:',a:2,o:['Exactly how many customers will buy','Guaranteed profit','How many units would cover fixed costs under the stated assumptions']},
      {q:'Why test several prices?',a:0,o:['To compare economics and market response instead of guessing once','To hide the real price','To avoid calculating costs']}
    ],
    [
      {q:'For legal or tax rules, the course should:',a:2,o:['Let AI make the final decision','Use social posts as the authority','Use current official sources and escalate unresolved questions']},
      {q:'Why map the personal information you collect?',a:0,o:['To understand why you collect it, where it goes, and who can access it','To collect more data','To publish customer details']},
      {q:'What is safest for important accounts?',a:1,o:['Reuse one password','Use MFA and secure recovery codes','Share login details with collaborators']}
    ],
    [
      {q:'What proves the sales path works operationally?',a:1,o:['A pretty homepage','A successful test payment followed by the promised delivery','A large visitor count']},
      {q:'Who should handle card details?',a:2,o:['Your own spreadsheet','Your browser local storage','A secure payment provider such as Stripe']},
      {q:'What should happen after a successful purchase?',a:0,o:['The buyer receives the promised access or product','The buyer searches the site for a hidden link','Nothing until manual support replies']}
    ],
    [
      {q:'A useful launch metric should help you:',a:2,o:['Collect vanity numbers only','Prove future income','Decide what to keep, change, test, or stop']},
      {q:'What is a better early launch goal than “go viral”?',a:0,o:['Collect enough qualified behaviour and feedback to make the next decision','Maximise impressions at any cost','Post on every platform every day']},
      {q:'Why record objections?',a:1,o:['To argue with prospects','To find repeated friction in the offer, proof, price, or explanation','To remove all pricing']}
    ],
    [
      {q:'The purpose of a 30-day plan is to:',a:1,o:['Predict the exact future','Turn the launch into a repeatable sequence of actions, measurements, and decisions','Avoid talking to customers']},
      {q:'When evidence contradicts your original idea, you should:',a:2,o:['Ignore it','Add more features immediately','Update the hypothesis and decide whether to revise, continue, or stop']},
      {q:'What is the strongest final proof of learning?',a:0,o:['A completed real project that passes the acceptance test','Reading every page once','A certificate without completed work']}
    ]
  ];

  const BADGES = [
    {name:'First Step',icon:'🚀',desc:'Pass your first module'},
    {name:'Evidence Builder',icon:'🔎',desc:'Pass four modules'},
    {name:'Quiz Ace',icon:'🧠',desc:'Answer at least 20 knowledge-check questions correctly'},
    {name:'Launch Ready',icon:'🏆',desc:'Pass every module and complete the final project evidence'}
  ];

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const progressPercent = (done,total) => total > 0 ? Math.max(0,Math.min(100,Math.round((done/total)*100))) : 0;
  const safeParse = raw => { try { return JSON.parse(raw || '{}') || {}; } catch (_) { return {}; } };
  const blankState = () => ({completed:{},quizAnswers:{},quizScores:{},notes:{},finalEvidence:'',challengeComplete:false,learnerName:''});
  const loadState = () => { try { return Object.assign(blankState(),safeParse(localStorage.getItem(STORAGE_KEY))); } catch (_) { return blankState(); } };
  const saveState = state => { try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); } catch (_) {} };

  function quizCorrectCount(state){ return Object.values(state.quizScores||{}).reduce((sum,n)=>sum+(Number(n)||0),0); }
  function stats(state,total){
    const completedModules=Object.values(state.completed||{}).filter(Boolean).length;
    const quizCorrect=quizCorrectCount(state);
    const challengeComplete=Boolean(state.challengeComplete);
    return {completedModules,quizCorrect,challengeComplete,progress:progressPercent(completedModules,total),xp:completedModules*100+quizCorrect*10+(challengeComplete?200:0)};
  }
  function badgesFor({completedModules=0,quizCorrect=0,challengeComplete=false}={}){
    const out=[];
    if(completedModules>=1)out.push('First Step');
    if(completedModules>=4)out.push('Evidence Builder');
    if(quizCorrect>=20)out.push('Quiz Ace');
    if(completedModules>=8&&challengeComplete)out.push('Launch Ready');
    return out;
  }

  function dashboard(){return `<div class="gold-dashboard" role="region" aria-label="Course progress"><div class="gold-brand"><span class="gold-brand-mark">T</span><span>TrillionAI · Gold Standard</span></div><div class="gold-progress"><div class="gold-progress-track"><div class="gold-progress-fill"></div></div><div class="gold-progress-label">0% complete</div></div><div class="gold-xp"><strong>0 XP</strong></div><button class="gold-badges-button" type="button">Achievements</button></div>`;}
  function badgeDrawer(){return `<aside class="gold-badge-drawer" aria-label="Achievements"><h3>Your achievements</h3><p class="gold-visual-sub">Earned from completed work, not just page views.</p><div class="gold-badge-grid">${BADGES.map(b=>`<div class="gold-badge" data-badge="${esc(b.name)}"><span>${b.icon}</span><strong>${esc(b.name)}</strong><small>${esc(b.desc)}</small></div>`).join('')}</div></aside>`;}
  function hero(course){return `<section class="gold-hero-upgrade"><div class="gold-hero-content"><div><div class="gold-kicker">TRILLIONAI GOLD STANDARD COURSE</div><h2>Turn your idea into a business offer you can actually test.</h2><p>Work through one decision at a time. Build the evidence, calculate the economics, create the sales path and finish with a real 30-day market test.</p><div class="gold-journey"><div class="gold-journey-step"><b>01 · Find</b><span>A real customer problem</span><em>Evidence before assumptions.</em></div><div class="gold-journey-step"><b>02 · Shape</b><span>A clear useful offer</span><em>Small enough to test.</em></div><div class="gold-journey-step"><b>03 · Price</b><span>Economics that make sense</span><em>Know the numbers.</em></div><div class="gold-journey-step"><b>04 · Launch</b><span>A working sales path</span><em>Measure, learn, improve.</em></div></div></div><div><div class="gold-visual" style="margin:0"><div class="gold-visual-title">Your finish line</div><p>${esc(course.finishedOutput||'')}</p><div class="gold-map"><div class="gold-map-node"><span class="icon">💡</span><strong>Idea</strong><small>Make it specific.</small></div><div class="gold-map-node"><span class="icon">🧪</span><strong>Test</strong><small>Collect evidence.</small></div><div class="gold-map-node"><span class="icon">🚀</span><strong>Launch</strong><small>Ship the useful version.</small></div></div></div></div></div></section>`;}
  function moduleVisual(i,m){const icons=[['🎯','👥','✅'],['🔎','🗣️','📊'],['🧭','⚖️','📦'],['💰','🧮','📈'],['🛡️','🏛️','✅'],['🛒','💳','📬'],['📣','📡','📏'],['🗓️','⚙️','🚀']][i%8];return `<section class="gold-visual" aria-label="Visual lesson map"><div class="gold-visual-head"><div><div class="gold-visual-title">See the lesson before you build it</div><div class="gold-visual-sub">A quick visual map of the work in this module.</div></div><span>MODULE ${i+1}</span></div><div class="gold-map"><div class="gold-map-node"><span class="icon">${icons[0]}</span><strong>Understand</strong><small>Start with the real situation and evidence.</small></div><div class="gold-map-node"><span class="icon">${icons[1]}</span><strong>Build</strong><small>Apply the lesson to your own business.</small></div><div class="gold-map-node"><span class="icon">${icons[2]}</span><strong>Prove</strong><small>${esc(m.finished||'Create inspectable evidence.')}</small></div></div></section>`;}
  function visualRecap(i,m){return `<section class="gold-video" data-recap="${i}"><div class="gold-video-header"><div><strong>Visual recap · no audio</strong><div class="gold-visual-sub">Replay the three-step lesson summary anytime.</div></div><button class="gold-video-play" type="button" aria-label="Play visual recap">▶</button></div><div class="gold-video-stage" aria-live="polite"><div class="gold-video-scene active"><div><span>WHY IT MATTERS</span><strong>${esc(m.objective||'Build the next practical part of your business.')}</strong></div></div><div class="gold-video-scene"><div><span>DO THE WORK</span><strong>${esc(m.exercise||'Apply the lesson to your own situation.')}</strong></div></div><div class="gold-video-scene"><div><span>PROVE IT</span><strong>${esc(m.finished||'Finish with evidence you can inspect.')}</strong></div></div></div></section>`;}

  function quizFor(i,state){
    const questions=QUIZZES[i]||[];
    const answers=(state.quizAnswers||{})[i]||{};
    return `<section class="gold-quiz" data-quiz="${i}"><h3>Knowledge check · pass 2 of 3</h3><p>Choose the best answer for each question. You can change answers and retry.</p>${questions.map((q,qi)=>`<fieldset class="gold-question" data-question="${qi}"><legend>${qi+1}. ${esc(q.q)}</legend>${q.o.map((o,oi)=>`<label class="gold-quiz-option"><input type="radio" name="gold-q-${i}-${qi}" value="${oi}" ${String(answers[qi])===String(oi)?'checked':''}> ${esc(o)}</label>`).join('')}</fieldset>`).join('')}<button class="gold-quiz-submit" type="button">Check my answers</button><div class="gold-quiz-feedback" role="status"></div></section>`;
  }
  function interactiveFor(i,m,state){const note=esc((state.notes||{})[i]||'');return `<section class="gold-interactive" data-workbook="${i}"><h3>Build it here</h3><p>${esc(m.exercise||'Apply this lesson to your own situation.')}</p><textarea class="gold-note" data-note="${i}" placeholder="Write your evidence, decisions and completed output here…">${note}</textarea><div class="gold-save-state">Saved automatically on this device.</div><div class="gold-pass-message">To pass: write at least ${MIN_WORKBOOK_CHARS} characters of real work and score at least 2/3 in the knowledge check.</div><button class="gold-complete-button" type="button" data-complete="${i}">Check module completion</button></section>`;}
  function finalChallenge(state){return `<section class="gold-interactive gold-final-challenge"><h3>Final project evidence · +200 XP</h3><p>Complete the course final project and acceptance test. Summarise the evidence you produced, what worked, what failed, and your go / revise / stop decision.</p><textarea class="gold-final-evidence" placeholder="Write your final-project evidence here…">${esc(state.finalEvidence||'')}</textarea><div class="gold-pass-message">Minimum ${MIN_FINAL_CHARS} characters, and all eight modules must already be passed.</div><button class="gold-complete-button" type="button" data-final-challenge>Verify final project</button><div class="gold-final-feedback" role="status"></div></section>`;}
  function certificate(state,s,total){const locked=!(s.completedModules>=total&&state.challengeComplete);return `<section class="gold-certificate ${locked?'locked':''}" id="gold-certificate"><h2>${locked?'Certificate locked':'Certificate unlocked'}</h2><p>${locked?'Pass every module and verify the final project evidence first.':'Enter your name to create your printable completion certificate.'}</p><input class="gold-name" type="text" value="${esc(state.learnerName||'')}" placeholder="Your name" ${locked?'disabled':''}><button class="gold-certificate-button" type="button" ${locked?'disabled':''}>Create certificate</button></section>`;}

  function moduleCanPass(state,i){const note=String((state.notes||{})[i]||'').trim();const score=Number((state.quizScores||{})[i]||0);return note.length>=MIN_WORKBOOK_CHARS&&score>=2;}
  function refresh(root,state,total){
    const s=stats(state,total);
    root.querySelector('.gold-progress-fill')?.style.setProperty('width',`${s.progress}%`);
    const label=root.querySelector('.gold-progress-label'); if(label)label.textContent=`${s.progress}% complete · ${s.completedModules}/${total} modules`;
    const xp=root.querySelector('.gold-xp strong'); if(xp)xp.textContent=`${s.xp} XP`;
    root.querySelectorAll('[data-badge]').forEach(el=>el.classList.toggle('earned',badgesFor(s).includes(el.dataset.badge)));
    root.querySelectorAll('[data-complete]').forEach(btn=>{const i=btn.dataset.complete;const done=Boolean(state.completed[i]);btn.classList.toggle('completed',done);btn.textContent=done?'✓ Module passed':'Check module completion';});
    const current=root.querySelector('#gold-certificate');if(current){const temp=document.createElement('div');temp.innerHTML=certificate(state,s,total);current.replaceWith(temp.firstElementChild);bindCertificate(root,state,total);}
  }
  function scoreQuiz(state,i,quiz){
    const qs=QUIZZES[i]||[];const answers={};let score=0;
    qs.forEach((q,qi)=>{const checked=quiz.querySelector(`input[name="gold-q-${i}-${qi}"]:checked`);if(checked){answers[qi]=Number(checked.value);if(Number(checked.value)===q.a)score++;}});
    state.quizAnswers[i]=answers;state.quizScores[i]=score;saveState(state);const fb=quiz.querySelector('.gold-quiz-feedback');if(fb){fb.className=`gold-quiz-feedback ${score>=2?'good':'try'}`;fb.textContent=score>=2?`${score}/3 correct — knowledge check passed.`:`${score}/3 correct — review the lesson and retry. You need 2/3.`;}return score;
  }
  function bindCertificate(root,state,total){
    const name=root.querySelector('.gold-name');const btn=root.querySelector('.gold-certificate-button');
    name?.addEventListener('input',()=>{state.learnerName=name.value;saveState(state);});
    btn?.addEventListener('click',()=>{const s=stats(state,total);if(s.completedModules<total||!state.challengeComplete)return;const learner=(name?.value||'Course Graduate').trim();const w=window.open('','_blank','width=900,height=650');if(!w)return;w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>TrillionAI Certificate</title><style>body{font-family:Arial,sans-serif;background:#06101f;color:#111;padding:30px}.c{background:white;border:12px solid #16234a;outline:3px solid #25f4ff;padding:70px;text-align:center;min-height:430px}h1{font-size:52px}.brand{letter-spacing:.18em;color:#35527b}.name{font-size:38px;border-bottom:2px solid #bbb;display:inline-block;padding:10px 40px}.course{font-size:24px;color:#16234a}.seal{font-size:50px}</style></head><body><div class="c"><div class="brand">TRILLIONAI TECH</div><h1>Certificate of Completion</h1><p>This certifies that</p><div class="name">${esc(learner)}</div><p>completed the practical requirements for</p><div class="course">AI Business Starter Kit</div><p>including all module pass gates and the final project evidence check.</p><div class="seal">🏆</div><p>${new Date().toLocaleDateString()}</p><button onclick="window.print()">Print / Save PDF</button></div></body></html>`);w.document.close();});
  }

  function enhance(){
    const root=document.getElementById('course-root');const course=window.TRILLIONAI_COURSE;if(!root||!course||root.dataset.goldEnhanced==='1')return;root.dataset.goldEnhanced='1';
    const state=loadState();const modules=course.modules||[];
    root.insertAdjacentHTML('afterbegin',dashboard()+hero(course)+badgeDrawer());
    [...root.querySelectorAll('.course-module')].forEach((el,i)=>{const m=modules[i]||{};el.querySelector('.module-heading')?.insertAdjacentHTML('afterend',moduleVisual(i,m)+visualRecap(i,m));el.insertAdjacentHTML('beforeend',interactiveFor(i,m,state)+quizFor(i,state));});
    const finalProject=[...root.querySelectorAll('.book-section')].find(s=>/Final real project/i.test(s.querySelector('h2')?.textContent||''));if(finalProject)finalProject.insertAdjacentHTML('beforeend',finalChallenge(state));
    root.insertAdjacentHTML('beforeend',certificate(state,stats(state,modules.length),modules.length));

    root.addEventListener('input',e=>{const i=e.target?.dataset?.note;if(i!==undefined){state.notes[i]=e.target.value;saveState(state);const status=e.target.parentElement?.querySelector('.gold-save-state');if(status){status.textContent='Saved ✓';setTimeout(()=>status.textContent='Saved automatically on this device.',900);}}if(e.target?.classList?.contains('gold-final-evidence')){state.finalEvidence=e.target.value;state.challengeComplete=false;saveState(state);refresh(root,state,modules.length);}});
    root.addEventListener('click',e=>{
      const play=e.target.closest?.('.gold-video-play');if(play){const wrap=play.closest('.gold-video');const scenes=[...wrap.querySelectorAll('.gold-video-scene')];let idx=0;scenes.forEach((s,j)=>s.classList.toggle('active',j===0));const timer=setInterval(()=>{idx++;if(idx>=scenes.length){clearInterval(timer);return;}scenes.forEach((s,j)=>s.classList.toggle('active',j===idx));},2200);return;}
      const submit=e.target.closest?.('.gold-quiz-submit');if(submit){const quiz=submit.closest('.gold-quiz');scoreQuiz(state,Number(quiz.dataset.quiz),quiz);refresh(root,state,modules.length);return;}
      const complete=e.target.closest?.('[data-complete]');if(complete){const i=complete.dataset.complete;const box=complete.closest('.gold-interactive');const pass=moduleCanPass(state,i);state.completed[i]=pass;saveState(state);const msg=box?.querySelector('.gold-pass-message');if(msg)msg.textContent=pass?'PASS — your workbook evidence and knowledge check meet the module gate.':`Not passed yet — add at least ${MIN_WORKBOOK_CHARS} characters of real workbook evidence and score 2/3 or better.`;refresh(root,state,modules.length);return;}
      const final=e.target.closest?.('[data-final-challenge]');if(final){const allPassed=stats(state,modules.length).completedModules>=modules.length;const enough=String(state.finalEvidence||'').trim().length>=MIN_FINAL_CHARS;state.challengeComplete=Boolean(allPassed&&enough);saveState(state);const fb=final.parentElement?.querySelector('.gold-final-feedback');if(fb)fb.textContent=state.challengeComplete?'Final project evidence verified. Certificate unlocked.':`Not verified yet — pass all modules and write at least ${MIN_FINAL_CHARS} characters summarising your real final-project evidence.`;refresh(root,state,modules.length);return;}
    });
    const drawer=root.querySelector('.gold-badge-drawer');root.querySelector('.gold-badges-button')?.addEventListener('click',()=>drawer?.classList.toggle('open'));
    bindCertificate(root,state,modules.length);refresh(root,state,modules.length);
  }

  window.TrillionGoldCourse={progressPercent,badgesFor,loadState,saveState,stats,moduleCanPass,enhance,QUIZZES};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(enhance,0),{once:true});else setTimeout(enhance,0);
})();
