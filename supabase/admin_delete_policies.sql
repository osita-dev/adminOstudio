-- ============================================================
-- O Studio Admin — delete rights for test/dummy responses
--
-- Run this ONCE in the Supabase SQL editor. It lets the
-- signed-in admin session delete rows (the trash button in each
-- detail sheet). Visitors (anon) gain no new rights — they
-- still can only insert feedback, nothing else.
--
-- Safe to re-run: every block drops the policy first.
-- ============================================================

drop policy if exists "admin can delete applications" on public.creator_applications;
create policy "admin can delete applications"
  on public.creator_applications
  for delete
  to authenticated
  using (true);

drop policy if exists "admin can delete inquiries" on public.project_inquiries;
create policy "admin can delete inquiries"
  on public.project_inquiries
  for delete
  to authenticated
  using (true);

drop policy if exists "admin can delete bookings" on public.studio_bookings;
create policy "admin can delete bookings"
  on public.studio_bookings
  for delete
  to authenticated
  using (true);

drop policy if exists "admin can delete feedback" on public.feedback_responses;
create policy "admin can delete feedback"
  on public.feedback_responses
  for delete
  to authenticated
  using (true);
