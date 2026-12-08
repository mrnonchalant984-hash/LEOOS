export type ApiResponseResult<T> = {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  requestId: string | null;
  contentType: string;
};

/** Read API responses without assuming the server returned JSON. */
export async function readApiResponse<T = Record<string, unknown>>(response: Response): Promise<ApiResponseResult<T>> {
  const contentType = response.headers.get('content-type') || '';
  const requestId = response.headers.get('x-request-id') || response.headers.get('x-correlation-id');
  let body = '';
  try { body = await response.text(); }
  catch { return { ok: false, status: response.status, data: null, error: 'The server response could not be read. Please retry.', requestId, contentType }; }

  if (!body.trim()) {
    return { ok: false, status: response.status, data: null, error: response.ok ? 'The server returned an empty response. Please retry.' : `The request failed (HTTP ${response.status}). Please retry.`, requestId, contentType };
  }
  if (!/\bapplication\/(?:[a-z0-9.+-]*\+)?json\b/i.test(contentType)) {
    return { ok: false, status: response.status, data: null, error: response.ok ? 'The server returned an unexpected response format. Please retry.' : `The request failed (HTTP ${response.status}). Please retry.`, requestId, contentType };
  }

  let data: T;
  try { data = JSON.parse(body) as T; }
  catch {
    return { ok: false, status: response.status, data: null, error: 'The server returned an incomplete response. Please retry.', requestId, contentType };
  }
  const record = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
  const backendError = typeof record?.error === 'string' ? record.error : null;
  return {
    ok: response.ok && Boolean(record),
    status: response.status,
    data: record ? data : null,
    error: response.ok && record ? null : backendError || `The request failed (HTTP ${response.status}). Please retry.`,
    requestId,
    contentType,
  };
}
