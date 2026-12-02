begin;

grant select on public.tickets to authenticated;

create policy tickets_read_owned on public.tickets
  for select to authenticated
  using (exists (
    select 1 from public.registrations as registration
    join public.events as event on event.id = registration.event_id
    where registration.id = tickets.registration_id
      and event.organizer_id = (select auth.uid())
  ));

commit;
