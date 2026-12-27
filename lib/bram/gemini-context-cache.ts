import { createHash } from 'node:crypto';

type Entry={name:string;expiresAt:number};
const memory=new Map<string,Entry>();
function supabaseCredentials(){const url=(process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'').replace(/\/$/,'');const key=process.env.SUPABASE_SERVICE_ROLE_KEY||'';return url&&key?{url,key}:null;}
async function readPersistentCache(fingerprint:string){const credentials=supabaseCredentials();if(!credentials)return null;try{const response=await fetch(credentials.url+'/rest/v1/bram_gemini_context_cache?fingerprint=eq.'+fingerprint+'&select=resource_name,expires_at',{headers:{apikey:credentials.key,Authorization:'Bearer '+credentials.key},signal:AbortSignal.timeout(2000)});if(!response.ok)return null;const rows=await response.json() as Array<{resource_name:string;expires_at:string}>;return rows[0]||null;}catch{return null;}}
async function persistCache(fingerprint:string,model:string,resourceName:string,expiresAt:number){const credentials=supabaseCredentials();if(!credentials)return;try{await fetch(credentials.url+'/rest/v1/bram_gemini_context_cache',{method:'POST',headers:{apikey:credentials.key,Authorization:'Bearer '+credentials.key,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({fingerprint,model,resource_name:resourceName,expires_at:new Date(expiresAt).toISOString()}),signal:AbortSignal.timeout(2000)});}catch{}}
const MIN_CACHE_CHARS=18000;
const TTL=3600;
const supported=(model:string)=>/^(?:gemini-3\.8-flash|gemini-3\.5-flash-lite|gemini-2\.5-(?:flash|pro))$/i.test(model);
export async function getGeminiSystemInstructionConfig(model:string,systemInstruction:string) {
  if(!systemInstruction||systemInstruction.length<MIN_CACHE_CHARS||!supported(model))return systemInstruction?{systemInstruction}:{};
  const apiKey=process.env.GEMINI_API_KEY?.trim()||process.env.GOOGLE_API_KEY?.trim();
  if(!apiKey)return {systemInstruction};
  const fingerprint=createHash('sha256').update(model).update(':').update(systemInstruction).digest('hex');
  const warm=memory.get(fingerprint);
  if(warm&&warm.expiresAt>Date.now()+60000)return {cachedContent:warm.name};
  try{
    const data=await readPersistentCache(fingerprint);
    if(data?.resource_name&&Date.parse(data.expires_at)>Date.now()+60000){
      memory.set(fingerprint,{name:data.resource_name,expiresAt:Date.parse(data.expires_at)});
      return {cachedContent:data.resource_name};
    }
  }catch{}
  try{
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/cachedContents?key='+encodeURIComponent(apiKey),{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model:'models/'+model,systemInstruction:{parts:[{text:systemInstruction}]},ttl:TTL+'s',displayName:'bram-system-'+fingerprint.slice(0,16)}),
      signal:AbortSignal.timeout(5000),
    });
    if(!response.ok)return {systemInstruction};
    const data=await response.json() as {name?:string;expireTime?:string};
    if(!data.name)return {systemInstruction};
    const expiresAt=data.expireTime?Date.parse(data.expireTime):Date.now()+TTL*1000;
    memory.set(fingerprint,{name:data.name,expiresAt});
    await persistCache(fingerprint,model,data.name,expiresAt);
    if(memory.size>100)memory.delete(memory.keys().next().value as string);
    return {cachedContent:data.name};
  }catch{return {systemInstruction};}
}
