// lib/knowledge/knowledgeEngine.ts — Unified Multi-Tenant Knowledge & Hybrid RAG Engine
// Adapted from Thalos (zipArchiveService.ts, knowledgeClassifier.ts, ragSearch.ts)
// and Victor (hybrid-retriever.ts). Strictly tenant-scoped; zero cross-tenant leakage.

export type KnowledgeKind =
  | "general_business"
  | "client_document"
  | "project_document"
  | "operational_record"
  | "agent_skill_reference"
  | "product_service"
  | "policy_procedure"
  | "unsupported_or_unclassified";

export const ARCHIVE_LIMITS = {
  MAX_ARCHIVE_BYTES: 30 * 1024 * 1024,
  MAX_ENTRIES: 100,
  MAX_UNCOMPRESSED_TOTAL_BYTES: 50 * 1024 * 1024,
  MAX_SINGLE_FILE_BYTES: 20 * 1024 * 1024,
  MAX_COMPRESSION_RATIO: 100,
};

export const SUPPORTED_KNOWLEDGE_EXTENSIONS = new Set([
  "txt", "md", "markdown", "csv", "json", "pdf", "doc", "docx", "xls", "xlsx", "png", "jpg", "jpeg", "webp",
]);

export const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  "exe", "dll", "bat", "cmd", "ps1", "sh", "vbs", "js", "mjs", "cjs",
  "msi", "scr", "jar", "com", "pif", "hta", "lnk", "reg", "sys", "drv",
]);

export interface KnowledgeDocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  filename: string;
  extension: string;
  checksumSha256: string;
  kind: KnowledgeKind;
  status: "processing" | "indexed" | "failed";
  version: number;
  chunkCount: number;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  tenantId: string;
  documentId: string;
  documentTitle: string;
  kind: KnowledgeKind;
  chunkIndex: number;
  content: string;
  embedding: number[];
  createdAt: string;
}

export interface HybridRagResult {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  kind: KnowledgeKind;
  content: string;
  score: number;
  citation: string;
  fusionMethod: "reciprocal_rank_fusion";
}

export interface ArchiveEntryInput {
  relativePath: string;
  content: string;
  compressedSizeBytes?: number;
  uncompressedSizeBytes?: number;
}

export interface ArchiveValidationReport {
  safe: boolean;
  accepted: Array<{ relativePath: string; extension: string; content: string; checksum: string; kind: KnowledgeKind }>;
  rejected: Array<{ relativePath: string; reason: string }>;
  securityChecks: {
    pathTraversalSafe: boolean;
    zipBombSafe: boolean;
    maliciousFilesFiltered: boolean;
    duplicateFiltered: boolean;
  };
}

const _documents = new Map<string, KnowledgeDocumentRecord>();
const _chunks = new Map<string, KnowledgeChunkRecord>();

/**
 * Deterministic lightweight hash (browser + Node safe) for deduplication.
 */
export function computeContentChecksum(content: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    const ch = content.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * Validates archive entry path against path traversal, absolute paths, drive letters, and null bytes.
 * Adapted directly from Thalos zipArchiveService.ts.
 */
export function validateArchiveEntryPath(rawPath: string): { safe: boolean; normalized: string; reason?: string } {
  if (!rawPath || rawPath.includes("\0")) {
    return { safe: false, normalized: "", reason: "Empty or null-byte path" };
  }
  const unixPath = rawPath.replace(/\\/g, "/");
  if (unixPath.startsWith("/") || /^[A-Za-z]:/.test(unixPath)) {
    return { safe: false, normalized: unixPath, reason: "Absolute path or drive letter not allowed" };
  }
  const segments = unixPath.split("/").filter((s) => s.length > 0 && s !== ".");
  if (segments.some((s) => s === "..")) {
    return { safe: false, normalized: unixPath, reason: "Path traversal (..) detected" };
  }
  return { safe: true, normalized: segments.join("/") };
}

/**
 * Classifies knowledge documents into canonical categories (adapted from Thalos knowledgeClassifier.ts).
 */
export function classifyKnowledgeDocument(filename: string, textPreview: string): KnowledgeKind {
  const ext = (filename.split(".").pop() || "").toLowerCase();
  if (!SUPPORTED_KNOWLEDGE_EXTENSIONS.has(ext)) {
    return "unsupported_or_unclassified";
  }
  const hay = `${filename} ${textPreview.slice(0, 1500)}`.toLowerCase();
  if (/(client|customer|account|retainer|patient|nda|msa)/.test(hay)) return "client_document";
  if (/(project|sprint|milestone|deliverable|scope|installation)/.test(hay)) return "project_document";
  if (/(skill|prompt|playbook|sop|workflow|agent)/.test(hay)) return "agent_skill_reference";
  if (/(product|service|pricing|package|catalog|menu|treatment)/.test(hay)) return "product_service";
  if (/(policy|procedure|guideline|compliance|terms|refund)/.test(hay)) return "policy_procedure";
  if (/(invoice|gst|payment|utr|ledger|receipt|csv)/.test(hay)) return "operational_record";
  return "general_business";
}

/**
 * Validates an archive batch against path traversal, ZIP bombs, executables, and duplicates.
 */
export function inspectAndValidateArchiveEntries(
  tenantId: string,
  entries: ArchiveEntryInput[],
): ArchiveValidationReport {
  const accepted: ArchiveValidationReport["accepted"] = [];
  const rejected: ArchiveValidationReport["rejected"] = [];
  let pathTraversalSafe = true;
  let zipBombSafe = true;
  let maliciousFilesFiltered = true;
  let duplicateFiltered = false;

  if (entries.length > ARCHIVE_LIMITS.MAX_ENTRIES) {
    zipBombSafe = false;
    return {
      safe: false,
      accepted: [],
      rejected: [{ relativePath: "*", reason: `Archive exceeds max entry limit (${ARCHIVE_LIMITS.MAX_ENTRIES})` }],
      securityChecks: { pathTraversalSafe, zipBombSafe, maliciousFilesFiltered, duplicateFiltered },
    };
  }

  let totalUncompressed = 0;
  const seenChecksums = new Set<string>(
    Array.from(_documents.values())
      .filter((d) => d.tenantId === tenantId)
      .map((d) => d.checksumSha256),
  );

  for (const entry of entries) {
    const pathCheck = validateArchiveEntryPath(entry.relativePath);
    if (!pathCheck.safe) {
      pathTraversalSafe = false;
      rejected.push({ relativePath: entry.relativePath, reason: pathCheck.reason || "Unsafe path" });
      continue;
    }

    const ext = (pathCheck.normalized.split(".").pop() || "").toLowerCase();
    if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
      maliciousFilesFiltered = false;
      rejected.push({ relativePath: pathCheck.normalized, reason: `Blocked executable extension '.${ext}'` });
      continue;
    }

    if (!SUPPORTED_KNOWLEDGE_EXTENSIONS.has(ext)) {
      rejected.push({ relativePath: pathCheck.normalized, reason: `Unsupported extension '.${ext}'` });
      continue;
    }

    const uncompressed = entry.uncompressedSizeBytes ?? entry.content.length;
    const compressed = Math.max(1, entry.compressedSizeBytes ?? uncompressed);
    totalUncompressed += uncompressed;

    if (
      uncompressed > ARCHIVE_LIMITS.MAX_SINGLE_FILE_BYTES ||
      totalUncompressed > ARCHIVE_LIMITS.MAX_UNCOMPRESSED_TOTAL_BYTES ||
      uncompressed / compressed > ARCHIVE_LIMITS.MAX_COMPRESSION_RATIO
    ) {
      zipBombSafe = false;
      rejected.push({ relativePath: pathCheck.normalized, reason: "ZIP bomb / size ratio limit exceeded" });
      continue;
    }

    const checksum = computeContentChecksum(entry.content);
    if (seenChecksums.has(checksum)) {
      duplicateFiltered = true;
      rejected.push({ relativePath: pathCheck.normalized, reason: "Duplicate file checksum" });
      continue;
    }
    seenChecksums.add(checksum);

    accepted.push({
      relativePath: pathCheck.normalized,
      extension: ext,
      content: entry.content,
      checksum,
      kind: classifyKnowledgeDocument(pathCheck.normalized, entry.content),
    });
  }

  return {
    safe: pathTraversalSafe && zipBombSafe && rejected.length === 0,
    accepted,
    rejected,
    securityChecks: { pathTraversalSafe, zipBombSafe, maliciousFilesFiltered, duplicateFiltered },
  };
}

/**
 * Generates a deterministic 32-dim semantic character-trigram vector for hybrid similarity
 * when external embedding APIs are offline.
 */
export function computeDeterministicEmbedding(text: string): number[] {
  const vec = new Array(32).fill(0);
  const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  for (let i = 0; i < clean.length - 2; i++) {
    const code = (clean.charCodeAt(i) * 31 + clean.charCodeAt(i + 1) * 17 + clean.charCodeAt(i + 2)) % 32;
    vec[code] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

/**
 * Ingests, classifies, chunks, embeds, and indexes a document strictly for `tenantId`.
 */
export function ingestTenantKnowledgeDocument(params: {
  tenantId: string;
  title: string;
  filename: string;
  content: string;
  kind?: KnowledgeKind;
  chunkSize?: number;
}): KnowledgeDocumentRecord {
  const ext = (params.filename.split(".").pop() || "txt").toLowerCase();
  if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext) || !SUPPORTED_KNOWLEDGE_EXTENSIONS.has(ext)) {
    throw new Error(`Rejected file '${params.filename}': unsupported or executable file type '.${ext}'.`);
  }

  const now = new Date().toISOString();
  const checksum = computeContentChecksum(params.content);
  const existingVersions = Array.from(_documents.values()).filter(
    (d) => d.tenantId === params.tenantId && d.title.toLowerCase() === params.title.toLowerCase(),
  );
  const version = existingVersions.length + 1;
  const docId = `kdoc_${params.tenantId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const kind = params.kind || classifyKnowledgeDocument(params.filename, params.content);

  const chunkSize = params.chunkSize ?? 500;
  const rawChunks: string[] = [];
  for (let i = 0; i < params.content.length; i += chunkSize) {
    const slice = params.content.slice(i, i + chunkSize).trim();
    if (slice) rawChunks.push(slice);
  }
  if (rawChunks.length === 0 && params.content.trim()) {
    rawChunks.push(params.content.trim());
  }

  rawChunks.forEach((text, idx) => {
    const chunkId = `kchk_${docId}_${idx}`;
    _chunks.set(chunkId, {
      id: chunkId,
      tenantId: params.tenantId,
      documentId: docId,
      documentTitle: params.title,
      kind,
      chunkIndex: idx,
      content: text,
      embedding: computeDeterministicEmbedding(text),
      createdAt: now,
    });
  });

  const doc: KnowledgeDocumentRecord = {
    id: docId,
    tenantId: params.tenantId,
    title: params.title,
    filename: params.filename,
    extension: ext,
    checksumSha256: checksum,
    kind,
    status: "indexed",
    version,
    chunkCount: rawChunks.length,
    createdAt: now,
    updatedAt: now,
  };
  _documents.set(docId, doc);
  return doc;
}

export function listTenantKnowledgeDocuments(tenantId: string): KnowledgeDocumentRecord[] {
  return Array.from(_documents.values()).filter((d) => d.tenantId === tenantId);
}

export function deleteTenantKnowledgeDocument(tenantId: string, documentId: string): boolean {
  const doc = _documents.get(documentId);
  if (!doc || doc.tenantId !== tenantId) return false;
  _documents.delete(documentId);
  for (const [cid, chunk] of _chunks.entries()) {
    if (chunk.documentId === documentId && chunk.tenantId === tenantId) {
      _chunks.delete(cid);
    }
  }
  return true;
}

/**
 * Embedding provider abstraction: calls /api/knowledge/embed when in browser/server with provider key,
 * and falls back cleanly to deterministic 32-dim vector offline.
 */
export async function generateEmbeddingWithFallback(text: string): Promise<{ provider: string; embedding: number[] }> {
  try {
    if (typeof fetch !== "undefined" && typeof window !== "undefined") {
      const res = await fetch("/api/knowledge/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 8000) }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.embedding)) {
          return { provider: data.provider || "remote", embedding: data.embedding };
        }
      }
    }
  } catch {
    // offline fallback
  }
  return { provider: "deterministic_local", embedding: computeDeterministicEmbedding(text) };
}

/**
 * Reindexes all chunks for an existing tenant document (e.g. after embedding provider upgrade).
 */
export async function reindexTenantKnowledgeDocument(
  tenantId: string,
  documentId: string,
): Promise<{ ok: boolean; chunksReindexed: number; provider: string }> {
  const doc = _documents.get(documentId);
  if (!doc || doc.tenantId !== tenantId) {
    return { ok: false, chunksReindexed: 0, provider: "none" };
  }
  let count = 0;
  let lastProvider = "deterministic_local";
  for (const chunk of _chunks.values()) {
    if (chunk.documentId === documentId && chunk.tenantId === tenantId) {
      const res = await generateEmbeddingWithFallback(chunk.content);
      chunk.embedding = res.embedding;
      lastProvider = res.provider;
      count++;
    }
  }
  doc.updatedAt = new Date().toISOString();
  doc.status = "indexed";
  return { ok: true, chunksReindexed: count, provider: lastProvider };
}

/**
 * Tenant-scoped Hybrid RAG retrieval combining lexical keyword ranking and vector cosine similarity
 * via Reciprocal Rank Fusion (RRF). Impossible to return chunks from any other tenant.
 */
export function hybridRetrieveForTenant(
  tenantId: string,
  query: string,
  options: { topK?: number; kind?: KnowledgeKind } = {},
): HybridRagResult[] {
  const topK = options.topK ?? 5;
  const tenantChunks = Array.from(_chunks.values()).filter(
    (c) => c.tenantId === tenantId && (!options.kind || c.kind === options.kind),
  );
  if (tenantChunks.length === 0 || !query.trim()) return [];

  const tokens = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2),
    ),
  );
  const queryVec = computeDeterministicEmbedding(query);

  const ftsScored = tenantChunks
    .map((c) => {
      const lower = c.content.toLowerCase();
      const hits = tokens.filter((t) => lower.includes(t)).length;
      return { chunk: c, ftsScore: tokens.length > 0 ? hits / tokens.length : 0 };
    })
    .filter((x) => x.ftsScore > 0)
    .sort((a, b) => b.ftsScore - a.ftsScore);

  const vecScored = tenantChunks
    .map((c) => ({ chunk: c, vecScore: cosineSimilarity(queryVec, c.embedding) }))
    .sort((a, b) => b.vecScore - a.vecScore);

  const rrfK = 60;
  const fused = new Map<string, { chunk: KnowledgeChunkRecord; score: number }>();

  ftsScored.forEach((item, idx) => {
    const cur = fused.get(item.chunk.id) || { chunk: item.chunk, score: 0 };
    cur.score += 1 / (rrfK + idx + 1);
    fused.set(item.chunk.id, cur);
  });

  vecScored.forEach((item, idx) => {
    if (item.vecScore <= 0.05) return;
    const cur = fused.get(item.chunk.id) || { chunk: item.chunk, score: 0 };
    cur.score += 1 / (rrfK + idx + 1);
    fused.set(item.chunk.id, cur);
  });

  return Array.from(fused.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ chunk, score }) => ({
      chunkId: chunk.id,
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      kind: chunk.kind,
      content: chunk.content,
      score: Number(score.toFixed(4)),
      citation: `[Knowledge: ${chunk.documentTitle} #${chunk.chunkIndex + 1}]`,
      fusionMethod: "reciprocal_rank_fusion",
    }));
}
