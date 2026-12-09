export type FrameworkRuntimeMode =
  | 'instant_static_preview'
  | 'hosted_node_build_check'
  | 'vercel_deployment'
  | 'expo_native_build'
  | 'ephemeral_language_build_check'
  | 'source_generation_only';

export type FrameworkSupport = {
  id: string;
  name: string;
  ecosystem: 'frontend' | 'backend' | 'fullstack' | 'native' | 'static';
  logoSlug: string;
  runtimeMode: FrameworkRuntimeMode;
  previewAvailable: boolean;
  executionAvailable: boolean;
  note: string;
};

export const FRAMEWORK_SUPPORT: readonly FrameworkSupport[] = [
  { id: 'html-css-js', name: 'HTML, CSS and JavaScript', ecosystem: 'static', logoSlug: 'html5', runtimeMode: 'instant_static_preview', previewAvailable: true, executionAvailable: true, note: 'Instant isolated browser preview for a root index.html with local CSS and classic JavaScript. Network access and form submission are blocked.' },
  { id: 'react-vite', name: 'React + Vite', ecosystem: 'frontend', logoSlug: 'react', runtimeMode: 'hosted_node_build_check', previewAvailable: false, executionAvailable: true, note: 'Source generation and npm build/test checks can run on the existing ephemeral GitHub Actions runtime. Build artifact preview publishing is not yet wired.' },
  { id: 'vue-vite', name: 'Vue + Vite', ecosystem: 'frontend', logoSlug: 'vuedotjs', runtimeMode: 'hosted_node_build_check', previewAvailable: false, executionAvailable: true, note: 'Source generation and npm build/test checks can run on the existing ephemeral GitHub Actions runtime. Build artifact preview publishing is not yet wired.' },
  { id: 'svelte-vite', name: 'Svelte + Vite', ecosystem: 'frontend', logoSlug: 'svelte', runtimeMode: 'hosted_node_build_check', previewAvailable: false, executionAvailable: true, note: 'Source generation and npm build/test checks can run on the existing ephemeral GitHub Actions runtime. Build artifact preview publishing is not yet wired.' },
  { id: 'astro', name: 'Astro', ecosystem: 'frontend', logoSlug: 'astro', runtimeMode: 'hosted_node_build_check', previewAvailable: false, executionAvailable: true, note: 'Node package build checks are supported on the ephemeral runner; static artifact preview publishing is not yet wired.' },
  { id: 'nextjs', name: 'Next.js', ecosystem: 'fullstack', logoSlug: 'nextdotjs', runtimeMode: 'vercel_deployment', previewAvailable: true, executionAvailable: true, note: 'The existing GitHub/Vercel deployment workflow is the hosted execution path. Cloudflare static preview is not a Next.js server runtime.' },
  { id: 'node-express', name: 'Node.js / Express', ecosystem: 'backend', logoSlug: 'nodedotjs', runtimeMode: 'hosted_node_build_check', previewAvailable: false, executionAvailable: true, note: 'Source generation and npm build/test checks run as finite jobs; no persistent API server is hosted by the preview frame.' },
  { id: 'python-fastapi', name: 'Python / FastAPI', ecosystem: 'backend', logoSlug: 'fastapi', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Python syntax checks and available pytest suites on an isolated ephemeral runner. FastAPI is not persistently hosted by this job.' },
  { id: 'python-django', name: 'Python / Django', ecosystem: 'backend', logoSlug: 'django', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Django system checks and available Django tests on an isolated ephemeral runner. Persistent app hosting is a separate deployment integration.' },
  { id: 'php-laravel', name: 'PHP / Laravel', ecosystem: 'backend', logoSlug: 'laravel', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Composer validation and Laravel test or environment checks on an isolated ephemeral runner. No persistent PHP hosting is included.' },
  { id: 'java-spring', name: 'Java / Spring Boot', ecosystem: 'backend', logoSlug: 'spring', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Maven or Gradle validation, tests and package builds on an isolated ephemeral Java runner. Persistent hosting is separate.' },
  { id: 'go', name: 'Go', ecosystem: 'backend', logoSlug: 'go', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Go vet, test and build commands on an isolated ephemeral runner. No always-on Go server is hosted by the job.' },
  { id: 'rust', name: 'Rust', ecosystem: 'backend', logoSlug: 'rust', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run Cargo check, test and build commands on an isolated ephemeral runner. Persistent service hosting is not included.' },
  { id: 'dotnet', name: '.NET / ASP.NET Core', ecosystem: 'backend', logoSlug: 'dotnet', runtimeMode: 'ephemeral_language_build_check', previewAvailable: false, executionAvailable: true, note: 'Run dotnet build and test on an isolated ephemeral runner. Persistent ASP.NET Core hosting requires a separate deployment target.' },
  { id: 'expo', name: 'Expo / React Native', ecosystem: 'native', logoSlug: 'expo', runtimeMode: 'expo_native_build', previewAvailable: false, executionAvailable: true, note: 'Native preview and builds use Expo Go/EAS. This is separate from browser preview and requires the connected Expo account.' },
] as const;

export function getFrameworkSupport(id: string) {
  return FRAMEWORK_SUPPORT.find(framework => framework.id === id) || null;
}
