-- =====================================================================
-- Fintra Expense: database setup for Supabase
-- Run this whole file ONCE: Supabase > SQL Editor > New query > paste > Run
-- =====================================================================

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  currency text not null default 'GMD',
  invite_code text not null unique,
  categories text[] not null default array['Office supplies','Meals','Utilities','Rent','Salaries','Other'],
  created_at timestamptz not null default now()
);

-- One row per person. user_id is the primary key, so a person belongs to one business for now.
create table public.memberships (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'finance', 'staff')),
  created_at timestamptz not null default now()
);
create index memberships_business_idx on public.memberships (business_id);

-- Names are copied onto each expense (submitted_by, reviewed_by, paid_by), so the history
-- stays correct even after someone is removed from the business.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  submitted_by text not null,
  spent_by text not null,
  amount numeric(14, 2) not null check (amount > 0),
  category text not null,
  date date not null,
  description text not null check (length(trim(description)) > 0),
  receipt_name text not null default '',
  receipt_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid')),
  created_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz,
  reject_reason text,
  paid_by text,
  paid_at timestamptz
);
create index expenses_business_idx on public.expenses (business_id, created_at desc);
create index expenses_user_idx on public.expenses (user_id);

-- ---------- Helper functions (used by the security rules) ----------
-- They are "security definer" so they can look up the membership without triggering the rules themselves.

create function public.current_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select business_id from public.memberships where user_id = auth.uid()
$$;

create function public.current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select role from public.memberships where user_id = auth.uid()
$$;

create function public.is_reviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('owner', 'manager', 'finance') from public.memberships where user_id = auth.uid()), false)
$$;

-- ---------- Automatic profile when someone signs up ----------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Automatic fields on a new expense ----------
-- The person can only send the details. Who added it, which business, the status and the time
-- are filled in here, so nobody can fake them.

create function public.expenses_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.business_id := public.current_business_id();
  if new.business_id is null then
    raise exception 'You are not part of a business yet.';
  end if;
  new.submitted_by := (select name from public.profiles where id = auth.uid());
  new.spent_by := coalesce(nullif(trim(new.spent_by), ''), new.submitted_by);
  new.status := 'pending';
  new.created_at := now();
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.reject_reason := null;
  new.paid_by := null;
  new.paid_at := null;
  return new;
end $$;

create trigger expenses_before_insert
  before insert on public.expenses
  for each row execute function public.expenses_before_insert();

-- ---------- Who can do what (row level security) ----------

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.memberships enable row level security;
alter table public.expenses enable row level security;

-- Start from nothing, then give back only what is needed
revoke all on public.profiles, public.businesses, public.memberships, public.expenses from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;

-- The invite code is NOT readable here. Only the owner gets it, through get_invite_code().
grant select (id, name, currency, categories, created_at) on public.businesses to authenticated;
grant update (name, currency, categories) on public.businesses to authenticated;

grant select on public.memberships to authenticated;

grant select on public.expenses to authenticated;
grant insert (amount, category, date, spent_by, description, receipt_name, receipt_path) on public.expenses to authenticated;
grant update (amount, category, date, spent_by, description, receipt_name, receipt_path) on public.expenses to authenticated;
grant delete on public.expenses to authenticated;

-- Profiles: your own, plus the people in your business if you are the owner
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or id in (select user_id from public.memberships where business_id = public.current_business_id()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Businesses: you only see your own. Only the owner can change it.
create policy businesses_select on public.businesses for select to authenticated
  using (id = public.current_business_id());
create policy businesses_update on public.businesses for update to authenticated
  using (id = public.current_business_id() and public.current_role_name() = 'owner')
  with check (id = public.current_business_id());

-- Memberships: you see your own row. The owner sees everyone in the business.
-- There is no insert, update or delete rule, so they only change through the functions below.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or (business_id = public.current_business_id() and public.current_role_name() = 'owner'));

-- Expenses: staff see their own. Owner, manager and finance see the whole business.
create policy expenses_select on public.expenses for select to authenticated
  using (business_id = public.current_business_id() and (user_id = auth.uid() or public.is_reviewer()));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (user_id = auth.uid() and business_id = public.current_business_id());
-- People can edit or delete their own expense only while it is pending
create policy expenses_update_own on public.expenses for update to authenticated
  using (user_id = auth.uid() and status = 'pending') with check (user_id = auth.uid() and status = 'pending');
create policy expenses_delete_own on public.expenses for delete to authenticated
  using (user_id = auth.uid() and status = 'pending');

-- ---------- Actions that need rules (functions) ----------

create function public.gen_invite_code() returns text
language plpgsql as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0, O, 1 or I, so codes are easy to read out
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.businesses where invite_code = code);
  end loop;
  return code;
end $$;

create function public.create_business(p_name text, p_currency text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a business.';
  end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Enter a business name.'; end if;

  insert into public.businesses (name, currency, invite_code)
  values (trim(p_name), coalesce(nullif(trim(p_currency), ''), 'GMD'), public.gen_invite_code())
  returning id into v_id;

  insert into public.memberships (user_id, business_id, role) values (auth.uid(), v_id, 'owner');
  return v_id;
end $$;

-- The 5 member limit is enforced here. The row lock stops two people grabbing the last seat together.
create function public.join_business(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_count int;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a business.';
  end if;

  select id into v_business from public.businesses where invite_code = upper(trim(p_code)) for update;
  if v_business is null then
    raise exception 'That invite code was not found. Check it with your business owner.';
  end if;

  select count(*) into v_count from public.memberships where business_id = v_business;
  if v_count >= 5 then raise exception 'This business has reached its limit of 5 members.'; end if;

  insert into public.memberships (user_id, business_id, role) values (auth.uid(), v_business, 'staff');
  return v_business;
end $$;

create function public.get_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  select invite_code into v_code from public.businesses where id = public.current_business_id();
  return v_code;
end $$;

create function public.regenerate_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  v_code := public.gen_invite_code();
  update public.businesses set invite_code = v_code where id = public.current_business_id();
  return v_code;
end $$;

create function public.get_members() returns table (id uuid, name text, email text, role text)
language plpgsql security definer set search_path = public as $$
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  return query
    select p.id, p.name, p.email, m.role
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    where m.business_id = public.current_business_id()
    order by (m.role = 'owner') desc, p.name;
end $$;

create function public.change_member_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  if p_user = auth.uid() then raise exception 'You can''t change your own role.'; end if;
  if p_role not in ('manager', 'finance', 'staff') then raise exception 'Choose manager, finance or staff.'; end if;
  update public.memberships set role = p_role
    where user_id = p_user and business_id = public.current_business_id();
  if not found then raise exception 'Member not found.'; end if;
end $$;

-- Removing a member keeps their past expenses, so finance records stay complete
create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  if p_user = auth.uid() then raise exception 'You can''t remove yourself.'; end if;
  delete from public.memberships where user_id = p_user and business_id = public.current_business_id();
  if not found then raise exception 'Member not found.'; end if;
end $$;

-- Approve or reject. Manager and finance can't review their own expense. The owner can.
create function public.review_expense(p_id uuid, p_decision text, p_reason text default '') returns public.expenses
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.current_role_name();
  v_exp public.expenses;
  v_name text;
begin
  if coalesce(v_role, '') not in ('owner', 'manager', 'finance') then
    raise exception 'Only the owner, manager or finance can do this.';
  end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'Invalid decision.'; end if;

  select * into v_exp from public.expenses where id = p_id and business_id = public.current_business_id() for update;
  if not found then raise exception 'Expense not found.'; end if;
  if v_exp.status <> 'pending' then raise exception 'This expense was already reviewed.'; end if;
  if v_exp.user_id = auth.uid() and v_role <> 'owner' then
    raise exception 'You can''t review your own expense. Ask the owner.';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Please give a reason for rejecting.';
  end if;

  select name into v_name from public.profiles where id = auth.uid();
  update public.expenses
    set status = p_decision,
        reviewed_by = v_name,
        reviewed_at = now(),
        reject_reason = case when p_decision = 'rejected' then trim(p_reason) else null end
    where id = p_id
    returning * into v_exp;
  return v_exp;
end $$;

create function public.mark_paid(p_id uuid) returns public.expenses
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.current_role_name();
  v_exp public.expenses;
  v_name text;
begin
  if coalesce(v_role, '') not in ('owner', 'manager', 'finance') then
    raise exception 'Only the owner, manager or finance can do this.';
  end if;
  select * into v_exp from public.expenses where id = p_id and business_id = public.current_business_id() for update;
  if not found then raise exception 'Expense not found.'; end if;
  if v_exp.status <> 'approved' then raise exception 'Only approved expenses can be marked as paid.'; end if;

  select name into v_name from public.profiles where id = auth.uid();
  update public.expenses set status = 'paid', paid_by = v_name, paid_at = now() where id = p_id returning * into v_exp;
  return v_exp;
end $$;

-- Receipt photos, one per expense, kept in their own table so the expense lists stay fast
create table public.expense_receipts (
  expense_id uuid primary key references public.expenses (id) on delete cascade,
  image text not null
    check (image like 'data:image/jpeg;base64,%' and length(image) < 600000),
  created_at timestamptz not null default now()
);

alter table public.expense_receipts enable row level security;

revoke all on public.expense_receipts from anon, authenticated;
grant select, insert, update, delete on public.expense_receipts to authenticated;

-- Anyone who can see the expense can see its receipt
create policy receipts_select on public.expense_receipts for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id));

-- Only the person who added the expense can add, change or remove it, and only while it is pending
create policy receipts_insert on public.expense_receipts for insert to authenticated
  with check (exists (select 1 from public.expenses e
    where e.id = expense_id and e.user_id = auth.uid() and e.status = 'pending'));

create policy receipts_update on public.expense_receipts for update to authenticated
  using (exists (select 1 from public.expenses e
    where e.id = expense_id and e.user_id = auth.uid() and e.status = 'pending'))
  with check (exists (select 1 from public.expenses e
    where e.id = expense_id and e.user_id = auth.uid() and e.status = 'pending'));

create policy receipts_delete on public.expense_receipts for delete to authenticated
  using (exists (select 1 from public.expenses e
    where e.id = expense_id and e.user_id = auth.uid() and e.status = 'pending'));

-- ---------- Lock down who may call the functions ----------
-- Only signed-in people can call them. The helper and trigger functions are not callable from the app.

revoke all on function public.current_business_id() from public, anon, authenticated;
revoke all on function public.current_role_name() from public, anon, authenticated;
revoke all on function public.is_reviewer() from public, anon, authenticated;
grant execute on function public.current_business_id() to authenticated;
grant execute on function public.current_role_name() to authenticated;
grant execute on function public.is_reviewer() to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.expenses_before_insert() from public, anon, authenticated;
revoke all on function public.gen_invite_code() from public, anon, authenticated;

revoke all on function public.create_business(text, text) from public, anon, authenticated;
revoke all on function public.join_business(text) from public, anon, authenticated;
revoke all on function public.get_invite_code() from public, anon, authenticated;
revoke all on function public.regenerate_invite_code() from public, anon, authenticated;
revoke all on function public.get_members() from public, anon, authenticated;
revoke all on function public.change_member_role(uuid, text) from public, anon, authenticated;
revoke all on function public.remove_member(uuid) from public, anon, authenticated;
revoke all on function public.review_expense(uuid, text, text) from public, anon, authenticated;
revoke all on function public.mark_paid(uuid) from public, anon, authenticated;

grant execute on function public.create_business(text, text) to authenticated;
grant execute on function public.join_business(text) to authenticated;
grant execute on function public.get_invite_code() to authenticated;
grant execute on function public.regenerate_invite_code() to authenticated;
grant execute on function public.get_members() to authenticated;
grant execute on function public.change_member_role(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.review_expense(uuid, text, text) to authenticated;
grant execute on function public.mark_paid(uuid) to authenticated;


-- =====================================================================
-- Fintra Expense: ADDITION to schema.sql
-- Email-linked member codes (valid 24 hours, owner can cancel)
--
-- 1. Paste this at the END of supabase/schema.sql so the file stays complete.
-- 2. In schema.sql, DELETE the old join_business function (the one that looks up
--    businesses.invite_code). The new version below replaces it.
-- 3. To apply it to your live database: Supabase > SQL Editor > New query > paste
--    THIS part only > Run. (Do not re-run the whole old schema.)
-- =====================================================================

-- ---------- Table: codes that belong to one email address ----------

create table public.member_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'finance', 'staff')),
  code text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);

-- No policies on purpose: the table is only reachable through the functions below
alter table public.member_invites enable row level security;
revoke all on public.member_invites from anon, authenticated;

-- ---------- Functions ----------

create function public.gen_member_code() returns text
language plpgsql as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0, O, 1 or I
  v_code text;
  i int;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.member_invites where member_invites.code = v_code);
  end loop;
  return v_code;
end $$;

-- Owner creates a code for one email
create function public.create_member_invite(p_email text, p_role text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := public.current_business_id();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_count int;
  v_code text;
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.'; end if;
  if p_role not in ('manager', 'finance', 'staff') then raise exception 'Choose manager, finance or staff.'; end if;

  -- Lock the business so two requests can't take the last seat together
  perform 1 from public.businesses where id = v_business for update;

  -- Clear old expired codes, and any earlier code for this same email
  delete from public.member_invites
    where business_id = v_business and (expires_at <= now() or email = v_email);

  if exists (select 1 from public.profiles p join public.memberships m on m.user_id = p.id
             where lower(p.email) = v_email) then
    raise exception 'This person already belongs to a business.';
  end if;

  -- Members plus waiting codes must stay within 5
  select (select count(*) from public.memberships where business_id = v_business)
       + (select count(*) from public.member_invites where business_id = v_business)
    into v_count;
  if v_count >= 5 then
    raise exception 'Your team is full. Remove a member or cancel a waiting code first.';
  end if;

  v_code := public.gen_member_code();
  insert into public.member_invites (business_id, email, role, code)
    values (v_business, v_email, p_role, v_code);
  return v_code;
end $$;

-- Owner sees the codes that are still waiting
create function public.get_member_invites() returns table (id uuid, email text, role text, code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  return query
    select i.id, i.email, i.role, i.code, i.expires_at
    from public.member_invites i
    where i.business_id = public.current_business_id() and i.expires_at > now()
    order by i.created_at desc;
end $$;

-- Owner cancels a code any time
create function public.cancel_member_invite(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_role_name() is distinct from 'owner' then raise exception 'Only the owner can do this.'; end if;
  delete from public.member_invites where id = p_id and business_id = public.current_business_id();
  if not found then raise exception 'Code not found.'; end if;
end $$;

-- Replaces the old join_business: the code must match the signed-in email
create or replace function public.join_business(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_invite public.member_invites;
  v_count int;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a business.';
  end if;

  select * into v_invite from public.member_invites where code = upper(trim(p_code)) for update;
  if not found then
    raise exception 'That code was not found. Check it with your business owner.';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'This code has expired. Ask your business owner for a new one.';
  end if;
  if lower(v_invite.email) <> lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'This code was not created for your email address.';
  end if;

  perform 1 from public.businesses where id = v_invite.business_id for update;
  select count(*) into v_count from public.memberships where business_id = v_invite.business_id;
  if v_count >= 5 then raise exception 'This business has reached its limit of 5 members.'; end if;

  insert into public.memberships (user_id, business_id, role)
    values (auth.uid(), v_invite.business_id, v_invite.role);
  delete from public.member_invites where id = v_invite.id;
  return v_invite.business_id;
end $$;

-- ---------- Who may call what ----------

revoke all on function public.gen_member_code() from public, anon, authenticated;
revoke all on function public.create_member_invite(text, text) from public, anon, authenticated;
revoke all on function public.get_member_invites() from public, anon, authenticated;
revoke all on function public.cancel_member_invite(uuid) from public, anon, authenticated;

grant execute on function public.create_member_invite(text, text) to authenticated;
grant execute on function public.get_member_invites() to authenticated;
grant execute on function public.cancel_member_invite(uuid) to authenticated;