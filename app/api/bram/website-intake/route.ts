import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie, Authorization'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:NextRequest){
 const auth=await getProfile(req);if(!auth)return json({error:'Authentication required.'},401);
 const id=req.nextUrl.searchParams.get('id')||'';
 let q=adminSupabase().from('bram_website_intakes').select('id,session_id,project_id,website_project_id,request_id,status,requirements,missing_requirements,created_at,updated_at').eq('user_id',auth.user.id).order('updated_at',{ascending:false}).limit(20);
 if(id){if(!uuid.test(id))return json({error:'Invalid intake ID.'},400);q=q.eq('id',id);}
 const {data,error}=await q;if(error)return json({error:'Website intake could not be loaded.'},503);
 return json({intakes:data||[]});
}
export async function POST(req:NextRequest){
 const auth=await getProfile(req);if(!auth)return json({success:false,error:'You must be signed in to save a project.'},401);
 const body=await req.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body)return json({success:false,error:'Invalid JSON body.'},400);
 if(typeof body.expected_user_id!=='string'||body.expected_user_id!==auth.user.id)return json({success:false,error:'The authenticated account could not be verified for this project save.'},403);
 const intakeId=typeof body.id==='string'?body.id:'';
 if(intakeId&&!uuid.test(intakeId))return json({error:'Invalid intake ID.'},400);
 const db=adminSupabase();
 let previous:Record<string,unknown>={};
 if(intakeId&&body.create_project===true){
  const {data,error}=await db.from('bram_website_intakes').select('requirements,session_id,request_id,project_id,website_project_id,status').eq('id',intakeId).eq('user_id',auth.user.id).maybeSingle();
  if(error)return json({success:false,error:'Saved website intake could not be loaded.'},503);
  if(!data)return json({success:false,error:'Website intake not found.'},404);
  previous=data.requirements&&typeof data.requirements==='object'&&!Array.isArray(data.requirements)?data.requirements as Record<string,unknown>:{};
  if(typeof data.project_id==='string'&&uuid.test(data.project_id)){
   const {data:verified,error:verifyError}=await db.from('projects').select('id,project_name').eq('id',data.project_id).eq('user_id',auth.user.id).maybeSingle();
   if(verifyError)return json({success:false,error:'The existing project could not be verified in Supabase.'},503);
   if(verified?.id){const projectName=verified.project_name||String(previous.business_name||'New project');return json({success:true,projectId:verified.id,projectName,intake:{id:intakeId,status:'created',project_id:verified.id,website_project_id:data.website_project_id||null},projectContext:{projectId:verified.id,projectName,websiteProjectId:data.website_project_id||undefined},created:true,alreadyCreated:true},200);}
  }
 }
 const name=(typeof body.business_name==='string'?body.business_name:previous.business_name||'').toString().trim().slice(0,160);
 const projectType=['website','web_app','saas'].includes(String(body.project_type||previous.project_type))?String(body.project_type||previous.project_type):'website';
 const websiteType=typeof body.website_type==='string'?body.website_type:String(previous.website_type||'landing');
 const chatbot=typeof body.chatbot_enabled==='boolean'?body.chatbot_enabled:previous.chatbot_enabled===true;
 const paymentMode=(body.payment_mode||previous.payment_mode)==='automatic_paystack'?'automatic_paystack':'manual_email';
 const requirements=body.requirements&&typeof body.requirements==='object'&&!Array.isArray(body.requirements)?body.requirements as Record<string,unknown>:previous;
 if(JSON.stringify(requirements).length>12000)return json({error:'Requirements exceed the 12 KB limit.'},400);
 const missing:string[]=[];
 if(!name)missing.push('business_name');
 if(!requirements.description)missing.push('description');
 if(!Array.isArray(requirements.pages)||requirements.pages.length===0)missing.push('pages');
 const payload={user_id:auth.user.id,session_id:typeof body.session_id==='string'&&uuid.test(body.session_id)?body.session_id:typeof previous.session_id==='string'?previous.session_id:null,
  request_id:typeof body.request_id==='string'&&uuid.test(body.request_id)?body.request_id:typeof previous.request_id==='string'?previous.request_id:null,status:missing.length?'collecting':'ready',
  requirements:{...requirements,business_name:name,project_type:projectType,website_type:websiteType,chatbot_enabled:chatbot,payment_mode:paymentMode},
  missing_requirements:missing,updated_at:new Date().toISOString()};
 let saved:any,error:any;
 if(intakeId){const r=await db.from('bram_website_intakes').update(payload).eq('id',intakeId).eq('user_id',auth.user.id).select('id').maybeSingle();saved=r.data;error=r.error;}
 else {const r=await db.from('bram_website_intakes').insert(payload).select('id').single();saved=r.data;error=r.error;}
 if(error||!saved)return json({success:false,error:'Website intake could not be saved to Supabase.'},503);
 if(body.create_project!==true)return json({success:false,error:'The brief was recorded as intake only; no project workspace was created.',intake:{id:saved.id,status:payload.status,missing_requirements:missing,requirements:payload.requirements},created:false},200);
 if(missing.length)return json({success:false,error:`Complete the required website details before creating a project: ${missing.join(', ')}.`,intake:{id:saved.id,status:'collecting',missing_requirements:missing}},200);
 const setupUrl=new URL('/api/setup/projects',req.url);
 const response=await fetch(setupUrl,{method:'POST',headers:{'Content-Type':'application/json',
  ...(req.headers.get('authorization')?{Authorization:req.headers.get('authorization')!}:{}),
  ...(req.headers.get('cookie')?{Cookie:req.headers.get('cookie')!}:{})},
  body:JSON.stringify({project_type:projectType,business_name:name,website_type:websiteType,chatbot_enabled:chatbot,payment_mode:paymentMode,requirements}),
  cache:'no-store',signal:AbortSignal.timeout(30000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)return json({success:false,error:typeof result.error==='string'?result.error:'Project creation failed.',intake:{id:saved.id,status:'ready'}},response.status);
 const project=result.project as Record<string,unknown>|undefined;
 const projectId=typeof project?.id==='string'?project.id:'';
 if(!uuid.test(projectId))return json({success:false,error:'Project creation returned no valid project identifier.',intake:{id:saved.id,status:'ready'}},502);
 const {data:linked,error:linkedError}=await db.from('website_projects').select('id,source_project_id,business_name').eq('id',projectId).eq('owner_user_id',auth.user.id).maybeSingle();
 if(linkedError||!linked||typeof linked.source_project_id!=='string'||!uuid.test(linked.source_project_id))return json({success:false,error:'The website record exists, but its source project could not be verified in Supabase.',project},503);
 const {data:sourceProject,error:sourceError}=await db.from('projects').select('id,project_name').eq('id',linked.source_project_id).eq('user_id',auth.user.id).maybeSingle();
 if(sourceError||!sourceProject?.id)return json({success:false,error:'The project row could not be verified in Supabase.',project},503);
 const projectName=sourceProject.project_name||linked.business_name||name;
 const {data:updatedIntake,error:updateError}=await db.from('bram_website_intakes').update({
  project_id:sourceProject.id,website_project_id:projectId,status:'created',missing_requirements:[],updated_at:new Date().toISOString()
 }).eq('id',saved.id).eq('user_id',auth.user.id).select('id,project_id').maybeSingle();
 if(updateError||!updatedIntake||updatedIntake.project_id!==sourceProject.id)return json({success:false,error:'The project exists, but its intake-to-project link could not be verified.',projectId:sourceProject.id,projectName},503);
 return json({success:true,projectId:sourceProject.id,projectName,intake:{id:saved.id,status:'created',project_id:sourceProject.id,website_project_id:projectId},project,projectContext:{projectId:sourceProject.id,projectName,websiteProjectId:projectId},created:true},201);
}
