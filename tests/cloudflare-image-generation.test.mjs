import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildCloudflareImagePrompt, generateCloudflareImage, getCloudflareImageConfig } from '../lib/generation/cloudflare-image.ts';
import { requestsImageGeneration } from '../lib/ai/chat-image-intent.ts';

test('Cloudflare image configuration defaults to the hosted FLUX Schnell model', () => {
  const config = getCloudflareImageConfig({
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
    CLOUDFLARE_API_TOKEN: 'test-token',
  });
  assert.deepEqual(config, {
    accountId: 'a'.repeat(32),
    apiToken: 'test-token',
    model: '@cf/black-forest-labs/flux-1-schnell',
  });
});

test('Cloudflare image configuration rejects partial credentials and untrusted model IDs', () => {
  assert.throws(() => getCloudflareImageConfig({ CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32) }), /not configured correctly/);
  assert.throws(() => getCloudflareImageConfig({
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
    CLOUDFLARE_API_TOKEN: 'test-token',
    LEO_CLOUDFLARE_IMAGE_MODEL: 'https://attacker.example/model',
  }), /valid Cloudflare-hosted model ID/);
  assert.equal(getCloudflareImageConfig({}), null);
});

test('Cloudflare prompt enhancement preserves the user brief and respects provider limits', () => {
  const enhanced = buildCloudflareImagePrompt('A blue glass lighthouse at sunset');
  assert.ok(enhanced.startsWith('A blue glass lighthouse at sunset'));
  assert.match(enhanced, /clear focal point/);
  const longBrief = 'x'.repeat(2048);
  assert.equal(buildCloudflareImagePrompt(longBrief), longBrief);
});

test('Cloudflare image generation calls Workers AI and returns a persistable JPEG payload', async () => {
  const config = { accountId: 'b'.repeat(32), apiToken: 'private-token', model: '@cf/black-forest-labs/flux-1-schnell' };
  let capturedUrl = '';
  let capturedInit;
  const image = 'A'.repeat(160);
  const result = await generateCloudflareImage('A cinematic portrait of a friendly robot', config, async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(JSON.stringify({ success: true, result: { image } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  assert.equal(capturedUrl, 'https://api.cloudflare.com/client/v4/accounts/' + config.accountId + '/ai/run/' + config.model);
  assert.equal(capturedInit?.headers?.Authorization, 'Bearer private-token');
  const requestBody = JSON.parse(String(capturedInit?.body));
  assert.equal(requestBody.steps, 8);
  assert.ok(requestBody.prompt.startsWith('A cinematic portrait of a friendly robot'));
  assert.match(requestBody.prompt, /professionally art-directed image/);
  assert.deepEqual(result, {
    image: { b64_json: image, output_format: 'jpeg' },
    provider: 'cloudflare',
    model: config.model,
  });
});

test('Cloudflare image generation surfaces provider errors without fabricating an image', async () => {
  await assert.rejects(
    generateCloudflareImage('A detailed landscape', {
      accountId: 'c'.repeat(32), apiToken: 'private-token', model: '@cf/black-forest-labs/flux-1-schnell',
    }, async () => new Response(JSON.stringify({
      success: false,
      errors: [{ message: 'Workers AI daily allocation exhausted' }],
    }), { status: 429 })),
    /Cloudflare image generation failed \(429\): Workers AI daily allocation exhausted/,
  );
});

test('plain-language image requests are recognized in Bram chat', () => {
  assert.equal(requestsImageGeneration('Create me an image of this futuristic city'), true);
  assert.equal(requestsImageGeneration('Generate a beautiful product poster'), true);
  assert.equal(requestsImageGeneration('Draw me a portrait of a friendly robot'), true);
  assert.equal(requestsImageGeneration('How do I generate an image?'), false);
  assert.equal(requestsImageGeneration('Explain how image generation works'), false);
});

test('existing Bram chat response path returns generated private images in the conversation', async () => {
  const route = await readFile(new URL('../app/api/chat/route.ts', import.meta.url), 'utf8');
  const widget = await readFile(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  const imageService = await readFile(new URL('../lib/generation/images.ts', import.meta.url), 'utf8');
  const envExample = await readFile(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(route, /const directImageRequest = explicitImageIntent && !buildMode/);
  assert.match(route, /buildContextualImagePrompt\(message, history\)/);
  assert.match(route, /const referenceMessages = history\.slice\(-6\)/);
  assert.match(route, /generateAndPersistImage\(/);
  assert.match(route, /image: generatedImage\.image/);
  assert.match(widget, /typeof d\.image === "string"/);
  assert.match(widget, /m\.assetId && m\.image && !\(Array\.isArray\(m\.generatedImages\)/);\n  assert.match(widget, /<ChatGeneratedImage src=\{image\.image\} assetId=\{image\.assetId\}\/\>/);
  assert.match(widget, /src=\{m\.image\}/);
  assert.match(imageService, /getCloudflareImageConfig\(\)/);
  assert.match(imageService, /generateCloudflareImage\(prompt, cloudflare\)/);
  assert.match(imageService, /provider: useCloudflare \? 'cloudflare' : 'google'/);
  assert.match(envExample, /CLOUDFLARE_ACCOUNT_ID=/);
  assert.match(envExample, /LEO_CLOUDFLARE_IMAGE_MODEL=@cf\/black-forest-labs\/flux-1-schnell/);
  assert.match(envExample, /Workers AI - Read and Workers AI - Edit/);
});
