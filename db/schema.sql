-- TalentOS MVP tables. Run once in the Supabase SQL editor on an empty project.
-- Security idea: the database itself checks company and person on every read and write.
-- API routes use the logged-in user's client. Only AI jobs, snapshots and knowledge use the secret key (sb_secret_...).

create table tenants (id text primary key, name text not null);
create table roles (
  id text not null, tenant_id text not null references tenants, title text not null, function text not null, level text not null check (level in ('L1','L2','L3','L4')),
  version int not null default 1, status text not null default 'provisional' check (status in ('provisional','approved')), primary key (tenant_id, id));
create table role_rows (
  tenant_id text not null, role_id text not null, role_version int not null, competency_id text not null, title text not null,
  relevance text not null check (relevance in ('critical','supporting','not_applicable')), expected_level text not null check (expected_level in ('L1','L2','L3','L4')),
  expected_consistency int not null default 3 check (expected_consistency between 1 and 4),
  primary key (tenant_id, role_id, role_version, competency_id), foreign key (tenant_id, role_id) references roles);
create table employees (
  id text not null, tenant_id text not null references tenants, name text not null, manager_id text, role_id text not null, location text,
  primary key (tenant_id, id), foreign key (tenant_id, manager_id) references employees deferrable initially deferred, foreign key (tenant_id, role_id) references roles);
create table app_users ( -- one row per Supabase login
  id uuid primary key references auth.users, tenant_id text not null references tenants, employee_id text, name text not null,
  role text not null check (role in ('employee','manager','hr','admin')), foreign key (tenant_id, employee_id) references employees);

create table conversations (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, author_user_id uuid not null references app_users,
  author_role text not null, date date not null, type text not null check (type in ('one_to_one','monthly','quarterly','project','other')), text text not null, status text not null default 'draft' check (status in ('draft','submitted')),
  created_at timestamptz not null default now(), foreign key (tenant_id, employee_id) references employees);
create table jobs (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, conversation_id uuid not null references conversations, status text not null default 'queued' check (status in ('queued','running','done','failed')),
  error text, created_at timestamptz not null default now());
create unique index one_live_job_per_note on jobs (conversation_id) where status <> 'failed'; -- stops double submit
create table evidence (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, conversation_id uuid not null references conversations,
  version int not null default 1, event_id uuid not null default gen_random_uuid(), possible_same_event_id uuid, event_date date not null, action text not null, outcome text,
  excerpt text not null, excerpt_start int not null, excerpt_end int not null, competency_id text not null, observed_level text, direction text not null check (direction in ('supporting','contrary')),
  had_authority boolean, had_opportunity boolean, quality text not null check (quality in ('insufficient','limited','moderate','strong')), rationale text not null,
  review_state text not null default 'proposed' check (review_state in ('proposed','accepted','rejected','conflict','clarification')),
  check (excerpt_end > excerpt_start), foreign key (tenant_id, employee_id) references employees);
create table evidence_history ( -- the old version is copied here automatically
  id bigint generated always as identity primary key, tenant_id text not null, evidence_id uuid not null, old_row jsonb not null, changed_by uuid, changed_at timestamptz not null default now());
create table questions (id uuid primary key default gen_random_uuid(), tenant_id text not null, conversation_id uuid not null references conversations, text text not null, answer text, skipped boolean not null default false);
create table corrections (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, competency_id text not null, text text not null,
  status text not null default 'open' check (status in ('open','accepted','rejected')), created_at timestamptz not null default now(), foreign key (tenant_id, employee_id) references employees);

create table snapshots ( -- a result is never edited, only a new version is added
  id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, target_role_id text not null, version int not null,
  knowledge_release_id text not null, change_reason text, result jsonb not null, created_at timestamptz not null default now(),
  unique (tenant_id, employee_id, target_role_id, version), foreign key (tenant_id, employee_id) references employees);
create table decisions (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, snapshot_id uuid not null references snapshots, decision text not null check (decision in ('approve','revise','reject','defer')),
  reason text not null check (length(trim(reason)) > 0), decided_by uuid not null references app_users, created_at timestamptz not null default now());
create table panel_notes (id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, target_role_id text not null, text text not null, created_at timestamptz not null default now()); -- HR only
create table interests (tenant_id text not null, employee_id text not null, target_role_id text not null, interest text check (interest in ('interested','not_now','undecided')), primary key (tenant_id, employee_id, target_role_id));
create table actions (
  id uuid primary key default gen_random_uuid(), tenant_id text not null, employee_id text not null, target_role_id text not null, version int not null default 1,
  text text not null, owner text not null, sponsor text not null, review_date date not null, proof text not null, foreign key (tenant_id, employee_id) references employees);

create table knowledge_releases (id text primary key, status text not null default 'staged' check (status in ('staged','active','previous')), imported int not null default 0, rejected int not null default 0, errors jsonb not null default '[]', loaded_at timestamptz not null default now());
create unique index one_active_release on knowledge_releases (status) where status = 'active';
create table knowledge_records (release_id text not null references knowledge_releases, kind text not null, id text not null, data jsonb not null, primary key (release_id, kind, id)); -- competencies, anchors, patterns, rules
create table ai_usage (id uuid primary key default gen_random_uuid(), tenant_id text not null, at timestamptz not null default now(), task text not null, model text not null, input_tokens int not null, output_tokens int not null, cost_usd numeric(10,5) not null, latency_ms int not null, ok boolean not null);
create table audit_log (id bigint generated always as identity primary key, tenant_id text not null, at timestamptz not null default now(), user_id uuid not null, action text not null, target text not null);

-- Who is asking? (read from the login, never from the browser)
create function my_tenant() returns text language sql stable security definer set search_path = public as $$ select tenant_id from app_users where id = auth.uid() $$;
create function my_role() returns text language sql stable security definer set search_path = public as $$ select role from app_users where id = auth.uid() $$;
create function my_employee() returns text language sql stable security definer set search_path = public as $$ select employee_id from app_users where id = auth.uid() $$;
create function can_see(t text, e text) returns boolean language sql stable security definer set search_path = public as $$
  select t = my_tenant() and (my_role() = 'hr' or (my_role() in ('employee','manager') and e = my_employee())
    or (my_role() = 'manager' and exists (select 1 from employees x where x.tenant_id = t and x.id = e and x.manager_id = my_employee()))) $$;
create function can_see_note(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations n where n.id = c and n.tenant_id = my_tenant() and (n.author_user_id = auth.uid() or (n.status = 'submitted' and can_see(n.tenant_id, n.employee_id)))) $$;

create function keep_evidence_history() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.id, new.tenant_id, new.employee_id, new.conversation_id, new.excerpt, new.excerpt_start, new.excerpt_end) is distinct from (old.id, old.tenant_id, old.employee_id, old.conversation_id, old.excerpt, old.excerpt_start, old.excerpt_end)
    then raise exception 'The source of evidence cannot be changed'; end if;
  insert into evidence_history (tenant_id, evidence_id, old_row, changed_by) values (old.tenant_id, old.id, to_jsonb(old), auth.uid());
  new.version := old.version + 1; return new;
end $$;
create trigger evidence_history before update on evidence for each row execute function keep_evidence_history();

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table %I enable row level security', t); end loop; end $$;

-- READ
create policy r on tenants for select using (id = my_tenant());
create policy r on app_users for select using (id = auth.uid());
create policy r on roles for select using (tenant_id = my_tenant());
create policy r on role_rows for select using (tenant_id = my_tenant());
create policy r on employees for select using (can_see(tenant_id, id));
create policy r on conversations for select using (tenant_id = my_tenant() and (author_user_id = auth.uid() or (status = 'submitted' and can_see(tenant_id, employee_id))));
create policy r on jobs for select using (can_see_note(conversation_id));
create policy r on questions for select using (can_see_note(conversation_id));
create policy r on evidence for select using (can_see(tenant_id, employee_id));
create policy r on evidence_history for select using (tenant_id = my_tenant() and my_role() = 'hr');
create policy r on corrections for select using (can_see(tenant_id, employee_id));
create policy r on snapshots for select using (can_see(tenant_id, employee_id));
create policy r on decisions for select using (tenant_id = my_tenant() and my_role() = 'hr');
create policy r on panel_notes for select using (tenant_id = my_tenant() and my_role() = 'hr');
create policy r on interests for select using (can_see(tenant_id, employee_id));
create policy r on actions for select using (can_see(tenant_id, employee_id));
create policy r on knowledge_releases for select using (my_role() = 'admin');
create policy r on ai_usage for select using (tenant_id = my_tenant() and my_role() = 'admin');
create policy r on audit_log for select using (tenant_id = my_tenant() and my_role() in ('admin','hr'));
-- WRITE. No policy means only the server's secret key can write.
create policy w on roles for all using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy w on role_rows for all using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy i on employees for insert with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy u on employees for update using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy i on conversations for insert with check (author_user_id = auth.uid() and author_role = my_role() and status = 'draft' and can_see(tenant_id, employee_id));
create policy u on conversations for update using (author_user_id = auth.uid() and status = 'draft') with check (author_user_id = auth.uid() and author_role = my_role() and can_see(tenant_id, employee_id));
create policy u on evidence for update using (can_see(tenant_id, employee_id) and my_role() in ('manager','hr') and employee_id is distinct from my_employee());
create policy i on corrections for insert with check (tenant_id = my_tenant() and employee_id = my_employee() and status = 'open');
create policy u on corrections for update using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant());
create policy i on decisions for insert with check (tenant_id = my_tenant() and my_role() = 'hr' and decided_by = auth.uid() and exists (select 1 from snapshots s where s.id = snapshot_id and s.tenant_id = my_tenant()));
create policy i on panel_notes for insert with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy i on interests for insert with check (tenant_id = my_tenant() and employee_id = my_employee());
create policy u on interests for update using (tenant_id = my_tenant() and employee_id = my_employee()) with check (tenant_id = my_tenant() and employee_id = my_employee());
create policy u on actions for update using (can_see(tenant_id, employee_id)) with check (can_see(tenant_id, employee_id));
create policy i on audit_log for insert with check (tenant_id = my_tenant() and user_id = auth.uid());

-- Let logged-in users and the server reach the tables. The policies above still decide which rows. Logged-out visitors get nothing.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage on all sequences in schema public to authenticated, service_role;
