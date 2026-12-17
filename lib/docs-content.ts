export type DocsSection = { heading: string; body: string[] };
export type DocsArticle = { slug: string; title: string; description: string; group: string; sections: DocsSection[] };
export const DOCS_ARTICLES: DocsArticle[] = [
{slug:"getting-started",title:"Getting started",description:"Create an account, open a workspace and begin a project with Bram.",group:"Start here",sections:[
{heading:"Create your account",body:["Create or sign in to your Braverton account, then open the workspace. [PLACEHOLDER: add exact onboarding steps and screenshots.]"]},
{heading:"Start with a clear brief",body:["Describe what you want to build, who it is for and the main outcome. Bram can help clarify the brief and turn it into an implementation plan."]},
{heading:"Review before continuing",body:["Review the proposed scope and project direction before asking Bram to make changes. Keep decisions and requirements visible in the project conversation."]},
{heading:"Your first project",body:["[PLACEHOLDER: document the exact project creation flow, supported project types and first-build steps.]"]}
]},
{slug:"working-with-bram",title:"Working with Bram",description:"Understand Bram's role as Braverton's AI Software Architect and how specialist roles contribute.",group:"Core workspace",sections:[
{heading:"Bram's role",body:["Bram is the central AI Software Architect in Braverton. Bram helps clarify requirements, plan architecture, coordinate specialist tasks and keep project work connected."]},
{heading:"Specialist roles",body:["Depending on the task and available tools, specialist roles can support planning, implementation, research, quality review, testing and delivery preparation. [PLACEHOLDER: confirm the production role catalogue and exact permissions.]"]},
{heading:"Give useful instructions",body:["State the user, goal, essential features, constraints and what a successful result should do. Share relevant files or screenshots when they help explain the task."]},
{heading:"Review proposed changes",body:["Inspect generated code and the available checks. Ask Bram to explain a change or correct it before treating the work as ready."]}
]},
{slug:"projects-and-builds",title:"Projects and builds",description:"How project workspaces, saved files and successful builds fit together.",group:"Build",sections:[
{heading:"Project workspaces",body:["A project groups its brief, source files and related build work. Project limits depend on your plan."]},
{heading:"Build allowance",body:["Paid and free plans include a monthly successful-build allowance. The current allowance is shown on the Pricing page."]},
{heading:"Saved source files",body:["A build should be treated as saved only when Braverton can verify the persisted project files. [PLACEHOLDER: add supported file types, size limits and recovery behavior.]"]},
{heading:"Runtime support and preview limits",body:["HTML, CSS and JavaScript projects can use an isolated browser preview for a root index.html with local CSS and classic JavaScript. Network access and form submission are blocked in that preview.","React + Vite, Vue + Vite, Svelte + Vite and Astro can run source generation and npm build/test checks on an ephemeral runner. Artifact preview publishing is not currently available for these workflows.","Next.js uses the connected GitHub/Vercel deployment workflow. Cloudflare static preview is not a Next.js server runtime.","Backend workflows such as Node.js, Python, PHP, Java, Go, Rust and .NET run finite syntax, validation, test or build checks on ephemeral runners; these jobs do not host persistent application servers.","Expo / React Native uses Expo Go or EAS for native preview and builds, requires a connected Expo account and is separate from browser preview."]},
{heading:"Build troubleshooting",body:["If a build fails, use the error shown in the workspace and preserve the project brief. [PLACEHOLDER: add recovery steps, retry rules and support escalation path.]"]}
]},
{slug:"preview-deployment-verification",title:"Preview, deployment and verification",description:"The difference between inspecting a preview, publishing a deployment and verifying the result.",group:"Ship",sections:[
{heading:"Preview",body:["A preview is an environment for inspecting a project before release. A working preview does not mean the project is live for production users.","A preview link does not automatically grant access to your Braverton account or private workspace. Access to those areas remains controlled by sign-in and project permissions."]},
{heading:"Deployment",body:["Deployment publishes a project through a connected hosting provider. The available provider and workflow depend on project type and configuration."]},
{heading:"Verification",body:["Verification means checking the actual result and recording evidence, such as a successful provider status or an accessible deployed URL. Do not treat a generated URL or a queued job as proof of a completed deployment."]},
{heading:"Production checklist",body:["[PLACEHOLDER: add environment-variable, domain, database migration, security and rollback checklist.]"]}
]},
{slug:"developer-api-v1",title:"Developer API v1",description:"API v1 authentication, available scopes and supported endpoints.",group:"Developer",sections:[
{heading:"Base URL and version",body:["The public API is available under /api/v1. [PLACEHOLDER: confirm canonical production API base URL.]"]},
{heading:"Authentication",body:["Send an API key in the Authorization header as a Bearer token. Keep keys in trusted server-side environments and never expose them in browser code or public repositories."]},
{heading:"Scopes",body:["Read endpoints expose account, project and usage information. Project creation and message submission require write access. [PLACEHOLDER: provide the authoritative scope names and scope-to-route matrix.]"]},
{heading:"Supported routes",body:["GET /api/v1/me; GET /api/v1/projects; POST /api/v1/projects; GET /api/v1/projects/:id; GET /api/v1/projects/:id/status; GET /api/v1/models; POST /api/v1/messages; GET /api/v1/usage."]},
{heading:"Errors and usage",body:["[PLACEHOLDER: document rate limits, error response schema, request IDs, model billing and token accounting.]"]}
]},
{slug:"integrations-and-mcp",title:"Integrations and MCP",description:"Connect project services and connect Braverton to compatible AI clients.",group:"Connect",sections:[
{heading:"Project integrations",body:["Connect only the services your project needs. A provider logo or listing does not mean an account is already connected; review the connection status and requested permissions."]},
{heading:"Braverton MCP endpoint",body:["Braverton exposes an MCP endpoint at https://leoos-omega.vercel.app/mcp. [PLACEHOLDER: replace with the canonical custom-domain endpoint after braverton.com.ng is configured.]"]},
{heading:"Connect from Claude",body:["For an individual Claude account, open Customize > Connectors, select Add, choose Custom > Web, enter a name such as Braverton, and paste https://leoos-omega.vercel.app/mcp. Select Continue, review the detected authentication method and permissions, complete sign-in or authorization, then select Add. Enable Braverton from the Connectors menu in a conversation. Custom remote MCP connectors are available on Claude Free, Pro, Max, Ultra, Team and Enterprise; Free accounts are limited to one custom connector. Team and Enterprise workspaces may require an Owner or authorized administrator. Official instructions: https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities."]},
{heading:"Connect from ChatGPT",body:["Open ChatGPT on the web. Open Plugins, select the plus button, then Add custom MCP server. Enter Braverton as the name and paste https://leoos-omega.vercel.app/mcp as the public HTTPS endpoint. Configure the authentication method requested by the server, review the risk notice and permissions, create the plugin, and inspect its discovered tools. Start a new conversation, select the Braverton plugin (for example, by typing @), and test a read-only action first. Custom MCP server connections are currently documented for ChatGPT Business and Enterprise/Edu workspaces; workspace permissions apply. Official instructions: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt."]},
{heading:"Permissions and confirmation",body:["Review the permissions requested during connection. The assistant can access only the tools and data exposed by the server and the permissions you approve. Start with read-only tools where possible. Review each write or modify action before approving it; confirmation behavior is controlled by the client, the tool and the action's risk. Disconnect the connector if you no longer want the client to access it."]}
]},
{slug:"deployments",title:"Deployments",description:"Prepare, publish and verify projects through connected hosting providers.",group:"Ship",sections:[
{heading:"Before deployment",body:["Check that source files are saved, required environment variables are configured and the project passes the relevant build checks."]},
{heading:"Connected providers",body:["Braverton can work with supported connected hosting providers. Provider access and project compatibility determine which deployment actions are available."]},
{heading:"Deployment status",body:["A queued or running deployment is not a successful deployment. Confirm the provider reports completion and verify the resulting destination."]},
{heading:"Domains and rollback",body:["[PLACEHOLDER: document custom-domain setup, DNS requirements, rollback support and deployment retention.]"]}
]},
{slug:"billing-and-plans",title:"Billing and plans",description:"Prepaid plans, Paystack payments, usage limits and hosting terms.",group:"Account",sections:[
{heading:"Prepaid payments",body:["Braverton plans are prepaid through Paystack. Payments do not automatically renew. A plan is updated only after payment verification succeeds."]},
{heading:"Plan limits",body:["Plans define project capacity, successful builds, image credits and seats. See /pricing for the current plan comparison."]},
{heading:"Billing periods",body:["Quarterly payment is 5% off the monthly equivalent. Yearly payment provides 12 months of access for the price of 10 months."]},
{heading:"Hosting",body:["Eligible projects include a 90-day hosting trial. Standard hosting is ₦5,000 per month after the trial. Hosting is included after the trial on Pro, Business and Team. [PLACEHOLDER: confirm Free plan hosting terms.]"]},
{heading:"Student discount and refunds",body:["Eligible students can receive 40% off Standard or Pro through Studid, once per account. [PLACEHOLDER: confirm how long the discount remains active and when re-verification is required.] See the Refund Policy for refund terms."]},
{heading:"Research and image credits",body:["[PLACEHOLDER: confirm Research availability separately for Free, Standard, Pro, Business and Team. Do not imply every plan includes Research until the entitlement matrix is verified.] Image credits are monthly allowances for image generation. [PLACEHOLDER: confirm credit consumption for failed generations, retries, edits, variations and unused-credit rollover.]"]}
]},
{slug:"security-and-permissions",title:"Security and permissions",description:"Understand account access, connected credentials and project permissions.",group:"Trust",sections:[
{heading:"Account and project access",body:["Access to projects and connected services should be limited to the account and team members who need it. Review access before sharing a project."]},
{heading:"Connected credentials",body:["Use Braverton's supported connection flows. Do not paste secrets into public project files, prompts or screenshots. [PLACEHOLDER: document credential encryption, retention and revocation behavior.]"]},
{heading:"MCP permissions",body:["Review the scopes requested by external AI clients. Read access and write access are different; approve write actions only when you understand the effect."]},
{heading:"Security reporting",body:["[PLACEHOLDER: add security contact, vulnerability disclosure process, data retention policy and incident response commitments.]"]}
]},
{slug:"teams",title:"Teams",description:"Shared team projects, seats and role-based access.",group:"Collaboration",sections:[
{heading:"Seats",body:["A seat represents one person with access to a shared Braverton team workspace. The Team plan currently includes five seats."]},
{heading:"Shared projects",body:["Team plans include shared team projects and role-based access. [PLACEHOLDER: describe how invitations and project ownership work.]"]},
{heading:"Roles and permissions",body:["Role-based access controls what team members can view or change. [PLACEHOLDER: provide exact role names, permissions for projects/files/billing/integrations, invitation approval flow and owner-transfer rules. Do not publish a role list until it matches enforced application permissions.]"]},
{heading:"Business plan seats",body:["The Business plan currently includes one seat and is positioned for heavy solo builders and growing products. [PLACEHOLDER: confirm whether additional seats should be offered and how they would be priced.]"]}
]}
];
export function getDocsArticle(slug: string) { return DOCS_ARTICLES.find((article) => article.slug === slug); }
