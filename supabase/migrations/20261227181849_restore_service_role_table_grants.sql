-- Restaura los permisos de service_role sobre las tablas públicas del alta.
-- En Producción y QA ya se aplicó a mano porque alta-resumen fallaba con
-- "permission denied for table businesses".
-- Tablas públicas actuales: businesses, business_members, staff, services,
-- appointments, blocks, clients, alta_clientes, platform_masters.
-- No existe public.admin_invitations: las invitaciones viven en
-- temporu_team_private.invitations.

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.businesses,
  public.business_members,
  public.staff,
  public.services,
  public.appointments,
  public.blocks,
  public.clients,
  public.alta_clientes,
  public.platform_masters
TO service_role;
