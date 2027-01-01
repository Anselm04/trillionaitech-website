import { serve } from './static.ts';
import { saveConfirmation, isTestRecipient } from './confirmation.ts';
import type { Planner } from './planner.ts';
import { consult } from './consultant.ts';
import { type ConsultationCalendar, calendarEvent } from './calendar.ts';
import { createServer, type IncomingMessage } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

type Lead = { requestId:string; product:string; email:string; brief:string; reply:true; marketing:boolean };
type Store = (lead:Lead) => Promise<string|null>;
const rows: string[][] = JSON.parse(readFileSync(new URL('../catalogue.json', import.meta.url),'utf8'));
const products = rows.map(([slug,name,tagline,stage]) => ({ slug,name,tagline,stage }));
const slugs = new Set(products.map(p=>p.slug));
if (slugs.size!==9 || products.length!==9 || products.some(p=>!p.name || !p.tagline ||
  !/^[a-z][a-z0-9-]+$/.test(p.slug) || !['planned','in_development'].includes(p.stage))) {
  throw Error('Invalid catalogue');
}
/*
 * Enquiry subjects.
 *
 * The public site lets a visitor enquire about a product, a commissionable
 * service, or "not sure yet". Validating only against the nine product slugs
 * rejected every service enquiry as an unknown product, so a visitor who asked
 * about website development could never submit. The allowlist is explicit and
 * versioned in enquiry-subjects.json rather than inferred, so the accepted set
 * is reviewable and cannot drift silently. Every catalogue slug must appear in
 * it, and an unlisted value is still refused before storage.
 */
const subjectRows: string[] = JSON.parse(
  readFileSync(new URL('../enquiry-subjects.json', import.meta.url),'utf8')).subjects;
const subjects = new Set(subjectRows);
if (subjects.size!==subjectRows.length ||
  subjectRows.some(s=>!/^[a-z][a-z0-9-]+$/.test(s)) ||
  [...slugs].some(s=>!subjects.has(s)) || !subjects.has('not-sure')) {
  throw Error('Invalid enquiry subjects');
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validText = (s:unknown):s is string => typeof s==='string' && !/[\p{Cc}\p{Cs}]/u.test(s);

// JSON.parse keeps the last value of a repeated name, including escaped
// equivalents. This schema has only scalar fields, so each colon outside a
// string must correspond to one distinct key in the parsed object.
function countFieldSeparators(source:string):number {
  let count=0, quoted=false;
  for(let i=0;i<source.length;i++) {
    if(quoted && source[i]==='\\') i++;
    else if(source[i]==='"') quoted=!quoted;
    else if(!quoted && source[i]===':') count++;
  }
  return count;
}

async function readFields(req:IncomingMessage) {
  const parts:Buffer[]=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>12288) throw new RangeError();
    parts.push(chunk);
  }
  const source=new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(parts));
  const b=JSON.parse(source);
  if(!b || typeof b!=='object' || Array.isArray(b) || countFieldSeparators(source)!==Object.keys(b).length) return null;
  return b;
}

async function parse(req:IncomingMessage):Promise<Lead|null> {
  const b=await readFields(req);
  if(!b || Object.keys(b).sort().join(',')!=='brief,email,marketing,product,reply,requestId'
    || !validText(b.requestId) || !uuid.test(b.requestId) || !subjects.has(b.product)
    || b.reply!==true || typeof b.marketing!=='boolean' || !validText(b.email)
    || b.email.length>254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)
    || typeof b.brief!=='string' || !validText(b.brief.replace(/[\r\n\t]/g,' '))
    || [...b.brief.trim()].length<10 || b.brief.length>2000) return null;
  return {...b,brief:b.brief.trim()};
}

// Flutter web uses the hash URL strategy. Only redirect published pages.
// Services have a separate namespace (marketing is also a product).
const publicPages = new Set([
  '/ecosystem', '/products', '/services', '/solutions', '/industries',
  '/portfolio', '/about', '/faq', '/contact', '/privacy', '/terms',
  '/ai-and-automation', '/custom-development', '/security-and-trust', '/roadmap',
  ...products.map(p => '/products/' + p.slug),
  ...['website-development', 'website-redesign', 'mobile-apps', 'custom-software',
      'game-development', 'business-automation', 'marketing', 'security-review']
    .map(slug => '/services/' + slug)
]);

// A trusted server composition root must inject both functions. Never infer a
// customer from request fields or trust the presence of a browser return URL.
export type TestCheckout = {
  operator?: (req: IncomingMessage) => boolean;
  authenticate: (req: IncomingMessage) => Promise<string | null>;
  start: (input: unknown, accountId:string) => Promise<
    {status:200; body:{url:string; testMode:true}} |
    {status:400|401|409|429|502|503; body:{error:string}}>
};

export function website(store?:Store, origin?:string, webRoot?:string, calendar?:ConsultationCalendar, mailRoot?:string, planner?:Planner, testCheckout?:TestCheckout) {
  const checkoutLimits = new Map<string, number>();
  let checkoutReset = Date.now() + 60000;
  let checkoutActive = 0;
  // Separate from enquiry rate limits. An agent reply has no authority to
  // reserve a slot, opt in to marketing, or trigger an external workflow.
  const usage=new Map<string,{chat:number,book:number}>();
  let usageReset=Date.now()+60000;
  let active=0;
  const listing=JSON.stringify({version:1,acceptingEnquiries:!!store,checkout:false,products,enquirySubjects:subjectRows});
  const etag='"'+createHash('sha256').update(listing).digest('hex')+'"';
  const attempts=new Map<string,number>();
  let reset=Date.now()+600000, inFlight=0;
  return createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    // This host is an unpublished preview. Keep the rule on redirects, API
    // responses, errors and conditional responses as well as on the HTML.
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    const send=(status:number,body:object)=>{res.writeHead(status);res.end(JSON.stringify(body));};
    if (testCheckout?.operator && !testCheckout.operator(req)) {
      res.setHeader('WWW-Authenticate','Basic realm="Local payment rehearsal"');
      return send(401,{error:'operator_required'});
    }
    const read = req.method === 'GET' || req.method === 'HEAD';
    if(read && req.url?.split('?', 1)[0] === '/robots.txt'){
      res.setHeader('Content-Type','text/plain; charset=utf-8');
      res.end('User-agent: *\nDisallow: /\n');
      return;
    }
    if(req.url==='/api/v1/catalogue' && read){
      res.setHeader('ETag',etag);
      res.setHeader('Cache-Control','private, no-cache');
      if(req.headers['if-none-match']===etag){res.writeHead(304);res.end();return;}
      res.end(listing);return;
    }
    if(webRoot && read && req.url && !req.url.startsWith("/api/")) {
      const index = req.url.indexOf('?');
      const path = (index < 0 ? req.url : req.url.slice(0, index)).replace(/\/$/, '');
      if (publicPages.has(path)) {
        const query = index < 0 ? '' : req.url.slice(index).replaceAll('#', '%23');
        res.writeHead(302, { Location: '/' + query + '#' + path });
        res.end();
        return;
      }
      return serve(webRoot,req.url,res,req.headers);
    }
    if (req.url === '/api/v1/checkout/sessions') {
      if (req.method !== 'POST') return send(405, {error:'post_only'});
      if (!testCheckout || !origin) return send(503, {error:'checkout_closed'});
      if (req.headers.origin !== origin ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
        return send(403, {error:'origin'});
      }
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
        return send(415, {error:'json_required'});
      }
      if (checkoutActive >= 8) return send(429, {error:'busy'});
      checkoutActive++;
      try {
        const account = await testCheckout.authenticate(req);
        if (!account || !uuid.test(account)) return send(401, {error:'account_required'});
        const key = account.toLowerCase();
        if (Date.now() >= checkoutReset) {
          checkoutLimits.clear();
          checkoutReset = Date.now() + 60000;
        }
        const used = checkoutLimits.get(key) ?? 0;
        if (used >= 8 || (!used && checkoutLimits.size >= 1024)) return send(429, {error:'busy'});
        checkoutLimits.set(key, used + 1);
        let fields;
        try { fields = await readFields(req); }
        catch (e) { return send(e instanceof RangeError ? 413 : 400, {error:'invalid_checkout'}); }
        if (!fields) return send(400, {error:'invalid_checkout'});
        const result = await testCheckout.start(fields, key);
        return send(result.status, result.body);
      } catch {
        return send(503, {error:'checkout_unavailable'});
      } finally {
        checkoutActive--;
      }
    }
    if(req.url?.startsWith('/api/v1/consultation/')){
      const action=req.url.slice('/api/v1/consultation/'.length);
      if(action==='slots'){
        if(!read)return send(405,{error:'read_only'});
        if(!calendar)return send(503,{error:'calendar_closed'});
        try{return send(200,{mode:'test',slots:calendar.slots().slice(0,30)});}
        catch{return send(503,{error:'calendar_unavailable'});}
      }
      if(action!=='chat' && action!=='book')return send(404,{error:'not_found'});
      if(req.method!=='POST')return send(405,{error:'post_only'});
      const from=req.headers.origin;
      const samePreview=from==='http://127.0.0.1:'+req.socket.localPort ||
        from==='http://localhost:'+req.socket.localPort;
      if(!from || (origin ? from!==origin : !samePreview))return send(403,{error:'origin'});
      if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return send(415,{error:'json_required'});
      if(action==='book' && !calendar)return send(503,{error:'calendar_closed'});
      if(Date.now()>=usageReset){usage.clear();usageReset=Date.now()+60000;}
      const ip=req.socket.remoteAddress??'unknown';
      const entry=usage.get(ip)??{chat:0,book:0};
      if(entry[action]>=(action==='chat'?40:10) || active>=8 || (!usage.has(ip)&&usage.size>=4096)){
        res.setHeader('Retry-After',String(Math.max(1,Math.ceil((usageReset-Date.now())/1000))));
        return send(429,{error:'try_later'});
      }
      entry[action]++;
      usage.set(ip,entry);
      active++;
      try{
        let b;
        try{b=await readFields(req);}
        catch(e){return send(e instanceof RangeError?413:400,{error:'invalid_body'});}
        if(!b)return send(422,{error:'invalid_request'});
        const keys=Object.keys(b).sort().join(',');
        if(action==='chat'){
          if(!['locale,message','context,locale,message'].includes(keys) ||
            !['en','es'].includes(b.locale) || typeof b.message!=='string' ||
            !b.message.trim() || b.message.length>800 ||
            !validText(b.message.replace(/[\r\n\t]/g,' ')) ||
            ('context' in b && (typeof b.context!=='string'||!/^[a-z0-9_-]{0,64}$/.test(b.context))))
            return send(422,{error:'invalid_message'});
          const answer=consult(b);
          return send(200,planner ? await planner(answer,b) : answer);
        }
        if(!calendar)return send(503,{error:'calendar_closed'});
        if(keys!=='consent,email,name,requestId,slotId'||b.consent!==true||!isTestRecipient(b.email)||
           !validText(b.name)||!validText(b.email)||!validText(b.slotId)||!validText(b.requestId))
          return send(422,{error:'invalid_booking'});
        const booked=calendar.book(b,mailRoot);
        // The intent committed with the reservation. If publication fails,
        // either a replay or the server recovery loop can finish it.
        try {
          const stamp=mailRoot ? saveConfirmation(calendar,mailRoot,booked.receipt) : undefined;
          return send(200,{...booked,mode:'test',ics:calendarEvent(booked,stamp),
            confirmation:stamp?'local':'disabled'});
        } catch {
          // A journal conflict is not a slot conflict. The client must retain
          // this request ID for replay because the booking already committed.
          return send(503,{error:'unconfirmed'});
        }
      }catch(e){
        if(e instanceof Error && e.message==='invalid')return send(422,{error:'invalid_request'});
        if(e instanceof Error && ['unavailable','conflict'].includes(e.message))
          return send(409,{error:e.message});
        return send(503,{error:'unconfirmed'});
      }finally{active--;}
    }
    if(req.url!=='/api/v1/enquiries')return send(404,{error:'not_found'});
    if(req.method!=='POST')return send(405,{error:'post_only'});
    if(!store)return send(503,{error:'intake_closed'});
    if(!origin || req.headers.origin!==origin)return send(403,{error:'origin'});
    if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return send(415,{error:'json_required'});
    if(Date.now()>=reset){attempts.clear();reset=Date.now()+600000;}
    const ip=req.socket.remoteAddress??'unknown';
    const count=attempts.get(ip)??0;
    if(count>=5 || (!count && attempts.size>=4096) || inFlight>=8){
      res.setHeader('Retry-After',String(Math.ceil((reset-Date.now())/1000)));
      return send(429,{error:'try_later'});
    }
    attempts.set(ip,count+1);inFlight++;
    try{
      let lead;
      try {lead=await parse(req);}
      catch(err){return send(err instanceof RangeError?413:400,{error:'invalid_body'});}
      if(!lead)return send(422,{error:'invalid_enquiry'});
      const receipt=await store(lead);
      if(receipt===null)return send(409,{error:'idempotency_conflict'});
      if(typeof receipt!=='string'||!uuid.test(receipt))throw Error();
      send(202,{receipt,status:'recorded'});
    }catch{send(503,{error:'unconfirmed'});}
    finally{inFlight--;}
  });
}
