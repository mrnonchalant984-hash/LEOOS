export type JsonResponseResult = {
  data: Record<string, any>;
  error?: string;
};

/**
 * Read an API response without assuming the server returned JSON.
 * HTML platform error pages and malformed bodies become safe, actionable errors.
 */
export async function readJsonResponse(
  response: Response,
  fallbackMessage = "The server returned an unexpected response. Please try again.",
): Promise<JsonResponseResult> {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  let body = "";

  try {
    body = await response.text();
  } catch {
    return {
      data: {},
      error: `The server response could not be read (HTTP ${response.status}). ${fallbackMessage}`,
    };
  }

  if (body) {
    try {
      const parsed: unknown = JSON.parse(body);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Object.keys(parsed).length > 0) {
        const data = parsed as Record<string, any>;
        const effectiveStatus = typeof data._httpStatus === "number" ? data._httpStatus : response.status;
        if (effectiveStatus >= 400 && typeof data.error !== "string") return { data, error: `Bram request failed (HTTP ${effectiveStatus}). ${fallbackMessage}` };
        return { data };
      }
    } catch {
      // A non-JSON response is handled below without exposing its HTML or body.
    }
  }

  const isHtml = contentType.includes("text/html") || /^\s*<!doctype html|^\s*<html[\s>]/i.test(body);
  const reason = isHtml ? "the server returned an HTML page instead of JSON" : "the server returned an invalid or empty JSON response";
  return {
    data: {},
    error: `Bram's API response was invalid (HTTP ${response.status}: ${reason}). ${fallbackMessage}`,
  };
}
