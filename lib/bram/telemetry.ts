import { adminSupabase } from '@/lib/auth';
import { redactSensitiveText } from '@/lib/bram/guardrails';
export type BramTrace={status?:'completed'|'failed';trace_id:string;user_id:string;project_id:string|null;specialist_role:string;model_used:string|null;cache_hit_status:'hit'|'miss'|'partial'|'unknown';input_tokens:number;output_tokens:number;latency_ms:number;tool_calls_executed:string[];error_codes:string[];error_details?:string[]};
export async function recordBramTrace(trace:BramTrace){
  const safe={...trace,specialist_role:trace.specialist_role.slice(0,80),model_used:trace.model_used?.slice(0,160)||null,input_tokens:Math.max(0,Math.trunc(trace.input_tokens||0)),output_tokens:Math.max(0,Math.trunc(trace.output_tokens||0)),latency_ms:Math.max(0,Math.trunc(trace.latency_ms||0)),tool_calls_executed:[...new Set(trace.tool_calls_executed)].slice(0,40),error_codes:[...new Set(trace.error_codes)].slice(0,20),error_details:[...new Set((trace.error_details||[]).map(value=>redactSensitiveText(String(value)).slice(0,500)))].slice(0,10)};
  const {error}=await adminSupabase().from('bram_executions').update({trace_id:safe.trace_id,specialist_role:safe.specialist_role,model_used:safe.model_used,cache_hit_status:safe.cache_hit_status,input_tokens:safe.input_tokens,output_tokens:safe.output_tokens,latency_ms:safe.latency_ms,tool_calls_executed:safe.tool_calls_executed,error_codes:safe.error_codes}).eq('execution_id',safe.trace_id).eq('user_id',safe.user_id);
  if(error)throw new Error('Bram execution trace could not be persisted.');
  const status=trace.status||'completed';
  console.info(JSON.stringify({event:'bram.execution.trace',status,...safe}));
  const host=(process.env.POSTHOG_HOST||process.env.NEXT_PUBLIC_POSTHOG_HOST||'https://us.i.posthog.com').replace(/\/$/,'');
  const apiKey=process.env.POSTHOG_API_KEY?.trim();
  if(apiKey)try{await fetch(host+'/capture/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:apiKey,event: status === 'failed' ? 'bram_execution_failed' : 'bram_execution_completed',distinct_id:safe.user_id,properties:safe}),signal:AbortSignal.timeout(2500)});}catch(error){console.warn('Bram telemetry export failed',{trace_id:safe.trace_id,reason:redactSensitiveText(error instanceof Error?error.message:'unknown')});}
}
