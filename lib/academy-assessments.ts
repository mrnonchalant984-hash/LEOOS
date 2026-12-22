export type AcademyQuestion = { id: string; prompt: string; options: string[]; correctIndex: number; explanation: string };

const assessments: Record<string, AcademyQuestion[]> = {
  'ai-foundations': [
    { id: 'ai-1', prompt: 'Why should important AI-generated claims be checked?', options: ['Fluent answers are always correct', 'Models can produce plausible but incorrect information', 'Checking disables the model', 'Only old models make mistakes'], correctIndex: 1, explanation: 'AI outputs can be incomplete or wrong, so important claims need independent verification.' },
    { id: 'ai-2', prompt: 'What makes an instruction easier to evaluate?', options: ['A vague goal', 'No context', 'A clear goal, constraints and acceptance criteria', 'A request to guess missing details'], correctIndex: 2, explanation: 'Explicit goals, context and acceptance criteria make the result testable.' },
    { id: 'ai-3', prompt: 'Which information should not be casually pasted into an AI tool?', options: ['Public documentation', 'A generic example', 'A public product description', 'Passwords and private keys'], correctIndex: 3, explanation: 'Secrets and confidential information require approved handling and should not be exposed.' },
  ],
  'software-engineering': [
    { id: 'se-1', prompt: 'Where should sensitive authorisation rules be enforced?', options: ['Only in browser UI', 'On the trusted server', 'In a CSS file', 'In a screenshot'], correctIndex: 1, explanation: 'The server must enforce permissions because browser code is not trusted.' },
    { id: 'se-2', prompt: 'What is the difference between authentication and authorisation?', options: ['They are identical', 'Authentication checks identity; authorisation checks allowed actions', 'Authorisation creates passwords', 'Authentication checks database indexes'], correctIndex: 1, explanation: 'Identity and permission are distinct checks.' },
    { id: 'se-3', prompt: 'What does a passing lint check prove?', options: ['The feature works for every user', 'Production is deployed', 'Lint rules passed, but runtime behaviour still needs testing', 'The database migration was applied'], correctIndex: 2, explanation: 'Linting catches code-quality issues but is not end-to-end proof.' },
  ],
  'build-with-bram': [
    { id: 'br-1', prompt: 'What should a useful project brief include?', options: ['Only a technology list', 'User, problem, requirements and acceptance criteria', 'A promise that everything will work', 'Only a project name'], correctIndex: 1, explanation: 'A brief should make the user problem and observable requirements clear.' },
    { id: 'br-2', prompt: 'What is the best way to review AI-assisted code changes?', options: ['Trust the summary only', 'Ignore the diff', 'Inspect the actual diff and connect it to requirements and tests', 'Deploy before tests'], correctIndex: 2, explanation: 'Review the implementation itself and verify it against requirements.' },
    { id: 'br-3', prompt: 'What distinguishes a preview from production?', options: ['Nothing', 'A preview is automatically live for all users', 'They are separate environments and release states', 'A preview proves all production checks passed'], correctIndex: 2, explanation: 'Preview and production are distinct; verify the exact live revision.' },
  ],
  'developer-apis': [
    { id: 'api-1', prompt: 'Where should a private API key be stored?', options: ['Public browser bundle', 'Public source repository', 'Trusted server-side secret storage', 'A public issue'], correctIndex: 2, explanation: 'Private credentials must remain in protected server-side storage.' },
    { id: 'api-2', prompt: 'What should an API client do if a response is not valid JSON?', options: ['Assume success', 'Validate the response and report a safe error', 'Print credentials', 'Retry forever'], correctIndex: 1, explanation: 'Clients should validate response format and handle gateway failures safely.' },
    { id: 'api-3', prompt: 'Why should webhook handlers be idempotent?', options: ['Providers may retry event delivery', 'It makes signatures unnecessary', 'It exposes private events', 'It prevents all network errors'], correctIndex: 0, explanation: 'Retries and duplicate deliveries should not repeat side effects.' },
  ],
  'deployment-operations': [
    { id: 'ops-1', prompt: 'Which statement about secrets is correct?', options: ['Put them in public client code', 'Store them in the deployment platform secret store', 'Commit them to source control', 'Include them in screenshots'], correctIndex: 1, explanation: 'Secrets belong in protected environment configuration.' },
    { id: 'ops-2', prompt: 'What is observability used for?', options: ['Replacing all tests', 'Understanding system behaviour through logs, metrics and traces', 'Hiding incidents', 'Guaranteeing zero downtime'], correctIndex: 1, explanation: 'Operational signals help investigate behaviour and incidents.' },
    { id: 'ops-3', prompt: 'When should a release be called successful?', options: ['When code was written', 'When a build starts', 'After deployment evidence and live critical-path verification', 'When a preview URL exists'], correctIndex: 2, explanation: 'A release needs deployment evidence and live verification.' },
  ],
};

export function getAcademyAssessment(courseSlug: string) {
  return assessments[courseSlug] ?? null;
}

export function gradeAcademyAssessment(courseSlug: string, answers: Record<string, number>) {
  const questions = getAcademyAssessment(courseSlug);
  if (!questions) return null;
  const valid = questions.every(question => Number.isInteger(answers[question.id]) && answers[question.id] >= 0 && answers[question.id] < question.options.length);
  if (!valid || Object.keys(answers).length !== questions.length) return null;
  const correct = questions.filter(question => answers[question.id] === question.correctIndex).length;
  return {
    score: Math.round((correct / questions.length) * 100),
    passed: correct / questions.length >= 0.7,
    feedback: questions.map(question => ({ id: question.id, correct: answers[question.id] === question.correctIndex, explanation: question.explanation })),
  };
}
