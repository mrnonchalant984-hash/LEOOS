import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getAcademyAssessment, gradeAcademyAssessment } from '../lib/academy-assessments.ts';

test('every Academy course has a server-graded assessment with stable question IDs', () => {
  for (const slug of ['ai-foundations', 'software-engineering', 'build-with-bram', 'developer-apis', 'deployment-operations']) {
    const questions = getAcademyAssessment(slug);
    assert.ok(questions && questions.length >= 3, `missing assessment for ${slug}`);
    assert.equal(new Set(questions.map(question => question.id)).size, questions.length);
    assert.ok(questions.every(question => question.options.length >= 2 && question.correctIndex >= 0 && question.correctIndex < question.options.length));
  }
});

test('Academy assessment grading rejects incomplete and invalid answers', () => {
  const questions = getAcademyAssessment('ai-foundations');
  assert.ok(questions);
  assert.equal(gradeAcademyAssessment('ai-foundations', {}), null);
  assert.equal(gradeAcademyAssessment('ai-foundations', { [questions[0].id]: 99 }), null);
});

test('Academy assessment grading calculates score and pass state from submitted answers', () => {
  const questions = getAcademyAssessment('developer-apis');
  assert.ok(questions);
  const allCorrect = Object.fromEntries(questions.map(question => [question.id, question.correctIndex]));
  const passed = gradeAcademyAssessment('developer-apis', allCorrect);
  assert.equal(passed?.score, 100);
  assert.equal(passed?.passed, true);
  const allIncorrect = Object.fromEntries(questions.map(question => [question.id, (question.correctIndex + 1) % question.options.length]));
  const failed = gradeAcademyAssessment('developer-apis', allIncorrect);
  assert.equal(failed?.score, 0);
  assert.equal(failed?.passed, false);
});

test('Academy learning actions and public certificate verification are rate limited', async () => {
  const [progress, certificate] = await Promise.all([
    readFile(new URL('../app/api/academy/progress/route.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/academy/certificates/[certificateId]/route.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(progress, /academy-learning-actions/);
  assert.match(progress, /academy-final-assessment/);
  assert.match(certificate, /enforceIpRateLimit/);
  assert.match(certificate, /academy-certificate-verification/);
});
