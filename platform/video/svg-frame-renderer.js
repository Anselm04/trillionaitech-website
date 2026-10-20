function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function wrap(text,max=42){const words=String(text||'').split(/\s+/).filter(Boolean),lines=[];let line='';for(const word of words){const next=line?`${line} ${word}`:word;if(next.length>max&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines.slice(0,6);}
function textBlock(lines,x,y,size,lineHeight,weight=500,fill='#f7fbff'){return lines.map((line,i)=>`<text x="${x}" y="${y+i*lineHeight}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(line)}</text>`).join('');}

export function renderSceneSVG({project,scene,index=0,width=project?.width||1920,height=project?.height||1080}={}){
  if(!project||!scene)throw new TypeError('project and scene are required');
  const vertical=height>width;
  const pad=Math.round(width*(vertical?.075:.065));
  const titleSize=Math.round(width*(vertical?.067:.046));
  const bodySize=Math.round(width*(vertical?.034:.022));
  const small=Math.round(width*(vertical?.022:.013));
  const titleLines=wrap(scene.title,vertical?24:38);
  const bodyLines=wrap(scene.body,vertical?34:62);
  const bulletLines=(scene.bullets||[]).flatMap(b=>wrap(`• ${b}`,vertical?34:58)).slice(0,6);
  const progress=(index+1)/project.scenes.length;
  const accent=esc(scene.accent||'#25f4ff');
  const cardX=pad,cardY=Math.round(height*(vertical?.28:.25)),cardW=width-pad*2,cardH=Math.round(height*(vertical?.47:.48));
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#040914"/><stop offset="1" stop-color="#102244"/></linearGradient><filter id="glow"><feGaussianBlur stdDeviation="18"/></filter></defs>
<rect width="${width}" height="${height}" fill="url(#bg)"/>
<circle cx="${Math.round(width*.84)}" cy="${Math.round(height*.16)}" r="${Math.round(width*.13)}" fill="${accent}" opacity=".16" filter="url(#glow)"/>
<text x="${pad}" y="${Math.round(height*.085)}" font-family="Arial, Helvetica, sans-serif" font-size="${small}" font-weight="800" letter-spacing="5" fill="#78f6ff">TRILLIONAI TECH · ${esc(project.title).toUpperCase()}</text>
${textBlock(titleLines,pad,Math.round(height*(vertical?.16:.15)),titleSize,Math.round(titleSize*1.08),800,'#ffffff')}
<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${Math.round(width*.018)}" fill="#0a1730" stroke="#284b73" stroke-width="2"/>
<rect x="${cardX}" y="${cardY}" width="${Math.round(cardW*.012)}" height="${cardH}" rx="${Math.round(width*.006)}" fill="${accent}"/>
${textBlock(bodyLines,cardX+Math.round(cardW*.055),cardY+Math.round(cardH*.20),bodySize,Math.round(bodySize*1.34),600,'#dce9f8')}
${textBlock(bulletLines,cardX+Math.round(cardW*.055),cardY+Math.round(cardH*.55),Math.round(bodySize*.86),Math.round(bodySize*1.3),500,'#b9cbe0')}
<rect x="${pad}" y="${height-Math.round(height*.09)}" width="${width-pad*2}" height="${Math.max(8,Math.round(height*.009))}" rx="8" fill="#1d304b"/>
<rect x="${pad}" y="${height-Math.round(height*.09)}" width="${Math.round((width-pad*2)*progress)}" height="${Math.max(8,Math.round(height*.009))}" rx="8" fill="${accent}"/>
<text x="${pad}" y="${height-Math.round(height*.045)}" font-family="Arial, Helvetica, sans-serif" font-size="${small}" fill="#8fa8c4">Scene ${index+1} of ${project.scenes.length}</text>
<text x="${width-pad}" y="${height-Math.round(height*.045)}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="${small}" font-weight="700" fill="#ffffff">${esc(project.brand||'TrillionAI Tech')}</text>
</svg>`;
}
