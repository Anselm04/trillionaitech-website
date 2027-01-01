function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function wrap(text,max=42){const words=String(text||'').split(/\s+/).filter(Boolean),lines=[];let line='';for(const word of words){const next=line?`${line} ${word}`:word;if(next.length>max&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines.slice(0,6);}
function clamp01(v){return Math.max(0,Math.min(1,Number(v)||0));}
function ease(v){const x=clamp01(v);return x*x*(3-2*x);}
function textBlock(lines,x,y,size,lineHeight,weight=500,fill='#f7fbff',opacity=1,translateY=0){return `<g opacity="${opacity.toFixed(3)}" transform="translate(0 ${translateY.toFixed(2)})">${lines.map((line,i)=>`<text x="${x}" y="${y+i*lineHeight}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(line)}</text>`).join('')}</g>`;}

export function renderSceneSVG({project,scene,index=0,width=project?.width||1920,height=project?.height||1080,progress=0}={}){
  if(!project||!scene)throw new TypeError('project and scene are required');
  const p=clamp01(progress),vertical=height>width;
  const pad=Math.round(width*(vertical?.075:.065));
  const titleSize=Math.round(width*(vertical?.067:.046));
  const bodySize=Math.round(width*(vertical?.034:.022));
  const small=Math.round(width*(vertical?.022:.013));
  const titleLines=wrap(scene.title,vertical?24:38);
  const bodyLines=wrap(scene.body,vertical?34:62);
  const bulletLines=(scene.bullets||[]).flatMap(b=>wrap(`• ${b}`,vertical?34:58)).slice(0,6);
  const courseProgress=(index+p)/project.scenes.length;
  const accent=esc(scene.accent||'#25f4ff');
  const cardX=pad,cardY=Math.round(height*(vertical?.28:.25)),cardW=width-pad*2,cardH=Math.round(height*(vertical?.47:.48));
  const titleIn=ease(Math.min(1,p/.22)),bodyIn=ease(Math.max(0,Math.min(1,(p-.12)/.28))),bulletIn=ease(Math.max(0,Math.min(1,(p-.38)/.34)));
  const pulse=.65+.35*Math.sin(p*Math.PI*4);const orbitAngle=p*Math.PI*2;
  const orbitCx=Math.round(width*.84+Math.cos(orbitAngle)*width*.035),orbitCy=Math.round(height*.16+Math.sin(orbitAngle)*height*.055);
  const diagramBaseX=cardX+Math.round(cardW*.68),diagramBaseY=cardY+Math.round(cardH*.67),diagramW=Math.round(cardW*.22),diagramH=Math.round(cardH*.17);
  const bars=[.42,.72,.93].map((value,i)=>({x:diagramBaseX+i*Math.round(diagramW*.28),h:Math.round(diagramH*value*ease(Math.max(0,(p-.18-i*.08)/.36)))}));
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-motion-frame="${p.toFixed(4)}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#040914"/><stop offset="1" stop-color="#102244"/></linearGradient><filter id="glow"><feGaussianBlur stdDeviation="18"/></filter></defs>
<rect width="${width}" height="${height}" fill="url(#bg)"/>
<g data-motion-orbit><circle cx="${orbitCx}" cy="${orbitCy}" r="${Math.round(width*.13)}" fill="${accent}" opacity="${(0.12+0.06*pulse).toFixed(3)}" filter="url(#glow)"/><circle cx="${orbitCx}" cy="${orbitCy}" r="${Math.round(width*.045)}" fill="none" stroke="${accent}" stroke-width="${Math.max(3,Math.round(width*.0025))}" opacity=".38"/></g>
<g data-motion-pulse transform="translate(${Math.round(width*.84)} ${Math.round(height*.16)}) scale(${(0.85+0.12*pulse).toFixed(3)}) translate(${-Math.round(width*.84)} ${-Math.round(height*.16)})"><circle cx="${Math.round(width*.84)}" cy="${Math.round(height*.16)}" r="${Math.round(width*.018)}" fill="${accent}" opacity=".82"/></g>
<text x="${pad}" y="${Math.round(height*.085)}" font-family="Arial, Helvetica, sans-serif" font-size="${small}" font-weight="800" letter-spacing="5" fill="#78f6ff">TRILLIONAI TECH · ${esc(project.title).toUpperCase()}</text>
${textBlock(titleLines,pad,Math.round(height*(vertical?.16:.15)),titleSize,Math.round(titleSize*1.08),800,'#ffffff',titleIn,(1-titleIn)*36)}
<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${Math.round(width*.018)}" fill="#0a1730" stroke="#284b73" stroke-width="2"/>
<rect x="${cardX}" y="${cardY}" width="${Math.round(cardW*.012)}" height="${Math.round(cardH*ease(Math.min(1,p/.45)))}" rx="${Math.round(width*.006)}" fill="${accent}"/>
${textBlock(bodyLines,cardX+Math.round(cardW*.055),cardY+Math.round(cardH*.20),bodySize,Math.round(bodySize*1.34),600,'#dce9f8',bodyIn,(1-bodyIn)*22)}
${textBlock(bulletLines,cardX+Math.round(cardW*.055),cardY+Math.round(cardH*.55),Math.round(bodySize*.86),Math.round(bodySize*1.3),500,'#b9cbe0',bulletIn,(1-bulletIn)*18)}
<g data-motion-diagram opacity="${Math.max(.12,bulletIn).toFixed(3)}"><line x1="${diagramBaseX}" y1="${diagramBaseY}" x2="${diagramBaseX+diagramW}" y2="${diagramBaseY}" stroke="#36506d" stroke-width="4"/>${bars.map((bar,i)=>`<rect x="${bar.x}" y="${diagramBaseY-bar.h}" width="${Math.round(diagramW*.16)}" height="${bar.h}" rx="8" fill="${accent}" opacity="${(.55+i*.14).toFixed(2)}"/>`).join('')}<path d="M ${diagramBaseX} ${diagramBaseY-Math.round(diagramH*.18)} Q ${diagramBaseX+Math.round(diagramW*.45)} ${diagramBaseY-Math.round(diagramH*(.36+.2*p))} ${diagramBaseX+diagramW} ${diagramBaseY-Math.round(diagramH*(.74+.12*pulse))}" fill="none" stroke="#ffffff" stroke-width="5" opacity=".72"/></g>
<rect x="${pad}" y="${height-Math.round(height*.09)}" width="${width-pad*2}" height="${Math.max(8,Math.round(height*.009))}" rx="8" fill="#1d304b"/>
<rect data-motion-progress x="${pad}" y="${height-Math.round(height*.09)}" width="${Math.round((width-pad*2)*courseProgress)}" height="${Math.max(8,Math.round(height*.009))}" rx="8" fill="${accent}"/>
<text x="${pad}" y="${height-Math.round(height*.045)}" font-family="Arial, Helvetica, sans-serif" font-size="${small}" fill="#8fa8c4">Scene ${index+1} of ${project.scenes.length}</text>
<text x="${width-pad}" y="${height-Math.round(height*.045)}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="${small}" font-weight="700" fill="#ffffff">${esc(project.brand||'TrillionAI Tech')}</text>
</svg>`;
}
