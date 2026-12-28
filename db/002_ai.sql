-- Run once in the Supabase SQL editor, after schema.sql.
-- Prerequisites a role demands (for example a licence or an approved work sample) and who has met them.
create table role_prerequisites (tenant_id text not null, role_id text not null, id text not null, title text not null, primary key (tenant_id, role_id, id), foreign key (tenant_id, role_id) references roles);
create table employee_prerequisites (tenant_id text not null, employee_id text not null, role_id text not null, prerequisite_id text not null, state text not null default 'unknown' check (state in ('met','not_met','unknown')),
  primary key (tenant_id, employee_id, role_id, prerequisite_id), foreign key (tenant_id, employee_id) references employees, foreign key (tenant_id, role_id, prerequisite_id) references role_prerequisites);
alter table role_prerequisites enable row level security;
alter table employee_prerequisites enable row level security;
create policy r on role_prerequisites for select using (tenant_id = my_tenant());
create policy w on role_prerequisites for all using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant() and my_role() = 'hr');
create policy r on employee_prerequisites for select using (can_see(tenant_id, employee_id));
create policy w on employee_prerequisites for all using (tenant_id = my_tenant() and my_role() = 'hr') with check (tenant_id = my_tenant() and my_role() = 'hr');
revoke all on role_prerequisites, employee_prerequisites from anon;
grant select, insert, update, delete on role_prerequisites, employee_prerequisites to authenticated, service_role;

-- Switches the active knowledge release in one step, so there is never a moment without one.
alter table knowledge_releases add column activated_at timestamptz;
create function activate_release(rid text) returns void language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from knowledge_releases where id = rid and rejected = 0) then raise exception 'Release cannot be activated'; end if;
  update knowledge_releases set status = 'previous' where status = 'active' and id <> rid;
  update knowledge_releases set status = 'active', activated_at = clock_timestamp() where id = rid;
end $$;
revoke all on function activate_release(text) from public, anon, authenticated;
grant execute on function activate_release(text) to service_role;
