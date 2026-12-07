-- Read-only reconciliation checks for Personal Toyota CRM.
-- Run manually in Supabase SQL editor / psql. DOES NOT modify data.

-- 1) Duplicate lead codes (should be none)
select lead_code, count(*) as duplicates
from public.leads
group by lead_code
having count(*) > 1
order by duplicates desc, lead_code;

-- 2) Prospects marked Application Submitted but no financing application exists
select l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
from public.leads l
left join public.financing_applications f on f.lead_id = l.id
where l.pipeline_status = 'Application Submitted'
group by l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
having count(f.id) = 0;

-- 3) Prospects marked Approved/Application Approved but no approved/released financing app
select l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
from public.leads l
left join public.financing_applications f
  on f.lead_id = l.id and f.application_status in ('Approved', 'Released')
where l.pipeline_status in ('Approved', 'Application Approved')
group by l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
having count(f.id) = 0;

-- 4) Prospects marked Reserved/Pending Unit but no active reservation
select l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
from public.leads l
left join public.reservations r
  on r.lead_id = l.id and r.current_status <> 'Cancelled'
where l.pipeline_status in ('Reserved', 'Pending Unit')
group by l.id, l.lead_code, l.prospect_name, l.pipeline_status, l.owner_id
having count(r.id) = 0;

-- 5) Released prospect with active (non-released/cancelled) reservation
select l.id as lead_id, l.lead_code, l.pipeline_status, r.id as reservation_id, r.reservation_code, r.current_status
from public.leads l
join public.reservations r on r.lead_id = l.id
where l.pipeline_status = 'Vehicle Released'
  and r.current_status not in ('Released', 'Cancelled');

-- 6) Lost prospect with active pipeline-like reservation still open
select l.id as lead_id, l.lead_code, l.pipeline_status, r.id as reservation_id, r.reservation_code, r.current_status
from public.leads l
join public.reservations r on r.lead_id = l.id
where l.pipeline_status = 'Lost'
  and r.current_status not in ('Cancelled', 'Released');

-- 7) Related records with mismatched ownership vs lead owner
select 'financing_applications' as table_name, f.id as record_id, f.lead_id, f.owner_id as record_owner_id, l.owner_id as lead_owner_id
from public.financing_applications f join public.leads l on l.id = f.lead_id
where f.owner_id <> l.owner_id
union all
select 'reservations', r.id, r.lead_id, r.owner_id, l.owner_id
from public.reservations r join public.leads l on l.id = r.lead_id
where r.owner_id <> l.owner_id
union all
select 'vehicle_releases', vr.id, vr.lead_id, vr.owner_id, l.owner_id
from public.vehicle_releases vr join public.leads l on l.id = vr.lead_id
where vr.owner_id <> l.owner_id
union all
select 'lost_sales', ls.id, ls.lead_id, ls.owner_id, l.owner_id
from public.lost_sales ls join public.leads l on l.id = ls.lead_id
where ls.owner_id <> l.owner_id
union all
select 'lead_activities', a.id, a.lead_id, a.owner_id, l.owner_id
from public.lead_activities a join public.leads l on l.id = a.lead_id
where a.owner_id <> l.owner_id;

-- 8) Missing lead links (should be impossible due FK, but sanity check)
select 'financing_applications' as table_name, f.id from public.financing_applications f left join public.leads l on l.id=f.lead_id where l.id is null
union all
select 'reservations', r.id from public.reservations r left join public.leads l on l.id=r.lead_id where l.id is null
union all
select 'vehicle_releases', vr.id from public.vehicle_releases vr left join public.leads l on l.id=vr.lead_id where l.id is null
union all
select 'lost_sales', ls.id from public.lost_sales ls left join public.leads l on l.id=ls.lead_id where l.id is null;

-- 9) Leads marked Vehicle Released but no release record
select l.id, l.lead_code, l.prospect_name, l.pipeline_status
from public.leads l
left join public.vehicle_releases vr on vr.lead_id = l.id
where l.pipeline_status = 'Vehicle Released'
group by l.id, l.lead_code, l.prospect_name, l.pipeline_status
having count(vr.id) = 0;

-- 10) Lost lead without lost_sales record
select l.id, l.lead_code, l.prospect_name, l.pipeline_status
from public.leads l
left join public.lost_sales ls on ls.lead_id = l.id
where l.pipeline_status = 'Lost'
group by l.id, l.lead_code, l.prospect_name, l.pipeline_status
having count(ls.id) = 0;
