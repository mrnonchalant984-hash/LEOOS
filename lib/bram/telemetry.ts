import { adminSupabase } from '@/lib/auth';
import { redactSensitiveText } from '@/lib/bram/guardrails';
import type { ModelProvider } from '@/lib/ai/model-catalog';
export type BramProviderDiagnostic = { provider: ModelProvider; modelId: string; httpStatus: number; errorMessage: string };

/** Persist every upstream provider failure, even when the request later recovers. */
export async function recordBramProviderError(input: { userId: string | null; requestId: string; route: string; diagnostic: BramProviderDiagnostic }) {
  const diagnostic = { provider: input.diagnostic.provider, modelId: input.diagnostic.modelId.slice(0,160), httpStatus: input.diagnostic.httpStatus, errorMessage: redactSensitiveText(input.diagnostic.errorMessage).slice(0,1000) };
  const { error } = await adminSupabase().from('error_events').insert({
    user_id: input.userId, request_id: input.requestId.slice(0,128), environment: process.env.NODE_ENV || 'production',
    route: input.route.slice(0,160), severity: 'ERROR', error_type: 'AI_PROVIDER_ERROR',
    message: `${diagnostic.provider} ${diagnostic.modelId} returned HTTP ${diagnostic.httpStatus}`,
    metadata: diagnostic,
  });
  if (error) throw new Error('Provider error telemetry insert failed.');
}
export type BramTrace={status?:'completed'|'failed';trace_id:string;user_id:string;project_id:string|null;specialist_role:string;model_used:string|null;cache_hit_status:'hit'|'miss'|'partial'|'unknown';input_tokens:number;output_tokens:number;latency_ms:number;tool_calls_executed:string[];error_codes:string[];error_details?:string[];stage_timings_ms?:Record<string,number>;provider_error?:BramProviderDiagnostic};
export async function recordBramTrace(trace:BramTrace){
  const safe={...trace,specialist_role:trace.specialist_role.slice(0,80),model_used:trace.model_used?.slice(0,160)||null,input_tokens:Math.max(0,Math.trunc(trace.input_tokens||0)),output_tokens:Math.max(0,Math.trunc(trace.output_tokens||0)),latency_ms:Math.max(0,Math.trunc(trace.latency_ms||0)),tool_calls_executed:[...new Set(trace.tool_calls_executed)].slice(0,40),error_codes:[...new Set(trace.error_codes)].slice(0,20),error_details:[...new Set((trace.error_details||[]).map(value=>redactSensitiveText(String(value)).slice(0,500)))].slice(0,10),...(trace.provider_error?{provider_error:{provider:trace.provider_error.provider,modelId:trace.provider_error.modelId.slice(0,160),httpStatus:trace.provider_error.httpStatus,errorMessage:redactSensitiveText(trace.provider_error.errorMessage).slice(0,1000)}}:{})};
  const db=adminSupabase();
  const {data:existing,error:readError}=await db.from('bram_executions').select('metadata').eq('execution_id',safe.trace_id).eq('user_id',safe.user_id).maybeSingle();
  if(readError||!existing)throw new Error('Bram execution trace could not be loaded for persistence.');
  const existingMetadata=existing.metadata&&typeof existing.metadata==='object'&&!Array.isArray(existing.metadata)?existing.metadata as Record<string,unknown>:{};
  const metadata={...existingMetadata,bram_trace:{specialist_role:safe.specialist_role,model_used:safe.model_used,cache_hit_status:safe.cache_hit_status,input_tokens:safe.input_tokens,output_tokens:safe.output_tokens,latency_ms:safe.latency_ms,tool_calls_executed:safe.tool_calls_executed,error_codes:safe.error_codes,error_details:safe.error_details,stage_timings_ms:Object.fromEntries(Object.entries(trace.stage_timings_ms||{}).filter(([key,value])=>/^[a-z0-9_]{1,64}$/i.test(key)&&Number.isFinite(value)).slice(0,20).map(([key,value])=>[key,Math.max(0,Math.min(300000,Math.trunc(value)))]))},...(safe.provider_error?{provider_error:safe.provider_error}:{})};
  const updatePayload:Record<string,unknown>={trace_id:safe.trace_id,specialist_role:safe.specialist_role,model_used:safe.model_used,cache_hit_status:safe.cache_hit_status,input_tokens:safe.input_tokens,output_tokens:safe.output_tokens,latency_ms:safe.latency_ms,tool_calls_executed:safe.tool_calls_executed,error_codes:safe.error_codes,metadata};
  if(trace.status==='failed'){
    updatePayload.error_code=safe.provider_error?'BRAM_PROVIDER_FAILURE':safe.error_codes[0]||'BRAM_REQUEST_FAILED';
    updatePayload.error_message=safe.provider_error?`${safe.provider_error.provider} ${safe.provider_error.modelId} HTTP ${safe.provider_error.httpStatus}: ${safe.provider_error.errorMessage}`:safe.error_details.join(' | ').slice(0,2000)||'Bram request failed.';
  }
  const {error}=await db.from('bram_executions').update(updatePayload).eq('execution_id',safe.trace_id).eq('user_id',safe.user_id);
  if(error)throw new Error('Bram execution trace could not be persisted.');
  const status=trace.status||'completed';
  console.info(JSON.stringify({event:'bram.execution.trace',status,...safe}));
  const host=(process.env.POSTHOG_HOST||process.env.NEXT_PUBLIC_POSTHOG_HOST||'https://us.i.posthog.com').replace(/\/$/,'');
  const apiKey=process.env.POSTHOG_API_KEY?.trim();
  if(apiKey)try{await fetch(host+'/capture/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:apiKey,event: status === 'failed' ? 'bram_execution_failed' : 'bram_execution_completed',distinct_id:safe.user_id,properties:safe}),signal:AbortSignal.timeout(2500)});}catch(error){console.warn('Bram telemetry export failed',{trace_id:safe.trace_id,reason:redactSensitiveText(error instanceof Error?error.message:'unknown')});}
}
