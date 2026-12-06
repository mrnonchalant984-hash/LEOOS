export type LeoTemplate = {
  id: string;
  name: string;
  type: string;
  description: string;
  pages: string[];
  style: string;
  suitableFor: string[];
};

export const LEO_TEMPLATES: LeoTemplate[] = [
  {id:'atlas-company',name:'Atlas Company',type:'company',description:'Bold corporate site with services, trust proof and contact conversion.',pages:['Home','About','Services','Contact'],style:'Dark editorial with gold accents',suitableFor:['companies','professional services']},
  {id:'folio-pro',name:'Folio Pro',type:'portfolio',description:'Minimal portfolio with case studies, skills and a strong contact CTA.',pages:['Home','Work','About','Contact'],style:'Minimal dark portfolio',suitableFor:['developers','designers','freelancers']},
  {id:'spark-agency',name:'Spark Agency',type:'agency',description:'Conversion-focused agency layout for services and case studies.',pages:['Home','Services','Work','Contact'],style:'Premium glass cards',suitableFor:['creative agencies','marketing teams']},
  {id:'ember-kitchen',name:'Ember Kitchen',type:'restaurant',description:'Food-first restaurant layout with menu, location and reservations.',pages:['Home','Menu','About','Contact'],style:'Warm cinematic restaurant',suitableFor:['restaurants','cafes']},
  {id:'harbor-estates',name:'Harbor Estates',type:'real_estate',description:'Property discovery layout with listings, agents and inquiries.',pages:['Home','Properties','Agents','Contact'],style:'Luxury property editorial',suitableFor:['real estate agencies','property managers']},
  {id:'cartly-store',name:'Cartly Store',type:'ecommerce',description:'Product storefront structure with categories, product detail and checkout-ready UX.',pages:['Home','Shop','Product','Cart'],style:'Clean commerce grid',suitableFor:['retailers','online stores']},
  {id:'digital-vault',name:'Digital Vault',type:'digital_products',description:'Digital product sales layout with product cards and delivery information.',pages:['Home','Products','FAQ','Contact'],style:'Tech marketplace',suitableFor:['creators','digital sellers']},
  {id:'bookwise',name:'Bookwise',type:'booking',description:'Service booking layout with availability-focused calls to action.',pages:['Home','Services','Book','Contact'],style:'Calm scheduling interface',suitableFor:['consultants','salons','service businesses']},
  {id:'circle-members',name:'Circle Members',type:'membership',description:'Membership landing page with plans, benefits and member journey.',pages:['Home','Benefits','Plans','Join'],style:'Community-first dark UI',suitableFor:['communities','clubs']},
  {id:'cloudbase-saas',name:'CloudBase SaaS',type:'saas',description:'SaaS marketing shell with product value, features and pricing.',pages:['Home','Features','Pricing','Docs'],style:'Futuristic product UI',suitableFor:['software products','startups']},
  {id:'ink-journal',name:'Ink Journal',type:'blog',description:'Readable publishing layout for articles, categories and authors.',pages:['Home','Articles','Article','About'],style:'Editorial reading experience',suitableFor:['writers','personal brands']},
  {id:'pulse-magazine',name:'Pulse Magazine',type:'magazine',description:'Multi-category publication layout with featured stories and sections.',pages:['Home','Latest','Categories','About'],style:'Newsroom editorial',suitableFor:['media brands','publications']},
  {id:'commons-forum',name:'Commons Forum',type:'forum',description:'Community entry layout with categories, rules and moderation cues.',pages:['Home','Categories','Community','Rules'],style:'Community dashboard',suitableFor:['communities','discussion platforms']},
  {id:'summit-event',name:'Summit Event',type:'event',description:'Event site for schedules, speakers, tickets and venue information.',pages:['Home','Schedule','Speakers','Tickets'],style:'Event poster energy',suitableFor:['conferences','events']},
  {id:'bright-school',name:'Bright School',type:'school',description:'School information architecture for admissions, programs and contact.',pages:['Home','Programs','Admissions','Contact'],style:'Trustworthy education UI',suitableFor:['schools','training centers']},
  {id:'learnlab',name:'LearnLab',type:'course',description:'Course platform marketing shell for instructors, courses and enrollment.',pages:['Home','Courses','Instructors','Enroll'],style:'Learning platform UI',suitableFor:['educators','course creators']},
  {id:'grace-community',name:'Grace Community',type:'church_ngo',description:'Mission-driven organization layout for programs, events and support.',pages:['Home','About','Programs','Contact'],style:'Human-centered community design',suitableFor:['churches','NGOs']},
  {id:'civic-service',name:'Civic Service',type:'government',description:'Clear public-service layout focused on information and official links.',pages:['Home','Services','Notices','Contact'],style:'Accessible civic interface',suitableFor:['public agencies','civic projects']},
  {id:'launchpad',name:'Launchpad',type:'landing',description:'Single-purpose landing page for an offer, product or campaign.',pages:['Landing'],style:'High-clarity conversion page',suitableFor:['products','campaigns']},
  {id:'resume-modern',name:'Resume Modern',type:'cv',description:'Professional CV layout for experience, education, skills and links.',pages:['Home','Experience','Projects','Contact'],style:'Modern professional',suitableFor:['job seekers','professionals']}
];

/**
 * Turns a curated template into an implementation brief for Bram.
 * The brief is prefilled for user review; it is never submitted automatically.
 */
export function buildTemplateBuildPrompt(template: LeoTemplate): string {
  const typeGuidance: Record<string, string> = {
    company: 'Build a credible company website with a clear value proposition, service detail, trust signals that use only supplied proof, lead capture and contact routing.',
    portfolio: 'Build a personal portfolio with a strong professional introduction, selected work/case studies, skills, experience, about content and clear contact links. Make project cards easy to replace with real work and never invent clients, awards or metrics.',
    agency: 'Build an agency website with service positioning, process, case studies, team or capability sections, qualification-focused lead capture and clear conversion paths.',
    restaurant: 'Build a restaurant website with menu categories, item details, opening-hours and location fields, reservation/contact flow, dietary information where supplied and mobile-first calls to action.',
    real_estate: 'Build a property discovery experience with searchable/filterable listings, property detail pages, agent/contact pathways and clear listing data models. Do not invent available properties or prices.',
    ecommerce: 'Build a storefront with categories, product details, search/filter, cart, checkout-ready flow, order states and clear inventory/price data models. Never claim payments are live unless a real provider integration is configured and verified.',
    digital_products: 'Build a digital product storefront with product detail, purchase flow, delivery/access states, FAQ and creator information. Keep delivery and payment states evidence-based.',
    booking: 'Build a service booking experience with service details, availability selection, customer details, confirmation and cancellation states. Do not imply a booking is confirmed until persisted.',
    membership: 'Build membership pages with benefits, plan comparison, onboarding, account states and gated-content boundaries. Enforce access on the server, not only in the UI.',
    saas: 'Build a SaaS marketing and product shell with feature explanation, pricing presentation, onboarding, authenticated app structure and account/billing states. Do not fake subscription or usage data.',
    blog: 'Build an editorial publishing experience with article index, categories, author metadata, article pages, search and accessible reading typography.',
    magazine: 'Build a publication with featured stories, topic categories, editorial landing pages, article pages and clear content hierarchy.',
    forum: 'Build a community experience with categories, topic/thread views, posting states, reporting/moderation affordances and server-enforced permissions.',
    event: 'Build an event website with event overview, schedule, speakers, venue/accessibility information, registration or ticket pathway and clear event time-zone handling.',
    school: 'Build a school website with programs, admissions information, academic details, announcements and accessible enquiry/contact paths.',
    course: 'Build a course platform experience with course catalogue, curriculum, instructor profiles, enrollment pathway, learner progress states and protected course access.',
    church_ngo: 'Build a mission-led organization website with mission, programs, events, impact information based only on supplied facts, donation/support pathways and contact details.',
    government: 'Build an accessible public-service information site with clear service categories, official notices, eligibility/instruction content and transparent contact paths.',
    landing: 'Build a focused conversion landing page with a clear offer, audience/problem fit, benefits, proof only when supplied, objection handling, FAQ and one primary call to action.',
    cv: 'Build a professional CV/resume site with profile summary, experience, education, skills, selected projects and contact links using only supplied career facts.',
  };
  const pages = template.pages.map((page, index) => `${index + 1}. ${page}`).join('\\n');
  const audience = template.suitableFor.join(', ');
  return [
    `Act as Bram, the lead product architect, senior UX designer and full-stack engineer. Build a production-quality ${template.type.replaceAll('_', ' ')} project using the “${template.name}” template as the starting design direction.`,
    '',
    'PROJECT BRIEF',
    `- Template: ${template.name} (${template.id})`,
    `- Project category: ${template.type.replaceAll('_', ' ')}`,
    `- Starting design direction: ${template.style}`,
    `- Intended audience: ${audience}`,
    `- Foundation: ${template.description}`,
    `- Required initial pages: ${template.pages.join(', ')}`,
    '',
    'PRODUCT AND EXPERIENCE REQUIREMENTS',
    typeGuidance[template.type] || 'Build a complete, coherent product experience appropriate to this project category.',
    '- Create a consistent design system with responsive layouts, typography, spacing, reusable components, useful empty/loading/error states and clear navigation.',
    '- Make every visible control meaningful. Implement real navigation, form validation, state transitions and persistence where the connected backend supports them; remove dead buttons and placeholder interactions.',
    '- Use semantic HTML, keyboard-accessible controls, visible focus states, sufficient contrast, reduced-motion support and mobile-first layouts.',
    '- Write polished, specific interface copy. Do not use lorem ipsum, fake testimonials, fabricated customer logos, invented statistics, fake inventory, fake addresses or fictional contact details.',
    '- Where the user has not supplied business-specific content, use clearly editable, neutral content fields or ask one concise question only when the missing fact blocks implementation.',
    '',
    'ENGINEERING AND QUALITY BAR',
    '- First inspect the current project, files, framework, dependencies, existing design conventions and connected services. Preserve working code and extend the existing project; do not replace the repository or create a disconnected duplicate.',
    '- Produce a short implementation plan, then execute it in this Bram workspace. Create the required pages, components, data models, validation, API/backend integration and responsive styling.',
    '- Follow the project’s existing stack and conventions. Prefer the existing configured Next.js/TypeScript/Tailwind and Supabase patterns when present; do not add a new framework without a concrete need.',
    '- Treat all user input as untrusted. Validate on the server, enforce authentication and authorization server-side, protect secrets in environment variables, and never expose service-role keys or private credentials in client code.',
    '- Add appropriate metadata, page titles/descriptions, canonical/robots behavior where relevant, social preview metadata, sitemap/robots updates when applicable and structured data only when accurate.',
    '- Add or update meaningful tests for key user journeys, validation, authorization and important business logic. Run the available lint, typecheck, tests and production build; fix failures caused by the implementation.',
    '- Do not claim a feature, integration, test, build or deployment succeeded without the corresponding tool result and readback evidence. Clearly report anything blocked by missing credentials, provider setup or unavailable services.',
    '',
    'EXECUTION INSTRUCTIONS',
    '1. Inspect the existing project and identify its current state before changing files.',
    '2. Summarize the proposed scope and any truly blocking unknowns briefly; use sensible defaults for non-blocking details.',
    '3. Implement the complete first version—not just a mockup or static landing page—in the current project workspace.',
    '4. Verify the implementation with the available checks and inspect the resulting files/preview.',
    '5. Report exactly what was changed, what was tested, what remains blocked and the next actionable step. Do not deploy unless explicitly requested.',
    '',
    'Start by inspecting the current project and then implement this template as a cohesive, maintainable, production-ready first release. Keep all work attached to this Bram chat and its active project.'
  ].join('\\n');
}
