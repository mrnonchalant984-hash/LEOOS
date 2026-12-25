import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('homepage removes unsupported ratings and labels the showcase as live demos', async () => {
  const [social, wall] = await Promise.all([
    read('components/BravertonSocialProof.tsx'),
    read('app/wall-of-love/page.tsx'),
  ]);
  assert.doesNotMatch(social + wall, /Trustpilot|4\.5\/5|Trustpilot rating/i);
  assert.match(social, /Live demos built with Bram/);
  assert.doesNotMatch(social, /customer experiences|client projects|customer projects/i);
  assert.match(social, /registeredUsers !== null/);
  assert.match(social, /registeredUsers === null \? "max-w-\[600px\]"/);
});

test('complaints form is available from Contact and submits through Web3Forms', async () => {
  const [contact, complaints, sitemap] = await Promise.all([
    read('app/contact/page.tsx'),
    read('app/complaints/page.tsx'),
    read('app/sitemap.ts'),
  ]);
  assert.match(contact, /href="\/complaints"/);
  assert.match(complaints, /api\.web3forms\.com\/submit/);
  assert.match(complaints, /NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY/);
  assert.match(complaints, /Submit complaint/);
  assert.match(sitemap, /path: '\/complaints'/);
});

test('Nigeria terms, refund commitments and privacy disclosures are present', async () => {
  const [terms, refund, privacy] = await Promise.all([
    read('app/terms/page.tsx'),
    read('app/refund-policy/page.tsx'),
    read('app/privacy/page.tsx'),
  ]);
  assert.match(terms, /Federal Republic of Nigeria/);
  assert.match(terms, /Idua, Eket, Akwa Ibom State, Nigeria/);
  assert.match(terms, /14-day grace period/);
  assert.match(terms, /₦5,000 per renewal/);
  assert.match(terms, /liability cap — for legal review/);
  assert.match(refund, /within five days of purchase/);
  assert.match(refund, /respond within two days/);
  assert.match(refund, /does not limit any refund or consumer rights/);
  assert.match(privacy, /Last updated: December 25, 2026/);\n  assert.match(privacy, /Conversation history is stored/);\n  assert.match(privacy, /private file storage/);\n  assert.match(privacy, /Google Tag Manager/);\n  assert.match(privacy, /Vercel Analytics and Speed Insights/);\n  assert.match(privacy, /PostHog/);\n  assert.match(privacy, /Nigeria Data Protection Commission/);\n  assert.match(privacy, /international processing/);
});

test('documentation includes a first-project walkthrough and practical security explanation', async () => {
  const [docs, index] = await Promise.all([
    read('lib/docs-content.ts'),
    read('app/docs/page.tsx'),
  ]);
  assert.match(docs, /create-your-first-project/);
  assert.match(docs, /7\. Publish when ready/);
  assert.match(docs, /Project data and storage/);
  assert.match(docs, /Report a security concern/);
  assert.doesNotMatch(index, /marked as placeholders/);
});
