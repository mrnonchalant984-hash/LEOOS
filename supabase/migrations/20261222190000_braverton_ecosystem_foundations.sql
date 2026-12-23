-- Braverton ecosystem foundations: learner records, assessments, community, research,
-- venture relationships, and auditable business measurement.
-- All user-owned writes are performed by trusted server routes using service_role.

create table if not exists public.academy_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_slug text not null check (course_slug ~ '^[a-z0-9-]{2,100}$'),
  enrolled_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  unique (user_id, course_slug)
);
create index if not exists academy_enrollments_user_activity_idx
  on public.academy_enrollments(user_id, last_activity_at desc);

create table if not exists public.academy_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_slug text not null,
  lesson_slug text not null check (lesson_slug ~ '^[a-z0-9-]{2,120}$'),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, course_slug, lesson_slug),
  check ((status = 'completed') = (completed_at is not null))
);
create index if not exists academy_lesson_progress_user_course_idx
  on public.academy_lesson_progress(user_id, course_slug);

create table if not exists public.academy_assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_slug text not null,
  assessment_version text not null default '1',
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null default now()
);
create index if not exists academy_assessment_attempts_user_course_idx
  on public.academy_assessment_attempts(user_id, course_slug, submitted_at desc);

create table if not exists public.academy_certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_slug text not null,
  assessment_attempt_id uuid not null references public.academy_assessment_attempts(id),
  public_id text not null unique default ('BRV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (user_id, course_slug)
);
create index if not exists academy_certificates_public_id_idx on public.academy_certificates(public_id);

create table if not exists public.community_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  summary text not null check (char_length(summary) between 20 and 2000),
  project_url text,
  repository_url text,
  status text not null default 'draft' check (status in ('draft','pending_review','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_projects_status_created_idx
  on public.community_projects(status, created_at desc);

create table if not exists public.community_contributions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.community_projects(id) on delete cascade,
  contributor_id uuid not null references auth.users(id) on delete cascade,
  contribution_type text not null check (contribution_type in ('code','design','research','documentation','testing','mentoring','other')),
  description text not null check (char_length(description) between 10 and 2000),
  evidence_url text,
  status text not null default 'submitted' check (status in ('submitted','accepted','declined')),
  created_at timestamptz not null default now()
);
create index if not exists community_contributions_project_idx
  on public.community_contributions(project_id, created_at desc);

create table if not exists public.research_publications (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (char_length(title) between 5 and 200),
  abstract text not null check (char_length(abstract) between 30 and 5000),
  authors jsonb not null default '[]'::jsonb check (jsonb_typeof(authors) = 'array'),
  publication_url text,
  artifact_url text,
  methodology_url text,
  status text not null default 'draft' check (status in ('draft','in_review','published','retracted')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'published') = (published_at is not null))
);
create index if not exists research_publications_status_date_idx
  on public.research_publications(status, published_at desc);

create table if not exists public.research_collaborations (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid references public.research_publications(id) on delete set null,
  partner_name text not null check (char_length(partner_name) between 2 and 160),
  partner_url text,
  scope text not null check (char_length(scope) between 10 and 2000),
  status text not null default 'proposed' check (status in ('proposed','active','completed','cancelled')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.venture_relationships (
  id uuid primary key default gen_random_uuid(),
  organization_name text not null check (char_length(organization_name) between 2 and 180),
  relationship_type text not null check (relationship_type in ('startup_support','partnership','investment','incubation','other')),
  summary text not null check (char_length(summary) between 20 and 3000),
  public_url text,
  status text not null default 'prospective' check (status in ('prospective','active','completed','paused')),
  outcome text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.business_kpi_events (
  id uuid primary key default gen_random_uuid(),
  metric text not null check (metric in ('revenue','subscription_started','subscription_retained','subscription_cancelled','customer_satisfaction','support_resolution','api_adoption','integration_connected','research_published','community_contribution','venture_supported','partnership_completed')),
  subject_id text,
  value numeric(18,4) not null default 1,
  currency text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  occurred_at timestamptz not null default now()
);
create index if not exists business_kpi_events_metric_date_idx
  on public.business_kpi_events(metric, occurred_at desc);

alter table public.academy_enrollments enable row level security;
alter table public.academy_lesson_progress enable row level security;
alter table public.academy_assessment_attempts enable row level security;
alter table public.academy_certificates enable row level security;
alter table public.community_projects enable row level security;
alter table public.community_contributions enable row level security;
alter table public.research_publications enable row level security;
alter table public.research_collaborations enable row level security;
alter table public.venture_relationships enable row level security;
alter table public.business_kpi_events enable row level security;

drop policy if exists "Learners read own enrollments" on public.academy_enrollments;
create policy "Learners read own enrollments" on public.academy_enrollments for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Learners read own lesson progress" on public.academy_lesson_progress;
create policy "Learners read own lesson progress" on public.academy_lesson_progress for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Learners read own assessment attempts" on public.academy_assessment_attempts;
create policy "Learners read own assessment attempts" on public.academy_assessment_attempts for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Learners read own certificates" on public.academy_certificates;
create policy "Learners read own certificates" on public.academy_certificates for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Public can read published community projects" on public.community_projects;
create policy "Public can read published community projects" on public.community_projects for select to anon, authenticated using (status = 'published' or auth.uid() = owner_id);
drop policy if exists "Project owners read contributions" on public.community_contributions;
create policy "Project owners read contributions" on public.community_contributions for select to authenticated using (auth.uid() = contributor_id or exists (select 1 from public.community_projects p where p.id = project_id and p.owner_id = auth.uid()));
drop policy if exists "Public can read published research" on public.research_publications;
create policy "Public can read published research" on public.research_publications for select to anon, authenticated using (status = 'published');
drop policy if exists "Public can read collaborations for published research" on public.research_collaborations;
create policy "Public can read collaborations for published research" on public.research_collaborations for select to anon, authenticated using (status = 'active' and exists (select 1 from public.research_publications p where p.id = publication_id and p.status = 'published'));

revoke all on public.academy_enrollments, public.academy_lesson_progress, public.academy_assessment_attempts, public.academy_certificates from anon, authenticated;
grant select on public.academy_enrollments, public.academy_lesson_progress, public.academy_assessment_attempts, public.academy_certificates to authenticated;
revoke all on public.community_projects, public.community_contributions, public.research_publications, public.research_collaborations, public.venture_relationships, public.business_kpi_events from anon, authenticated;
grant select on public.community_projects, public.community_contributions, public.research_publications, public.research_collaborations to anon, authenticated;
grant all on public.academy_enrollments, public.academy_lesson_progress, public.academy_assessment_attempts, public.academy_certificates, public.community_projects, public.community_contributions, public.research_publications, public.research_collaborations, public.venture_relationships, public.business_kpi_events to service_role;


-- Private intake records for Research, Ventures and Business.
create table if not exists public.research_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 5 and 200),
  abstract text not null check (char_length(abstract) between 30 and 5000),
  research_area text not null check (char_length(research_area) between 2 and 120),
  artifact_url text,
  methodology_url text,
  status text not null default 'submitted' check (status in ('submitted','in_review','accepted','rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_notes text,
  check ((status in ('accepted','rejected')) = (reviewed_at is not null))
);
create index if not exists research_submissions_owner_date_idx on public.research_submissions(user_id, submitted_at desc);

create table if not exists public.venture_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id) on delete cascade,
  organization_name text not null check (char_length(organization_name) between 2 and 180),
  relationship_type text not null check (relationship_type in ('startup_support','partnership','investment','incubation')),
  stage text not null check (char_length(stage) between 2 and 80),
  summary text not null check (char_length(summary) between 30 and 3000),
  website_url text,
  status text not null default 'submitted' check (status in ('submitted','in_review','approved','declined')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_notes text,
  check ((status in ('approved','declined')) = (reviewed_at is not null))
);
create index if not exists venture_applications_owner_date_idx on public.venture_applications(applicant_id, submitted_at desc);

create table if not exists public.business_support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('product_support','billing','enterprise','sales','partnership','other')),
  subject text not null check (char_length(subject) between 5 and 160),
  message text not null check (char_length(message) between 20 and 5000),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists business_support_requests_owner_date_idx on public.business_support_requests(user_id, created_at desc);

alter table public.research_submissions enable row level security;
alter table public.venture_applications enable row level security;
alter table public.business_support_requests enable row level security;
drop policy if exists "Researchers read own submissions" on public.research_submissions;
create policy "Researchers read own submissions" on public.research_submissions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Applicants read own venture applications" on public.venture_applications;
create policy "Applicants read own venture applications" on public.venture_applications for select to authenticated using ((select auth.uid()) = applicant_id);
drop policy if exists "Customers read own support requests" on public.business_support_requests;
create policy "Customers read own support requests" on public.business_support_requests for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.research_submissions, public.venture_applications, public.business_support_requests from anon, authenticated;
grant select on public.research_submissions, public.venture_applications, public.business_support_requests to authenticated;
grant all on public.research_submissions, public.venture_applications, public.business_support_requests to service_role;


-- Link an approved venture application to its durable company relationship record.
alter table public.venture_relationships
  add column if not exists venture_application_id uuid references public.venture_applications(id) on delete set null;
create unique index if not exists venture_relationships_application_unique_idx
  on public.venture_relationships(venture_application_id);


-- Community events and capacity-safe RSVP registration.
create table if not exists public.community_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 160),
  description text not null check (char_length(description) between 20 and 3000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text,
  virtual_url text,
  capacity integer check (capacity is null or capacity between 1 and 10000),
  status text not null default 'draft' check (status in ('draft','published','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (location is not null or virtual_url is not null)
);
create index if not exists community_events_public_schedule_idx
  on public.community_events(status, starts_at) where status = 'published';

create table if not exists public.community_event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.community_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered','cancelled')),
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);
create index if not exists community_event_rsvps_event_status_idx
  on public.community_event_rsvps(event_id, status);
create index if not exists community_event_rsvps_user_date_idx
  on public.community_event_rsvps(user_id, registered_at desc);

alter table public.community_events enable row level security;
alter table public.community_event_rsvps enable row level security;
drop policy if exists "Public can read published community events" on public.community_events;
create policy "Public can read published community events" on public.community_events
  for select to anon, authenticated using (status = 'published');
drop policy if exists "Members read own event registrations" on public.community_event_rsvps;
create policy "Members read own event registrations" on public.community_event_rsvps
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.community_events, public.community_event_rsvps from anon, authenticated;
grant select on public.community_events to anon, authenticated;
grant select on public.community_event_rsvps to authenticated;
grant all on public.community_events, public.community_event_rsvps to service_role;

create or replace function public.register_community_event(p_event_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.community_events%rowtype;
  v_existing public.community_event_rsvps%rowtype;
  v_count integer;
  v_rsvp_id uuid;
  v_has_existing boolean := false;
begin
  select * into v_event from public.community_events where id = p_event_id for update;
  if not found or v_event.status <> 'published' then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;
  if v_event.starts_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'started');
  end if;
  select * into v_existing from public.community_event_rsvps
    where event_id = p_event_id and user_id = p_user_id;
  v_has_existing := found;
  if v_has_existing and v_existing.status = 'registered' then
    return jsonb_build_object('ok', true, 'already_registered', true, 'rsvp_id', v_existing.id);
  end if;
  select count(*) into v_count from public.community_event_rsvps
    where event_id = p_event_id and status = 'registered';
  if v_event.capacity is not null and v_count >= v_event.capacity then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  if v_has_existing then
    update public.community_event_rsvps set status = 'registered', registered_at = now(), updated_at = now()
      where id = v_existing.id returning id into v_rsvp_id;
  else
    insert into public.community_event_rsvps(event_id, user_id) values (p_event_id, p_user_id)
      returning id into v_rsvp_id;
  end if;
  return jsonb_build_object('ok', true, 'already_registered', false, 'rsvp_id', v_rsvp_id);
end;
$$;
revoke all on function public.register_community_event(uuid, uuid) from public, anon, authenticated;
grant execute on function public.register_community_event(uuid, uuid) to service_role;


-- Auditable research peer-review assignments and reviewer submissions.
create table if not exists public.research_review_assignments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.research_submissions(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid not null references auth.users(id) on delete restrict,
  status text not null default 'assigned' check (status in ('assigned','submitted','withdrawn')),
  assigned_at timestamptz not null default now(),
  due_at timestamptz,
  completed_at timestamptz,
  unique (submission_id, reviewer_id),
  check (due_at is null or due_at > assigned_at)
);
create index if not exists research_review_assignments_reviewer_idx
  on public.research_review_assignments(reviewer_id, status, due_at);
create index if not exists research_review_assignments_submission_idx
  on public.research_review_assignments(submission_id, assigned_at desc);

create table if not exists public.research_peer_reviews (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.research_review_assignments(id) on delete cascade,
  overall_score smallint not null check (overall_score between 1 and 5),
  recommendation text not null check (recommendation in ('accept','revise','reject')),
  strengths text not null check (char_length(strengths) between 20 and 3000),
  concerns text not null check (char_length(concerns) between 20 and 3000),
  review_text text not null check (char_length(review_text) between 50 and 5000),
  submitted_at timestamptz not null default now()
);
create index if not exists research_peer_reviews_submitted_idx
  on public.research_peer_reviews(submitted_at desc);

alter table public.research_review_assignments enable row level security;
alter table public.research_peer_reviews enable row level security;
drop policy if exists "Reviewers read own assignments" on public.research_review_assignments;
create policy "Reviewers read own assignments" on public.research_review_assignments
  for select to authenticated using (auth.uid() = reviewer_id);
drop policy if exists "Reviewers read own submitted reviews" on public.research_peer_reviews;
create policy "Reviewers read own submitted reviews" on public.research_peer_reviews
  for select to authenticated using (exists (
    select 1 from public.research_review_assignments a
    where a.id = assignment_id and a.reviewer_id = auth.uid()
  ));
revoke all on public.research_review_assignments, public.research_peer_reviews from anon, authenticated;
grant select on public.research_review_assignments, public.research_peer_reviews to authenticated;
grant all on public.research_review_assignments, public.research_peer_reviews to service_role;


-- Sales and enterprise CRM records are created from authenticated business enquiries.
create table if not exists public.business_leads (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.business_support_requests(id) on delete cascade,
  organization_name text not null check (char_length(organization_name) between 2 and 180),
  stage text not null default 'new' check (stage in ('new','qualified','proposal','negotiation','won','lost')),
  estimated_value numeric(18,2) check (estimated_value is null or estimated_value between 0 and 1000000000000),
  currency text not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  probability smallint not null default 0 check (probability between 0 and 100),
  expected_close_date date,
  owner_user_id uuid references auth.users(id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists business_leads_stage_updated_idx on public.business_leads(stage, updated_at desc);
create index if not exists business_leads_owner_stage_idx on public.business_leads(owner_user_id, stage);

alter table public.business_leads enable row level security;
revoke all on public.business_leads from anon, authenticated;
grant all on public.business_leads to service_role;

create or replace function public.create_business_lead_from_enquiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.category in ('sales','enterprise') then
    insert into public.business_leads(request_id, organization_name, stage)
    values (new.id, left(new.subject, 180), 'new')
    on conflict (request_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists business_enquiry_create_lead on public.business_support_requests;
create trigger business_enquiry_create_lead
  after insert on public.business_support_requests
  for each row execute function public.create_business_lead_from_enquiry();


-- Keep peer-review submission and assignment completion in one transaction.
create or replace function public.submit_research_peer_review(
  p_assignment_id uuid,
  p_reviewer_id uuid,
  p_overall_score smallint,
  p_recommendation text,
  p_strengths text,
  p_concerns text,
  p_review_text text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment public.research_review_assignments%rowtype;
  v_review_id uuid;
begin
  if p_overall_score < 1 or p_overall_score > 5
    or p_recommendation not in ('accept','revise','reject')
    or char_length(p_strengths) not between 20 and 3000
    or char_length(p_concerns) not between 20 and 3000
    or char_length(p_review_text) not between 50 and 5000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  select * into v_assignment from public.research_review_assignments
    where id = p_assignment_id and reviewer_id = p_reviewer_id for update;
  if not found or v_assignment.status <> 'assigned' then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;
  insert into public.research_peer_reviews(
    assignment_id, overall_score, recommendation, strengths, concerns, review_text
  ) values (
    p_assignment_id, p_overall_score, p_recommendation, p_strengths, p_concerns, p_review_text
  ) returning id into v_review_id;
  update public.research_review_assignments
    set status = 'submitted', completed_at = now()
    where id = p_assignment_id and status = 'assigned';
  return jsonb_build_object('ok', true, 'review_id', v_review_id);
end;
$$;
revoke all on function public.submit_research_peer_review(uuid, uuid, smallint, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_research_peer_review(uuid, uuid, smallint, text, text, text, text) to service_role;


-- Founder mentorship requests and scheduled venture support sessions.
create table if not exists public.venture_mentorship_requests (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references auth.users(id) on delete cascade,
  venture_application_id uuid references public.venture_applications(id) on delete set null,
  topic text not null check (char_length(topic) between 5 and 160),
  context text not null check (char_length(context) between 30 and 3000),
  desired_outcome text not null check (char_length(desired_outcome) between 20 and 1000),
  status text not null default 'requested' check (status in ('requested','approved','declined','completed')),
  mentor_id uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_notes text check (review_notes is null or char_length(review_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists venture_mentorship_founder_idx on public.venture_mentorship_requests(founder_id, created_at desc);
create index if not exists venture_mentorship_mentor_idx on public.venture_mentorship_requests(mentor_id, status);

create table if not exists public.venture_mentorship_sessions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.venture_mentorship_requests(id) on delete cascade,
  scheduled_at timestamptz not null,
  duration_minutes smallint not null check (duration_minutes between 15 and 240),
  meeting_url text not null,
  agenda text not null check (char_length(agenda) between 10 and 1000),
  mentor_notes text,
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists venture_mentorship_sessions_request_idx on public.venture_mentorship_sessions(request_id, scheduled_at);

alter table public.venture_mentorship_requests enable row level security;
alter table public.venture_mentorship_sessions enable row level security;
drop policy if exists "Founders and assigned mentors read mentorship requests" on public.venture_mentorship_requests;
create policy "Founders and assigned mentors read mentorship requests" on public.venture_mentorship_requests
  for select to authenticated using (auth.uid() = founder_id or auth.uid() = mentor_id);
drop policy if exists "Founders and assigned mentors read sessions" on public.venture_mentorship_sessions;
create policy "Founders and assigned mentors read sessions" on public.venture_mentorship_sessions
  for select to authenticated using (exists (
    select 1 from public.venture_mentorship_requests r
    where r.id = request_id and (r.founder_id = auth.uid() or r.mentor_id = auth.uid())
  ));
revoke all on public.venture_mentorship_requests, public.venture_mentorship_sessions from anon, authenticated;
grant select on public.venture_mentorship_requests, public.venture_mentorship_sessions to authenticated;
grant all on public.venture_mentorship_requests, public.venture_mentorship_sessions to service_role;

alter table public.community_projects
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null;


-- Persist who reviewed sensitive submissions and moderation decisions.
alter table public.community_contributions
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists review_notes text check (review_notes is null or char_length(review_notes) <= 2000);
alter table public.business_support_requests
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists review_notes text check (review_notes is null or char_length(review_notes) <= 2000);
