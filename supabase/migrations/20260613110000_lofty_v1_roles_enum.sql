-- Lofty Studios Creative Operations Suite v1.0
-- Expanded roles, owner-controlled invitations, production-safe finance imports, pipeline, projects and planning tables.

alter type public.app_role add value if not exists 'admin';
alter type public.app_role add value if not exists 'finance_manager';
alter type public.app_role add value if not exists 'sales_manager';
alter type public.app_role add value if not exists 'project_manager';
alter type public.app_role add value if not exists 'viewer';

