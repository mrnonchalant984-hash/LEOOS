export type DocsSection = { heading: string; body: string[] };
export type DocsArticle = { slug: string; title: string; description: string; group: string; sections: DocsSection[] };
export const DOCS_ARTICLES: DocsArticle[] = [
{slug:"getting-started",title:"Getting started",description:"Create an account, open a workspace and begin a project with Bram.",group:"Start here",sections:[
{heading:"Create your account",body:["Create or sign in to your Braverton account. From your dashboard, open the workspace and start a conversation with Bram."]},
{heading:"Start with a clear brief",body:["Describe what you want to build, who it is for and the main outcome. Bram can help clarify the brief and turn it into an implementation plan."]},
{heading:"Review before continuing",body:["Review the proposed scope and project direction before asking Bram to make changes. Keep decisions and requirements visible in the project conversation."]},
{heading:"Your first project",body:["Start a new project from your workspace, describe what you want to create, and review Bram's proposed direction before asking it to build. The project type and available build workflow determine which checks and previews are supported."]}
]},
{slug:"working-with-bram",title:"Working with Bram",description:"Understand Bram's role as Braverton's AI Software Architect and how specialist roles contribute.",group:"Core workspace",sections:[
{heading:"Bram's role",body:["Bram is the central AI Software Architect in Braverton. Bram helps clarify requirements, plan architecture, coordinate specialist tasks and keep project work connected."]},
{heading:"Specialist roles",body:["Bram may use supporting capabilities for planning, implementation, research, quality review, testing and delivery preparation. The tools available depend on the task and the services connected to your workspace."]},
{heading:"Give useful instructions",body:["State the user, goal, essential features, constraints and what a successful result should do. Share relevant files or screenshots when they help explain the task."]},
{heading:"Review proposed changes",body:["Inspect generated code and the available checks. Ask Bram to explain a change or correct it before treating the work as ready."]}
]},
{slug:"projects-and-builds",title:"Projects and builds",description:"How project workspaces, saved files and successful builds fit together.",group:"Build",sections:[
{heading:"Project workspaces",body:["A project groups its brief, source files and related build work. Project limits depend on your plan."]},
{heading:"Build allowance",body:["Paid and free plans include a monthly successful-build allowance. The current allowance is shown on the Pricing page."]},
{heading:"Saved source files",body:["Braverton treats source files as saved only after it can verify that they were persisted to the project. Check the project file list after a build before relying on the result."]},
{heading:"Runtime support and preview limits",body:["HTML, CSS and JavaScript projects can use an isolated browser preview for a root index.html with local CSS and classic JavaScript. Network access and form submission are blocked in that preview.","React + Vite, Vue + Vite, Svelte + Vite and Astro can run source generation and npm build/test checks on an ephemeral runner. Artifact preview publishing is not currently available for these workflows.","Next.js uses the connected GitHub/Vercel deployment workflow. Cloudflare static preview is not a Next.js server runtime.","Backend workflows such as Node.js, Python, PHP, Java, Go, Rust and .NET run finite syntax, validation, test or build checks on ephemeral runners; these jobs do not host persistent application servers.","Expo / React Native uses Expo Go or EAS for native preview and builds, requires a connected Expo account and is separate from browser preview."]},
{heading:"Build troubleshooting",body:["If a build fails, keep the original brief, review the reported error and ask Bram to address the specific failure. Check the saved files and run the relevant verification again before continuing."]}
]},
{slug:"preview-deployment-verification",title:"Preview, deployment and verification",description:"The difference between inspecting a preview, publishing a deployment and verifying the result.",group:"Ship",sections:[
{heading:"Preview",body:["A preview is an environment for inspecting a project before release. A working preview does not mean the project is live for production users.","A preview link does not automatically grant access to your Braverton account or private workspace. Access to those areas remains controlled by sign-in and project permissions."]},
{heading:"Deployment",body:["Deployment publishes a project through a connected hosting provider. The available provider and workflow depend on project type and configuration."]},
{heading:"Verification",body:["Verification means checking the actual result and recording evidence, such as a successful provider status or an accessible deployed URL. Do not treat a generated URL or a queued job as proof of a completed deployment."]},
{heading:"Production checklist",body:["Before publishing, verify that the latest source files are saved, required environment variables are configured, database changes are applied safely, and the hosting provider reports a successful deployment. Open the published URL and check the main user flows."]}
]},
{slug:"developer-api-v1",title:"Developer API v1",description:"API v1 authentication, available scopes and supported endpoints.",group:"Developer",sections:[
{heading:"Base URL and version",body:["The API routes use the /api/v1 path on your Braverton deployment. Use the deployment's configured public domain as the API host."]},
{heading:"Authentication",body:["Send an API key in the Authorization header as a Bearer token. Keep keys in trusted server-side environments and never expose them in browser code or public repositories."]},
{heading:"Scopes",body:["API access is authenticated with a server-side API key. Use only the permissions assigned to that key, and keep write-capable keys in trusted server environments."]},
{heading:"Supported routes",body:["GET /api/v1/me; GET /api/v1/projects; POST /api/v1/projects; GET /api/v1/projects/:id; GET /api/v1/projects/:id/status; GET /api/v1/models; POST /api/v1/messages; GET /api/v1/usage."]},
{heading:"Errors and usage",body:["API responses include an HTTP status and a response body describing the result. Handle non-success status codes, apply reasonable retry limits, and consult your account usage page for current usage information."]}
]},
{slug:"integrations-and-mcp",title:"Integrations and MCP",description:"Connect project services and connect Braverton to compatible AI clients.",group:"Connect",sections:[
{heading:"Project integrations",body:["Connect only the services your project needs. A provider logo or listing does not mean an account is already connected; review the connection status and requested permissions."]},
{heading:"Braverton MCP endpoint",body:["Braverton's hosted MCP endpoint is https://leoos-omega.vercel.app/mcp. Use this HTTPS endpoint when adding Braverton to a compatible MCP client."]},
{heading:"Connect from Claude",body:["For an individual Claude account, open Customize > Connectors, select Add, choose Custom > Web, enter a name such as Braverton, and paste https://leoos-omega.vercel.app/mcp. Select Continue, review the detected authentication method and permissions, complete sign-in or authorization, then select Add. Enable Braverton from the Connectors menu in a conversation. Custom remote MCP connectors are available on Claude Free, Pro, Max, Ultra, Team and Enterprise; Free accounts are limited to one custom connector. Team and Enterprise workspaces may require an Owner or authorized administrator. Official instructions: https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities."]},
{heading:"Connect from ChatGPT",body:["Open ChatGPT on the web. Open Plugins, select the plus button, then Add custom MCP server. Enter Braverton as the name and paste https://leoos-omega.vercel.app/mcp as the public HTTPS endpoint. Configure the authentication method requested by the server, review the risk notice and permissions, create the plugin, and inspect its discovered tools. Start a new conversation, select the Braverton plugin (for example, by typing @), and test a read-only action first. Custom MCP server connections are currently documented for ChatGPT Business and Enterprise/Edu workspaces; workspace permissions apply. Official instructions: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt."]},
{heading:"Permissions and confirmation",body:["Review the permissions requested during connection. The assistant can access only the tools and data exposed by the server and the permissions you approve. Start with read-only tools where possible. Review each write or modify action before approving it; confirmation behavior is controlled by the client, the tool and the action's risk. Disconnect the connector if you no longer want the client to access it."]}
]},
{slug:"deployments",title:"Deployments",description:"Prepare, publish and verify projects through connected hosting providers.",group:"Ship",sections:[
{heading:"Before deployment",body:["Check that source files are saved, required environment variables are configured and the project passes the relevant build checks."]},
{heading:"Connected providers",body:["Braverton can work with supported connected hosting providers. Provider access and project compatibility determine which deployment actions are available."]},
{heading:"Deployment status",body:["A queued or running deployment is not a successful deployment. Confirm the provider reports completion and verify the resulting destination."]},
{heading:"Domains and rollback",body:["Custom domains, DNS settings and rollback options depend on the connected hosting provider. Manage these settings in the provider dashboard and verify the domain after DNS changes have propagated."]}
]},
{slug:"billing-and-plans",title:"Billing and plans",description:"Prepaid plans, Paystack payments, usage limits and hosting terms.",group:"Account",sections:[
{heading:"Prepaid payments",body:["Braverton plans are prepaid through Paystack. Payments do not automatically renew. A plan is updated only after payment verification succeeds."]},
{heading:"Plan limits",body:["Plans define project capacity, successful builds, image credits and seats. See /pricing for the current plan comparison."]},
{heading:"Billing periods",body:["Quarterly payment is 5% off the monthly equivalent. Yearly payment provides 12 months of access for the price of 10 months."]},
{heading:"Hosting",body:["Eligible paid projects include a 90-day hosting trial. Standard hosting is ₦5,000 per month after the trial. Hosting is included after the trial on Pro, Business and Team. Free plan hosting is not included."]},
{heading:"Student discount and refunds",body:["Eligible students can receive 40% off Standard or Pro through Studid, once per Braverton account after successful verification. See the Refund Policy for refund terms."]},
{heading:"Research and image credits",body:["Research is not currently included as a plan entitlement. Image-generation credits are monthly allowances shown in the Pricing comparison and your workspace. Unused monthly credits do not roll over."]}
]},
{slug:"security-and-permissions",title:"Security and permissions",description:"Understand account access, connected credentials and project permissions.",group:"Trust",sections:[
{heading:"Account and project access",body:["Access to projects and connected services should be limited to the account and team members who need it. Review access before sharing a project."]},
{heading:"Connected credentials",body:["Use Braverton's supported connection flows and review each permission request. Never paste secrets into public project files, prompts or screenshots. Disconnect a service from your account when you no longer want it connected."]},
{heading:"MCP permissions",body:["Review the scopes requested by external AI clients. Read access and write access are different; approve write actions only when you understand the effect."]},
{heading:"Security reporting",body:["For account or security concerns, contact Braverton through the published Contact page. Include the affected page or project and a clear description; never include passwords, API keys or other secrets."]}
]},
{slug:"teams",title:"Teams",description:"Shared team projects, seats and role-based access.",group:"Collaboration",sections:[
{heading:"Seats",body:["A seat represents one person with access to a shared Braverton team workspace. The Team plan currently includes five seats."]},
{heading:"Shared projects",body:["Team plans provide shared team projects. Invite teammates through the team controls available in your workspace and review access before sharing project information."]},
{heading:"Roles and permissions",body:["Team access is governed by the roles and controls shown in your workspace. Assign only the access each teammate needs, and review membership when responsibilities change."]},
{heading:"Business plan seats",body:["The Business plan currently includes one seat and is positioned for heavy solo builders and growing products. The Business plan includes one seat. The Team plan includes five seats."]}
]}
];
export function getDocsArticle(slug: string) { return DOCS_ARTICLES.find((article) => article.slug === slug); }
