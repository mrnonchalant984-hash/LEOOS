export type DeploymentTextFile = { path: string; content: string };

export function injectBravertonBadgeIntoDeployment(
  sourceFiles: DeploymentTextFile[],
  options: { projectId: string; siteUrl: string },
): DeploymentTextFile[] {
  if (!/^[0-9a-f-]{36}$/i.test(options.projectId)) return sourceFiles;
  const layout = sourceFiles.find(file => file.path === 'app/layout.tsx' || file.path === 'src/app/layout.tsx');
  if (!layout || !layout.content.includes('</body>')) return sourceFiles;

  const badgeUrl = new URL(options.siteUrl);
  badgeUrl.pathname = '/';
  badgeUrl.hash = '';
  badgeUrl.searchParams.set('ref', 'badge');
  const scriptPath = `public/__braverton/badge-${options.projectId}.js`;
  const scriptUrl = `/__braverton/badge-${options.projectId}.js`;
  const projectId = JSON.stringify(options.projectId);
  const href = JSON.stringify(badgeUrl.toString());
  const script = `(() => {
  if (typeof window === 'undefined' || document.getElementById('braverton-hosted-badge')) return;
  const badge = document.createElement('a');
  badge.id = 'braverton-hosted-badge';
  badge.href = ${href};
  badge.target = '_blank';
  badge.rel = 'noopener noreferrer';
  badge.setAttribute('aria-label', 'Built with Braverton');
  badge.dataset.projectId = ${projectId};
  badge.textContent = 'B';
  const label = document.createElement('span');
  label.textContent = 'Built with Braverton';
  badge.appendChild(label);
  Object.assign(badge.style, {
    position: 'fixed', right: '1rem', bottom: '1rem', zIndex: '2147483000',
    display: 'inline-flex', alignItems: 'center', gap: '.55rem',
    padding: '.65rem .9rem', borderRadius: '9999px',
    color: '#fff', background: 'rgba(10, 10, 12, .85)',
    border: '1px solid rgba(255,255,255,.15)',
    boxShadow: '0 8px 30px rgba(0,0,0,.24)',
    backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
    font: '600 12px/1.2 system-ui, sans-serif', textDecoration: 'none'
  });
  const icon = badge.firstChild;
  if (icon && icon.nodeType === Node.TEXT_NODE) {
    const mark = document.createElement('span');
    mark.textContent = 'B';
    Object.assign(mark.style, {
      display: 'inline-grid', placeItems: 'center', width: '1.45rem', height: '1.45rem',
      borderRadius: '.4rem', background: '#F2D36B', color: '#171717', fontWeight: '900'
    });
    badge.replaceChild(mark, icon);
  }
  Object.assign(label.style, { whiteSpace: 'nowrap' });
  document.body.appendChild(badge);
})();`;
  const scriptTag = `<script src="${scriptUrl}" defer></script>`;
  const updatedLayout = layout.content.includes(scriptTag)
    ? layout.content
    : layout.content.replace('</body>', `  ${scriptTag}\n</body>`);
  const nextFiles = sourceFiles.map(file => file.path === layout.path ? { ...file, content: updatedLayout } : { ...file });
  const existingScript = nextFiles.find(file => file.path === scriptPath);
  if (existingScript) {
    return existingScript.content.includes('Built with Braverton') ? nextFiles : sourceFiles;
  }
  return [...nextFiles, { path: scriptPath, content: script }];
}
