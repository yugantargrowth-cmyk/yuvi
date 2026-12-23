# YUVI — KNOWLEDGE & HYBRID RAG SPECIFICATION (`KNOWLEDGE_RAG_SPEC.md`)

## 1. Reused Patterns from Thalos & Victor
- **Thalos `zipArchiveService.ts`**: Path traversal rejection (`..`, `/`, `C:`, `\0`), ZIP bomb bounds (100 entries, 50MB total, 20MB single file, 100x ratio), executable extension blocking (`.exe`, `.ps1`, `.sh`, `.js`, etc.), SHA-256 deduplication.
- **Thalos `knowledgeClassifier.ts`**: Automatic classification into `general_business`, `client_document`, `project_document`, `operational_record`, `agent_skill_reference`, `product_service`, `policy_procedure`.
- **Thalos `ragSearch.ts` + Victor `hybrid-retriever.ts`**: Reciprocal Rank Fusion (RRF) combining lexical keyword ranking and vector cosine similarity with source citations (`[Knowledge: <Title> #<Chunk>]`).

## 2. Tenant Isolation Guarantee
- Every `KnowledgeDocumentRecord` and `KnowledgeChunkRecord` in `lib/knowledge/knowledgeEngine.ts` (and `knowledge_documents` / `knowledge_chunks` in `lib/db/schema.sql`) is bound to `tenantId`.
- `hybridRetrieveForTenant(tenantId, query)` filters chunks strictly by `chunk.tenantId === tenantId` before ranking.
