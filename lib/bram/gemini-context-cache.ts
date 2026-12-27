import { createHash } from 'node:crypto';
import { adminSupabase } from '@/lib/auth';
type Entry={name:string;expiresAt:number};
const memory=new Map<string,Entry>();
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
    const {data}=await adminSupabase().from('bram_gemini_context_cache').select('resource_name,expires_at').eq('fingerprint',fingerprint).maybeSingle();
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
    await adminSupabase().from('bram_gemini_context_cache').upsert({fingerprint,model,resource_name:data.name,expires_at:new Date(expiresAt).toISOString()},{onConflict:'fingerprint'});
    if(memory.size>100)memory.delete(memory.keys().next().value as string);
    return {cachedContent:data.name};
  }catch{return {systemInstruction};}
}
