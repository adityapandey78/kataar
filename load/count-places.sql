-- How long it takes to count the free places of one large event: 50,000 places, all sold, with 200,000 old holds beside them.
-- As a superuser, on a database that is thrown away afterwards (it rolls back, and leaves dead rows behind):
--   docker exec -i <postgres> psql -U <superuser> -d kataar < load/count-places.sql
-- The query is the one of `takenPlaces` (apps/api/src/common/db/free-places.ts).
begin;

insert into organization (id, name, slug, created_at) values ('00000000-0000-7000-8000-000000000001', 'Load', 'load-count-places', now());
insert into venues (id, org_id, name, timezone, capacity) values ('00000000-0000-7000-8000-000000000002', '00000000-0000-7000-8000-000000000001', 'Stadium', 'Asia/Kolkata', 50000);
insert into venue_sections (id, org_id, venue_id, name, kind, capacity)
values ('00000000-0000-7000-8000-000000000003', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000002', 'Floor', 'general_admission', 50000);
insert into events (id, org_id, venue_id, name, starts_at, hold_ttl_seconds, max_tickets_per_hold, status)
values ('00000000-0000-7000-8000-000000000004', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000002', 'Final', now() + interval '30 days', 600, 10, 'on_sale');
insert into ticket_types (id, org_id, event_id, name, price_minor, currency)
values ('00000000-0000-7000-8000-000000000005', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000004', 'Floor', 99900, 'INR');
insert into ga_buckets (id, org_id, event_id, section_id, ticket_type_id, bucket_number, capacity, sold)
values ('00000000-0000-7000-8000-000000000006', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000004', '00000000-0000-7000-8000-000000000003', '00000000-0000-7000-8000-000000000005', 0, 50000, 25000);

-- Every ninth hold was sold. Half of them are for two seats, the others for two standing places
create temporary table made on commit drop as select n, uuidv7() as id, n % 9 = 0 as is_sold, n % 2 = 0 as is_seated from generate_series(1, 225000) n;
insert into holds (id, org_id, event_id, status, total_minor, currency, seat_ids, expires_at, created_at)
select id, '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000004', case when is_sold then 'confirmed'::hold_status when n % 5 = 0 then 'active' else 'released' end, 199800, 'INR',
       case when is_seated then array[gen_random_uuid(), gen_random_uuid()] else '{}' end, now() - interval '1 hour', now() - interval '2 hours'
from made;
insert into hold_ga_items (org_id, event_id, hold_id, bucket_id, quantity)
select '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000004', id, '00000000-0000-7000-8000-000000000006', 2 from made where not is_seated;
insert into bookings (org_id, event_id, hold_id, total_minor, currency, created_at)
select '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000004', id, 199800, 'INR', now() from made where is_sold;
analyze holds, hold_ga_items, bookings;

set local role kataar_app;
set local app.org_id = '00000000-0000-7000-8000-000000000001';

-- Three times, since the first one also reads the tables from disk
explain (analyze, timing off, costs off, summary on)
select holds.event_id, sum((cardinality(holds.seat_ids) + coalesce((select sum(quantity) from hold_ga_items where hold_id = holds.id), 0))::int)
from holds left join bookings on bookings.hold_id = holds.id
where holds.event_id in ('00000000-0000-7000-8000-000000000004')
  and ((bookings.id is not null and bookings.cancelled_at is null) or (holds.status = 'active' and holds.expires_at > now()))
group by holds.event_id
\watch interval=0 count=3

rollback;
