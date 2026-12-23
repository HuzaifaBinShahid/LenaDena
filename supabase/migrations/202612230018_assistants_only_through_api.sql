-- Assistants connected through Supabase's OAuth server hold a token for the person's account with a `client_id` claim.
-- People approve them for the read-only tools on /mcp, but the same token is also valid at Supabase's own REST address,
-- where the ordinary policies would show more (notes, activity) and allow a profile change. This rule comes on top of
-- those policies and refuses such tokens on every table. The API is not affected (it uses the service role and the
-- app_* functions), nor is the app (its tokens have no client_id). Apply before switching the OAuth server on.
-- Safe to run more than once. A migration that adds a table people can read directly must add this policy to it too.
do $$
declare
  t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    execute format('drop policy if exists no_oauth_clients on public.%I', t.relname);
    execute format('create policy no_oauth_clients on public.%I as restrictive for all to authenticated using ((select auth.jwt() ->> ''client_id'') is null) with check ((select auth.jwt() ->> ''client_id'') is null)', t.relname);
  end loop;
end;
$$;
