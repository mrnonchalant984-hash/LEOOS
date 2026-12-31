import Link from 'next/link';
import { ArrowRight, Bot, Code2, KeyRound, Webhook, Terminal, ShieldCheck, Plug } from 'lucide-react';
import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { IntegrationStudio } from '@/components/IntegrationStudio';
import { CopyButton } from '@/components/CopyButton';

const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://leoos-omega.vercel.app').replace(/\/+$/, '');
const MCP_ENDPOINT = `${SITE_ORIGIN}/mcp`;

export default function Developers() {
  return <LEOAppShell title="Developer Platform" subtitle="Build on Braverton with scoped APIs, webhooks, SDKs and a remote MCP server.">
    <div className="page-hero">
      <span className="mini-label">Braverton API</span>
      <h2>Build your own layer on top of Braverton.</h2>
      <p>Connect Braverton as a remote MCP Server using Streamable HTTP and OAuth, or build with scoped APIs, webhooks and SDKs. Compatible clients can trigger supported builds, inspect project validation results and manage your projects.</p>
      <div className="hero-actions">
        <Link href="/docs/api" className="primary-button">Read API docs <ArrowRight size={13}/></Link>
        <Link href="/api-keys" className="secondary-button"><KeyRound size={13}/> Manage API keys</Link>
        <Link href="/developers/pricing" className="secondary-button">API pricing <ArrowRight size={13}/></Link>
      </div>
    </div>
    <div className="metric-grid mt-3">
      <div className="metric"><Code2 size={16}/><strong>v1</strong><small>Public API version</small></div>
      <div className="metric"><ShieldCheck size={16}/><strong>Scoped</strong><small>API key access</small></div>
      <div className="metric"><Webhook size={16}/><strong>HMAC</strong><small>Webhook test signing</small></div>
      <div className="metric"><Terminal size={16}/><strong>Local</strong><small>SDK and CLI packages</small></div>
    </div>
    <div className="two-grid">
      <Panel>
        <div className="panel-title">API surface</div>
        <div className="panel-subtitle">Routes currently implemented for API-key access.</div>
        <div className="code-block mt-4"><span className="accent">GET</span> /api/v1/me<br/><span className="accent">GET</span> /api/v1/projects<br/><span className="accent">POST</span> /api/v1/projects<br/><span className="accent">GET</span> /api/v1/projects/:id/status<br/><span className="accent">GET</span> /api/v1/usage<br/><span className="gold-text">Authorization:</span> Bearer leo_live_…<br/><span className="green-text">X-Request-ID:</span> returned for API requests</div>
      </Panel>
      <Panel>
        <div className="panel-title">Developer resources</div>
        <div className="data-list mt-4">
          <Link href="/api-keys" className="data-card"><div className="data-icon"><KeyRound size={15}/></div><main><strong>API keys</strong><small>Scoped credentials, expiry and revocation.</small></main><ArrowRight size={13}/></Link>
          <Link href="/developers/agents" className="data-card"><div className="data-icon"><Bot size={15}/></div><main><strong>Agent &amp; Tool Studio</strong><small>Create private agents with approved read-only MCP tools on paid Developer plans.</small></main><ArrowRight size={13}/></Link>
          <Link href="/webhooks" className="data-card"><div className="data-icon"><Webhook size={15}/></div><main><strong>Webhooks</strong><small>Signed test, project-created, deployment and API-usage events.</small></main><ArrowRight size={13}/></Link>
          <Link href="/docs/sdk" className="data-card"><div className="data-icon"><Code2 size={15}/></div><main><strong>TypeScript SDK</strong><small>Braverton TypeScript SDK source for the live v1 API (@braverton/sdk).</small></main><ArrowRight size={13}/></Link>
          <Link href="/cli" className="data-card"><div className="data-icon"><Terminal size={15}/></div><main><strong>Command-line client</strong><small>Authenticate and manage supported project operations.</small></main><ArrowRight size={13}/></Link>
          <Link href="/ide" className="data-card"><div className="data-icon"><Code2 size={15}/></div><main><strong>Web IDE</strong><small>Review the authenticated project editor and safe preview console.</small></main><ArrowRight size={13}/></Link>
          <Link href="/plugins" className="data-card"><div className="data-icon"><ShieldCheck size={15}/></div><main><strong>Plugin registry</strong><small>Trusted metadata only; external code is not executed.</small></main><ArrowRight size={13}/></Link>
        </div>
      </Panel>
    </div>
    <Panel>
      <div className="flex items-start gap-3">
        <div className="data-icon"><Plug size={16}/></div>
        <div className="min-w-0 flex-1">
          <div className="panel-title">Braverton MCP Connector</div>
          <div className="panel-subtitle">Connect Braverton directly to Claude, Cursor or VS Code using remote MCP over Streamable HTTP with OAuth.</div>
          <div className="mt-4 flex flex-wrap items-center gap-2"><div className="code-block min-w-0 flex-1 break-all"><span className="gold-text">MCP endpoint</span><br/>{MCP_ENDPOINT}</div><CopyButton value={MCP_ENDPOINT} label="Copy endpoint"/></div>
          <p className="mt-3 text-sm leading-6 text-zinc-400">Use your connected client to trigger supported project builds, inspect browser checks and manage projects. Read and write access is governed by the OAuth scopes you approve.</p>
          <Link href="/developers/docs#mcp" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-white">Connection setup <ArrowRight size={14}/></Link>
        </div>
      </div>
    </Panel>
    <Panel><div className="panel-title">Braverton CLI sign-in</div><p className="mt-2 text-xs text-zinc-400">Set BRAVERTON_API_KEY in your shell first.</p><div className="code-block mt-3">braverton login --base-url &quot;https://leoos-omega.vercel.app&quot;</div></Panel>
    <IntegrationStudio initialIntegration="cli"/>
  </LEOAppShell>;
}
