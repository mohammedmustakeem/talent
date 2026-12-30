-- Run once in the Supabase SQL editor, after 002_ai.sql.
alter table evidence add column behaviour_id text, add column signal_ids text[] not null default '{}';
alter table knowledge_releases add column production_enabled boolean not null default false, add column report jsonb;
alter table roles add column next_role_id text; -- the normal next role, approved by HR (NR-01)

-- An employee's interest stays private until they share it (HC-01).
alter table interests add column shared boolean not null default false;
drop policy r on interests;
create policy r on interests for select using (tenant_id = my_tenant() and (employee_id = my_employee() or (shared and can_see(tenant_id, employee_id))));

-- A company's OWN rules, next to the TalentOS rules. The Master RAG itself is never changed.
create table company_rules (
  id uuid primary key default gen_random_uuid(), tenant_id text not null references tenants, title text not null check (length(trim(title)) > 0),
  type text not null check (type in ('min_events','min_behaviours','min_quality','needs_outcome','manual','setting')),
  role_id text, competency_id text, config_id text, value text, reason text not null check (length(trim(reason)) > 0),
  status text not null default 'draft' check (status in ('draft','approved','retired')), created_by uuid not null references app_users on delete cascade, approved_by uuid references app_users on delete cascade,
  created_at timestamptz not null default now(), approved_at timestamptz, retired_at timestamptz, foreign key (tenant_id, role_id) references roles);
alter table company_rules enable row level security;
create policy r on company_rules for select using (tenant_id = my_tenant() and my_role() = 'hr');
revoke all on company_rules from anon;
grant select on company_rules to authenticated;
grant select, insert, update, delete on company_rules to service_role;
