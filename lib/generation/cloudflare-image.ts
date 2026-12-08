export type CloudflareImageConfig = {
  accountId: string;
  apiToken: string;
  model: string;
};

export type CloudflareImageResult = {
  image: { b64_json: string; output_format: 'jpeg' };
  provider: 'cloudflare';
  model: string;
};

const DEFAULT_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const QUALITY_DIRECTION = 'Art direction: create a polished, professionally art-directed image with a clear focal point, intentional composition, coherent cinematic lighting, refined color grading, realistic materials, and crisp fine details. Follow the requested subject and style precisely. Do not add text, logos, watermarks, borders, or extra objects unless requested.';

export function buildCloudflareImagePrompt(prompt: string) {
  const cleanPrompt = prompt.trim();
  const enhanced = cleanPrompt + '\n\n' + QUALITY_DIRECTION;
  return enhanced.length <= 2048 ? enhanced : cleanPrompt;
}

export function getCloudflareImageConfig(env: NodeJS.ProcessEnv = process.env): CloudflareImageConfig | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim() || '';
  if (!accountId && !apiToken) return null;
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !apiToken) {
    throw new Error('Cloudflare image generation is not configured correctly. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN on the server.');
  }
  const model = env.LEO_CLOUDFLARE_IMAGE_MODEL?.trim() || DEFAULT_MODEL;
  // Keep model selection server-controlled and restricted to Cloudflare-hosted image models.
  if (!/^@cf\/[a-z0-9-]+\/[a-z0-9.-]+$/i.test(model)) {
    throw new Error('LEO_CLOUDFLARE_IMAGE_MODEL must be a valid Cloudflare-hosted model ID.');
  }
  return { accountId, apiToken, model };
}

export async function generateCloudflareImage(
  prompt: string,
  config: CloudflareImageConfig,
  fetcher: typeof fetch = fetch,
): Promise<CloudflareImageResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt || cleanPrompt.length > 2048) {
    throw new Error('Cloudflare image prompts must contain between 1 and 2,048 characters.');
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/ai/run/${config.model}`;
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt: buildCloudflareImagePrompt(cleanPrompt), steps: 8 }),
    signal: AbortSignal.timeout(90_000),
  });
  const payload = await response.json().catch(() => null) as {
    success?: boolean;
    result?: { image?: unknown };
    errors?: Array<{ message?: string }>;
  } | null;
  if (!response.ok || payload?.success === false) {
    const providerMessage = payload?.errors?.map(item => item.message).filter(Boolean).join('; ').slice(0, 240);
    throw new Error(`Cloudflare image generation failed (${response.status}): ${providerMessage || 'The provider did not accept the request.'}`);
  }
  const base64 = payload?.result?.image;
  if (typeof base64 !== 'string' || base64.length < 100 || base64.length > 28_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error('Cloudflare image generation returned invalid image data.');
  }
  return {
    image: { b64_json: base64, output_format: 'jpeg' },
    provider: 'cloudflare',
    model: config.model,
  };
}
