import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import {
  advanceEngineeringWorkflowStage,
  cancelEngineeringWorkflow,
} from '@/lib/engineering-workflow-store';
import {
  WORKFLOW_STAGE_IDS,
  WORKFLOW_STATUSES,
  type WorkflowStageId,
  type WorkflowStatus,
} from '@/lib/engineering-workflow';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await getProfile(request);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const limited = await enforceUserRateLimit(auth.user.id, 'engineering-workflow-advance', 90, 60);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send a valid JSON body.' }, { status: 400 });
  }

  if (body.action === 'cancel') {
    const { data, error } = await cancelEngineeringWorkflow(auth.user.id, id);
    if (error || !data) return NextResponse.json({ error: error || 'Workflow cancellation failed.' }, { status: 400 });
    return NextResponse.json({ workflow: { ...data } }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const stageId = body.stageId as WorkflowStageId;
  const status = body.status as WorkflowStatus;
  if (!WORKFLOW_STAGE_IDS.includes(stageId)) {
    return NextResponse.json({ error: 'Unknown workflow stage.' }, { status: 400 });
  }
  if (!WORKFLOW_STATUSES.includes(status)) {
    return NextResponse.json({ error: 'Unknown workflow status.' }, { status: 400 });
  }
  const progressMessage = typeof body.progressMessage === 'string' ? body.progressMessage.trim().slice(0, 500) : null;
  const artifacts = body.artifacts && typeof body.artifacts === 'object' && !Array.isArray(body.artifacts)
    ? body.artifacts as Record<string, unknown>
    : {};
  if (JSON.stringify(artifacts).length > 12_000) {
    return NextResponse.json({ error: 'Workflow stage artifacts exceed the allowed size.' }, { status: 413 });
  }
  if (status === 'COMPLETED' && Object.keys(artifacts).length === 0) {
    return NextResponse.json(
      { error: 'A stage cannot be marked complete without evidence artifacts from the actual backend action.' },
      { status: 400 },
    );
  }
  const error = body.error && typeof body.error === 'object' && !Array.isArray(body.error)
    ? {
      code: String((body.error as { code?: unknown }).code || 'stage_error').slice(0, 80),
      message: String((body.error as { message?: unknown }).message || 'Stage failed.').slice(0, 500),
    }
    : null;

  const { data, error: updateError } = await advanceEngineeringWorkflowStage(
    auth.user.id,
    id,
    stageId,
    status,
    { progressMessage, artifacts, error },
  );
  if (updateError || !data) {
    return NextResponse.json({ error: updateError || 'Workflow stage could not advance.' }, { status: 409 });
  }
  return NextResponse.json(
    { workflow: { ...data } },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
