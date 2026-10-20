function captionText(scene){return String(scene.narration||[scene.title,scene.body,...(scene.bullets||[])].filter(Boolean).join('. ')).replace(/\s+/g,' ').trim();}
export function buildCaptionCues(scenes=[]){let time=0;return scenes.map(scene=>{const start=time;const end=time+Number(scene.duration||0);time=end;return{start,end,text:captionText(scene)};}).filter(cue=>cue.end>cue.start&&cue.text);}
function clock(seconds,comma=false){const ms=Math.round(Number(seconds||0)*1000);const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),s=Math.floor((ms%60000)/1000),r=ms%1000;const sep=comma?',':'.';return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}${sep}${String(r).padStart(3,'0')}`;}
export function toWebVTT(cues=[]){return `WEBVTT\n\n${cues.map(c=>`${clock(c.start)} --> ${clock(c.end)}\n${c.text}`).join('\n\n')}\n`;}
export function toSRT(cues=[]){return `${cues.map((c,i)=>`${i+1}\n${clock(c.start,true)} --> ${clock(c.end,true)}\n${c.text}`).join('\n\n')}\n`;}
export function buildTranscript(cues=[]){return cues.map(c=>c.text).join('\n\n').trim()+"\n";}
