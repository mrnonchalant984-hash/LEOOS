-- Restrict the trigger function to trusted server execution. The trigger itself
-- continues to execute when an authenticated enquiry is inserted.
revoke all on function public.create_business_lead_from_enquiry() from public, anon, authenticated;
grant execute on function public.create_business_lead_from_enquiry() to service_role;
