-- =====================================================================================
-- Dastoor dashboard · Supabase database
-- Run this whole file once in Supabase → SQL Editor → New query → Run.
-- It is safe to run again later (after an update): it only adds what is missing.
--
-- Every table is `id text primary key, data jsonb` and holds one record of the app
-- (see src/data/types.ts). A few fields are copied into real columns so the
-- row-level security rules below can check them quickly.
-- =====================================================================================

-- ---------- people (one row per sign-in, linked to Supabase Auth) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists role text generated always as (data->>'role') stored;
alter table public.profiles add column if not exists active boolean generated always as (coalesce((data->>'active')::boolean, true)) stored;
alter table public.profiles add column if not exists phone text generated always as (data->>'phone') stored;
alter table public.profiles enable row level security;

-- ---------- towns and high-rises (added and removed in Inventory) ----------
-- Created once with the three projects the dashboard started with. Running this file again never puts back
-- a project that was deleted in the dashboard.
do $$
begin
  if to_regclass('public.sales_projects') is null then
    create table public.sales_projects (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
    insert into public.sales_projects (id, data) values
      ('fh', '{"id":"fh","name":"Faisal Hills","developer":"Faisal Town (Pvt) Ltd","kind":"plots","location":"Faisal Hills, Islamabad – Rawalpindi","hasMap":true,"createdAt":"2025-01-01T00:00:00.000Z"}'),
      ('fj', '{"id":"fj","name":"Faisal Jewel","developer":"Zedem Properties","kind":"tower","location":"Faisal Town, Islamabad","createdAt":"2025-01-01T00:00:01.000Z"}'),
      ('hr', '{"id":"hr","name":"The Hills Residences","developer":"Square Four Developments","kind":"tower","location":"Faisal Hills","createdAt":"2025-01-01T00:00:02.000Z"}');
  end if;
end $$;

-- ---------- the app's other records ----------
do $$
declare t text;
begin
  foreach t in array array['leads','activities','tasks','chats','rules','notifications','price_list','tower_units','unit_overrides',
                           'plans','approvals','docs','expense_projects','project_expenses','office_expenses',
                           'sales_projects','investors','bills'] loop
    execute format('create table if not exists public.%I (id text primary key, data jsonb not null, updated_at timestamptz not null default now())', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

alter table public.leads             add column if not exists assigned_to  text generated always as (data->>'assignedTo') stored;
alter table public.leads             add column if not exists added_by     text generated always as (data->>'addedBy') stored;
alter table public.leads             add column if not exists phone        text generated always as (data->>'phone') stored;
alter table public.activities        add column if not exists user_id      text generated always as (data->>'userId') stored;
alter table public.activities        add column if not exists lead_id      text generated always as (data->>'leadId') stored;
alter table public.tasks             add column if not exists user_id      text generated always as (data->>'userId') stored;
alter table public.chats             add column if not exists lead_id      text generated always as (data->>'leadId') stored;
alter table public.notifications     add column if not exists recipient    text generated always as (data->>'to') stored;
alter table public.plans             add column if not exists created_by   text generated always as (data->>'createdBy') stored;
alter table public.approvals         add column if not exists requested_by text generated always as (data->>'requestedBy') stored;
alter table public.expense_projects  add column if not exists manager_id   text generated always as (data->>'managerId') stored;
alter table public.project_expenses  add column if not exists project_id   text generated always as (data->>'projectId') stored;
alter table public.expense_projects  add column if not exists investor_id  text generated always as (data->>'investorId') stored;
alter table public.investors         add column if not exists auth_id      text generated always as (data->>'authId') stored;
alter table public.investors         add column if not exists phone        text generated always as (data->>'phone') stored;
alter table public.bills             add column if not exists created_by   text generated always as (data->>'createdBy') stored;

create index if not exists leads_assigned_idx  on public.leads (assigned_to);
create index if not exists leads_added_idx     on public.leads (added_by);
create index if not exists leads_phone_idx     on public.leads (phone);
create index if not exists act_user_idx        on public.activities (user_id);
create index if not exists act_lead_idx        on public.activities (lead_id);
create index if not exists tasks_user_idx      on public.tasks (user_id);
create index if not exists chats_lead_idx      on public.chats (lead_id);
create index if not exists notif_recipient_idx on public.notifications (recipient);
create index if not exists plans_creator_idx   on public.plans (created_by);
create index if not exists pe_project_idx      on public.project_expenses (project_id);
create index if not exists ep_manager_idx      on public.expense_projects (manager_id);
create index if not exists profiles_phone_idx  on public.profiles (phone);
create index if not exists ep_investor_idx     on public.expense_projects (investor_id);
create index if not exists investors_auth_idx  on public.investors (auth_id);

-- keep updated_at current
create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
do $$
declare t text;
begin
  foreach t in array array['profiles','leads','activities','tasks','chats','rules','notifications','price_list','tower_units','unit_overrides',
                           'plans','approvals','docs','expense_projects','project_expenses','office_expenses',
                           'sales_projects','investors','bills'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch()', t);
  end loop;
end $$;

-- ---------- who is asking ----------
-- The role of the signed-in person, or null if they have no active dashboard account.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;
create or replace function public.me() returns text language sql stable as $$ select auth.uid()::text $$;
create or replace function public.is_boss() returns boolean language sql stable as $$ select coalesce(public.my_role() in ('owner','manager'), false) $$;

-- ---------- sign-in helpers ----------
-- Lets people sign in with their mobile number: finds the email of an active account (staff first, then investors).
create or replace function public.email_for_login(p text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select data->>'email' from public.profiles where phone = p and active limit 1),
    (select data->>'loginEmail' from public.investors where phone = p and coalesce((data->>'active')::boolean, true) limit 1))
$$;
grant execute on function public.email_for_login(text) to anon, authenticated;

-- ---------- investors ----------
-- An investor has a sign-in but no staff profile, so none of the rules below give them any table or file.
-- Everything they may see comes from this one function: their own account (without the owner's private notes),
-- the construction projects marked as theirs, and what was spent on those projects. It is read-only.
create or replace function public.investor_portal() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'investor', i.data - 'notes' - 'password' - 'createdBy',
    'projects', coalesce((select jsonb_agg(p.data - 'managerId') from public.expense_projects p where p.investor_id = i.id), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(e.data - 'enteredBy' - 'receiptId' - 'vendor')
                          from public.project_expenses e
                          where e.project_id in (select p.id from public.expense_projects p where p.investor_id = i.id)), '[]'::jsonb))
  from public.investors i
  where i.auth_id = auth.uid()::text and coalesce((i.data->>'active')::boolean, true)
  limit 1
$$;
revoke execute on function public.investor_portal() from public, anon;
grant execute on function public.investor_portal() to authenticated;

-- Agents only see their own leads; this tells them a number already exists (and whose it is) before they save.
create or replace function public.lead_by_phone(p text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_role() is null then null else (
    select jsonb_build_object('id', id, 'name', data->>'name', 'source', data->>'source', 'assignedTo', data->>'assignedTo')
    from public.leads where phone = p order by data->>'createdAt' limit 1) end
$$;
revoke execute on function public.lead_by_phone(text) from anon;

-- The very first person to sign up (create the first user in Supabase → Authentication) becomes the owner.
-- Everyone after that is created by the owner from Settings → Team accounts.
create or replace function public.first_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles) then
    insert into public.profiles (id, data) values (new.id, jsonb_build_object(
      'id', new.id::text, 'name', coalesce(new.raw_user_meta_data->>'name', initcap(split_part(new.email, '@', 1))),
      'role', 'owner', 'email', lower(new.email), 'phone', coalesce(new.phone, ''), 'color', '#B8963E',
      'onDuty', true, 'active', true, 'discountLimit', 999999, 'joined', now(), 'capacity', 25));
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.first_owner();

-- ---------- guards ----------
-- Only the owner may change someone's role, access, discount limit or email. Passwords are never stored here.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.data = new.data - 'password';
  if auth.uid() is null or tg_op = 'INSERT' then return new; end if; -- server (service key) or SQL editor; no one else may insert (no policy)
  if coalesce(public.my_role(), '') <> 'owner' and (
       new.data->>'role' is distinct from old.data->>'role' or new.data->>'active' is distinct from old.data->>'active'
    or new.data->>'discountLimit' is distinct from old.data->>'discountLimit' or new.data->>'email' is distinct from old.data->>'email') then
    raise exception 'Only the owner can change roles, access or discount limits';
  end if;
  if new.data->>'id' is distinct from new.id::text then new.data = new.data || jsonb_build_object('id', new.id::text); end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before insert or update on public.profiles for each row execute function public.guard_profile();

-- Only the owner may approve or decline a plan that is waiting for approval.
create or replace function public.guard_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(public.my_role(), '') = 'owner' then return new; end if;
  if tg_op = 'INSERT' then
    if new.data->>'status' = 'issued' and (new.data->>'discount')::numeric > 0 then
      -- the app decides "issued" from the agent's limit; re-check it here
      if (new.data->>'discount')::numeric > coalesce((select (p.data->>'discountLimit')::numeric from public.profiles p where p.id = auth.uid()), 0)
         + coalesce((select (pl.data->>'discount')::numeric from public.price_list pl where pl.data->>'projectId' = new.data->>'projectId' and pl.data->>'category' = new.data->>'category' limit 1), 0) then
        new.data = new.data || '{"status":"pending"}';
      end if;
    end if;
  elsif new.data->>'status' is distinct from old.data->>'status' then
    raise exception 'Only the owner can approve or decline a plan';
  end if;
  return new;
end $$;
drop trigger if exists guard_plan on public.plans;
create trigger guard_plan before insert or update on public.plans for each row execute function public.guard_plan();

-- A second lead with a number that is already in the CRM is flagged as a possible duplicate for the owner.
create or replace function public.lead_dedupe() returns trigger
language plpgsql security definer set search_path = public as $$
declare orig text;
begin
  if coalesce(new.data->>'duplicateOf', '') = '' then
    select id into orig from public.leads where phone = new.data->>'phone' and id <> new.id order by data->>'createdAt' limit 1;
    if orig is not null then
      new.data = new.data || jsonb_build_object('duplicateOf', orig, 'assignedTo', null);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists lead_dedupe on public.leads;
create trigger lead_dedupe before insert on public.leads for each row execute function public.lead_dedupe();

-- ---------- row-level security (who may read and change what) ----------
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'dastoor:%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- people: everyone on the team can see the team; the owner and manager edit (guard_profile limits what managers can change)
create policy "dastoor: read team"   on public.profiles for select to authenticated using (public.my_role() is not null);
create policy "dastoor: edit team"   on public.profiles for update to authenticated using (public.is_boss()) with check (public.is_boss());

-- leads: owner and manager see all; agents see leads assigned to them or added by them
create policy "dastoor: read leads"   on public.leads for select to authenticated using (public.is_boss() or assigned_to = public.me() or added_by = public.me());
create policy "dastoor: add leads"    on public.leads for insert to authenticated with check (public.my_role() in ('owner','manager','agent'));
create policy "dastoor: edit leads"   on public.leads for update to authenticated using (public.is_boss() or assigned_to = public.me() or added_by = public.me()) with check (public.my_role() in ('owner','manager','agent'));
create policy "dastoor: remove leads" on public.leads for delete to authenticated using (public.is_boss());

-- activity log: anyone writes their own entries; nobody edits or deletes them
create policy "dastoor: read log" on public.activities for select to authenticated using (
  public.is_boss() or user_id = public.me()
  or lead_id in (select id from public.leads where assigned_to = public.me() or added_by = public.me()));
create policy "dastoor: write log" on public.activities for insert to authenticated with check (public.my_role() is not null and (user_id is null or user_id = public.me()));

-- follow-ups and calendar
create policy "dastoor: read tasks"   on public.tasks for select to authenticated using (public.is_boss() or user_id = public.me());
create policy "dastoor: add tasks"    on public.tasks for insert to authenticated with check (public.my_role() is not null);
create policy "dastoor: edit tasks"   on public.tasks for update to authenticated using (public.is_boss() or user_id = public.me());
create policy "dastoor: remove tasks" on public.tasks for delete to authenticated using (public.is_boss() or user_id = public.me());

-- WhatsApp messages: follow the lead
create policy "dastoor: read chats" on public.chats for select to authenticated using (public.is_boss() or lead_id in (select id from public.leads where assigned_to = public.me() or added_by = public.me()));
create policy "dastoor: add chats"  on public.chats for insert to authenticated with check (public.is_boss() or lead_id in (select id from public.leads where assigned_to = public.me() or added_by = public.me()));
create policy "dastoor: edit chats" on public.chats for update to authenticated using (public.is_boss() or lead_id in (select id from public.leads where assigned_to = public.me() or added_by = public.me()));

-- assignment rules
create policy "dastoor: read rules"  on public.rules for select to authenticated using (public.my_role() is not null);
create policy "dastoor: write rules" on public.rules for all to authenticated using (public.is_boss()) with check (public.is_boss());

-- notifications: you read your own; anyone can notify anyone
create policy "dastoor: read notifications"   on public.notifications for select to authenticated using (recipient = public.me());
create policy "dastoor: send notifications"   on public.notifications for insert to authenticated with check (public.my_role() is not null);
create policy "dastoor: mark notifications"   on public.notifications for update to authenticated using (recipient = public.me());
create policy "dastoor: remove notifications" on public.notifications for delete to authenticated using (recipient = public.me());

-- price list: the owner sets prices
create policy "dastoor: read prices"  on public.price_list for select to authenticated using (public.my_role() is not null);
create policy "dastoor: write prices" on public.price_list for all to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');

-- shops and apartments; plot / unit status changes
create policy "dastoor: read units"     on public.tower_units for select to authenticated using (public.my_role() is not null);
create policy "dastoor: write units"    on public.tower_units for all to authenticated using (public.my_role() in ('owner','admin')) with check (public.my_role() in ('owner','admin'));
create policy "dastoor: read status"    on public.unit_overrides for select to authenticated using (public.my_role() is not null);
create policy "dastoor: add status"     on public.unit_overrides for insert to authenticated with check (public.my_role() in ('owner','manager','agent','admin'));
create policy "dastoor: change status"  on public.unit_overrides for update to authenticated using (public.my_role() in ('owner','manager','agent','admin'));
create policy "dastoor: remove status"  on public.unit_overrides for delete to authenticated using (public.my_role() in ('owner','admin'));

-- payment plans and discount approvals
create policy "dastoor: read plans"  on public.plans for select to authenticated using (public.my_role() in ('owner','manager','admin') or created_by = public.me());
create policy "dastoor: add plans"   on public.plans for insert to authenticated with check (public.my_role() in ('owner','manager','agent') and created_by = public.me());
create policy "dastoor: edit plans"  on public.plans for update to authenticated using (public.my_role() = 'owner' or created_by = public.me());
create policy "dastoor: read approvals" on public.approvals for select to authenticated using (public.my_role() = 'owner' or requested_by = public.me());
create policy "dastoor: ask approval"   on public.approvals for insert to authenticated with check (requested_by = public.me());
create policy "dastoor: decide"         on public.approvals for update to authenticated using (public.my_role() = 'owner');

-- documents
create policy "dastoor: read docs"   on public.docs for select to authenticated using (public.my_role() in ('owner','manager','agent','admin'));
create policy "dastoor: add docs"    on public.docs for insert to authenticated with check (public.my_role() in ('owner','manager','agent','admin'));
create policy "dastoor: edit docs"   on public.docs for update to authenticated using (public.my_role() in ('owner','manager','admin'));
create policy "dastoor: remove docs" on public.docs for delete to authenticated using (public.my_role() = 'owner');

-- construction projects: the owner sees all; a project manager sees only their own projects
create policy "dastoor: read projects"  on public.expense_projects for select to authenticated using (public.my_role() = 'owner' or manager_id = public.me());
create policy "dastoor: write projects" on public.expense_projects for all to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');
create policy "dastoor: site spend" on public.project_expenses for all to authenticated
  using (public.my_role() = 'owner' or project_id in (select id from public.expense_projects where manager_id = public.me()))
  with check (public.my_role() = 'owner' or project_id in (select id from public.expense_projects where manager_id = public.me()));

-- office expenses: owner and admin
create policy "dastoor: office spend" on public.office_expenses for all to authenticated using (public.my_role() in ('owner','admin')) with check (public.my_role() in ('owner','admin'));

-- towns and high-rises: the team sees them; the owner and admin add, change and remove them
create policy "dastoor: read sales projects"  on public.sales_projects for select to authenticated using (public.my_role() is not null);
create policy "dastoor: write sales projects" on public.sales_projects for all to authenticated using (public.my_role() in ('owner','admin')) with check (public.my_role() in ('owner','admin'));

-- investors: the owner only (an investor reads their own account through investor_portal(), never the table)
create policy "dastoor: investors" on public.investors for all to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');

-- bills, invoices and receipts: owner, manager and admin
create policy "dastoor: bills" on public.bills for all to authenticated using (public.my_role() in ('owner','manager','admin')) with check (public.my_role() in ('owner','manager','admin'));

-- ---------- files (documents, receipts, plans shared with clients) ----------
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict (id) do nothing;
drop policy if exists "dastoor: read files" on storage.objects;
drop policy if exists "dastoor: add files" on storage.objects;
drop policy if exists "dastoor: replace files" on storage.objects;
drop policy if exists "dastoor: remove files" on storage.objects;
create policy "dastoor: read files"    on storage.objects for select to authenticated using (bucket_id = 'files' and public.my_role() is not null);
create policy "dastoor: add files"     on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.my_role() is not null);
create policy "dastoor: replace files" on storage.objects for update to authenticated using (bucket_id = 'files' and public.my_role() is not null);
create policy "dastoor: remove files"  on storage.objects for delete to authenticated using (bucket_id = 'files' and public.my_role() in ('owner','manager','admin'));

-- ---------- live updates: changes appear on everyone's screen without refreshing ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','leads','activities','tasks','chats','rules','notifications','price_list','tower_units','unit_overrides',
                           'plans','approvals','docs','expense_projects','project_expenses','office_expenses',
                           'sales_projects','investors','bills'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Done. Next: Authentication → Users → "Add user" → your email and a password (tick "Auto confirm").
-- That first user is the owner. Then sign in to the dashboard and open Settings → Starting data.

-- ---------------------------------------------------------------------------------------------
-- API access. Newer Supabase projects do not grant the API roles access to new tables on their
-- own. Signed-in staff get table access (row-level security above still decides which rows);
-- the server functions use the secret key (service_role). Visitors who are not signed in get none.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
