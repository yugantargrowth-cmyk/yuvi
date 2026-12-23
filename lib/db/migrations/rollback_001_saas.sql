-- Rollback migration for Mission 7-16 SaaS tables (use only if reverting multi-tenant SaaS schema)
DROP FUNCTION IF EXISTS match_knowledge_chunks(vector(1536), text, float, int, text);
DROP TABLE IF EXISTS tenant_skills CASCADE;
DROP TABLE IF EXISTS knowledge_chunks CASCADE;
DROP TABLE IF EXISTS knowledge_documents CASCADE;
DROP TABLE IF EXISTS usage_records CASCADE;
DROP TABLE IF EXISTS tenant_subscriptions CASCADE;
DROP TABLE IF EXISTS subscription_plans CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS invitations CASCADE;
DROP TABLE IF EXISTS tenant_memberships CASCADE;
DROP TABLE IF EXISTS platform_users CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
