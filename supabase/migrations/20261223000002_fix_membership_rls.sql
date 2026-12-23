-- Fix self-referential RLS policy on tenant_memberships (prevents infinite recursion)
DROP POLICY IF EXISTS "Tenant membership isolation" ON tenant_memberships;
CREATE POLICY "Tenant membership isolation" ON tenant_memberships FOR ALL
  USING (user_id = auth.uid()::text OR auth.role() = 'service_role')
  WITH CHECK (user_id = auth.uid()::text OR auth.role() = 'service_role');
