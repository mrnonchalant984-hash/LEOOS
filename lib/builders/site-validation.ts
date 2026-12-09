export type GeneratedSiteFile = { path: string };

export function getMissingGeneratedSiteFiles(files: readonly GeneratedSiteFile[], chatbot: boolean) {
  const paths = new Set(files.map(file => file.path.replace(/^\/+/, '')));
  // Admin, sitemap and robots routes are optional product features, not
  // universal deployment prerequisites for every valid website.
  const required = ['package.json', 'app/layout.tsx', 'app/page.tsx'];
  if (chatbot) required.push('app/api/chat/route.ts');
  return required.filter(path => !paths.has(path));
}
