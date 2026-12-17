import { CustomerConnectionsManager } from "@/components/CustomerConnectionsManager";
import { McpConnectionManager } from "@/components/McpConnectionManager";
import { getUserAccess, isPlatformOwner } from "@/lib/auth";
export default async function IntegrationsPage(){
 const access=await getUserAccess();
 const showTechnicalDetails=Boolean(access&&(isPlatformOwner(access.profile)||access.profile?.role==="support_admin"));
 const origin=(process.env.NEXT_PUBLIC_SITE_URL||"https://leoos-omega.vercel.app").replace(/\/$/,"");
 const mcpUrl=process.env.MCP_PUBLIC_URL||origin+"/mcp";
 return <main className="min-h-screen bg-[#080810] px-5 py-14 text-white sm:px-8"><div className="mx-auto max-w-6xl"><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Braverton connections</p><h1 className="mt-4 text-4xl font-semibold tracking-tight">Connect the services your projects need.</h1><p className="mt-4 max-w-3xl text-sm leading-7 text-zinc-400">Connect accounts you own and choose the permissions Braverton can use. Google Gemini is the configured AI provider that powers Bram. Connections to OpenAI or Claude, where available, are for your own project workflows or external AI clients; they do not change Bram’s platform provider.</p><CustomerConnectionsManager showTechnicalDetails={showTechnicalDetails}/><McpConnectionManager configuredBravertonMcpUrl={mcpUrl} showTechnicalDetails={showTechnicalDetails}/></div></main>;
}
