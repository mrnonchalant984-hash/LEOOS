export type FrameworkRuntimeMode =
  | 'instant_static_preview'
  | 'hosted_node_build_check'
  | 'vercel_deployment'
  | 'expo_native_build'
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
  { id: 'python-fastapi', name: 'Python / FastAPI', ecosystem: 'backend', logoSlug: 'fastapi', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a Python runner and deploy adapter are not connected yet.' },
  { id: 'python-django', name: 'Python / Django', ecosystem: 'backend', logoSlug: 'django', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a Python runner and deploy adapter are not connected yet.' },
  { id: 'php-laravel', name: 'PHP / Laravel', ecosystem: 'backend', logoSlug: 'laravel', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a PHP runtime and deploy adapter are not connected yet.' },
  { id: 'java-spring', name: 'Java / Spring Boot', ecosystem: 'backend', logoSlug: 'spring', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a Java runtime and deploy adapter are not connected yet.' },
  { id: 'go', name: 'Go', ecosystem: 'backend', logoSlug: 'go', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a Go runtime and deploy adapter are not connected yet.' },
  { id: 'rust', name: 'Rust', ecosystem: 'backend', logoSlug: 'rust', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a Rust runtime and deploy adapter are not connected yet.' },
  { id: 'dotnet', name: '.NET / ASP.NET Core', ecosystem: 'backend', logoSlug: 'dotnet', runtimeMode: 'source_generation_only', previewAvailable: false, executionAvailable: false, note: 'Bram can generate project source, but a .NET runtime and deploy adapter are not connected yet.' },
  { id: 'expo', name: 'Expo / React Native', ecosystem: 'native', logoSlug: 'expo', runtimeMode: 'expo_native_build', previewAvailable: false, executionAvailable: true, note: 'Native preview and builds use Expo Go/EAS. This is separate from browser preview and requires the connected Expo account.' },
] as const;

export function getFrameworkSupport(id: string) {
  return FRAMEWORK_SUPPORT.find(framework => framework.id === id) || null;
}
