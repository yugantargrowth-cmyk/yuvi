// lib/workspace/workspaceManager.ts — Multi-Tenant Business Workspace Manager
// Enforces strict workspace-scoped data isolation in localStorage & active runtime config.
// Every business workspace has its own isolated namespace: `yuvi:ws:<workspaceId>:<key>`.

import {
  type BusinessConfiguration,
  type BusinessType,
  YUGANTAR_DEFAULT_CONFIG,
  createBusinessConfigFromPreset,
  setActiveBusinessConfig,
} from "../config/businessConfig";
import { store } from "../store";

export interface WorkspaceRecord {
  id: string;
  name: string;
  businessType: BusinessType;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  config: BusinessConfiguration;
}

const WORKSPACES_INDEX_KEY = "workspaces:index_v1";
const ACTIVE_WORKSPACE_ID_KEY = "workspaces:active_id_v1";

// In-memory fallback for non-browser / Node.js test environments
let _memWorkspaces: WorkspaceRecord[] | null = null;
let _memActiveId: string | null = null;
const _memWsData = new Map<string, string>();

function isBrowserStorage(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

export function listWorkspaces(): WorkspaceRecord[] {
  if (!isBrowserStorage()) {
    if (!_memWorkspaces) {
      _memWorkspaces = [createDefaultYugantarWorkspace()];
    }
    return _memWorkspaces;
  }

  const saved = store.read<WorkspaceRecord[] | null>(WORKSPACES_INDEX_KEY, null);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }

  const initial = [createDefaultYugantarWorkspace()];
  store.write(WORKSPACES_INDEX_KEY, initial);
  return initial;
}

function saveWorkspacesList(list: WorkspaceRecord[]): void {
  if (!isBrowserStorage()) {
    _memWorkspaces = list;
    return;
  }
  store.write(WORKSPACES_INDEX_KEY, list);
}

export function createDefaultYugantarWorkspace(ownerId: string = "owner"): WorkspaceRecord {
  const now = new Date().toISOString();
  return {
    id: YUGANTAR_DEFAULT_CONFIG.workspaceId,
    name: YUGANTAR_DEFAULT_CONFIG.profile.businessName,
    businessType: YUGANTAR_DEFAULT_CONFIG.profile.businessType,
    ownerId,
    createdAt: now,
    updatedAt: now,
    config: structuredClone(YUGANTAR_DEFAULT_CONFIG),
  };
}

export function getActiveWorkspaceId(): string {
  if (!isBrowserStorage()) {
    return _memActiveId || YUGANTAR_DEFAULT_CONFIG.workspaceId;
  }
  const id = store.read<string>(ACTIVE_WORKSPACE_ID_KEY, "");
  return id || listWorkspaces()[0].id;
}

export function getActiveWorkspace(): WorkspaceRecord {
  const list = listWorkspaces();
  const activeId = getActiveWorkspaceId();
  return list.find((w) => w.id === activeId) || list[0];
}

export function switchWorkspace(workspaceId: string): WorkspaceRecord {
  const list = listWorkspaces();
  const target = list.find((w) => w.id === workspaceId);
  if (!target) {
    throw new Error(`Workspace '${workspaceId}' not found.`);
  }

  if (!isBrowserStorage()) {
    _memActiveId = target.id;
  } else {
    store.write(ACTIVE_WORKSPACE_ID_KEY, target.id);
  }

  setActiveBusinessConfig(target.config);
  return target;
}

export function createWorkspace(
  config: BusinessConfiguration,
  ownerId: string = "owner",
): WorkspaceRecord {
  const now = new Date().toISOString();
  const wsId = config.workspaceId || `ws_${config.profile.businessType}_${Date.now()}`;
  const finalConfig: BusinessConfiguration = {
    ...structuredClone(config),
    workspaceId: wsId,
    updatedAt: now,
  };

  const record: WorkspaceRecord = {
    id: wsId,
    name: finalConfig.profile.businessName,
    businessType: finalConfig.profile.businessType,
    ownerId,
    createdAt: now,
    updatedAt: now,
    config: finalConfig,
  };

  const list = listWorkspaces().filter((w) => w.id !== wsId);
  list.push(record);
  saveWorkspacesList(list);
  switchWorkspace(wsId);
  return record;
}

export function updateWorkspaceConfig(workspaceId: string, config: BusinessConfiguration): WorkspaceRecord {
  const list = listWorkspaces();
  const idx = list.findIndex((w) => w.id === workspaceId);
  if (idx === -1) {
    throw new Error(`Workspace '${workspaceId}' not found.`);
  }
  const now = new Date().toISOString();
  const updated: WorkspaceRecord = {
    ...list[idx],
    name: config.profile.businessName,
    businessType: config.profile.businessType,
    updatedAt: now,
    config: structuredClone({ ...config, workspaceId, updatedAt: now }),
  };
  list[idx] = updated;
  saveWorkspacesList(list);
  if (getActiveWorkspaceId() === workspaceId) {
    setActiveBusinessConfig(updated.config);
  }
  return updated;
}

export function readWorkspaceData<T>(workspaceId: string, key: string, fallback: T): T {
  const namespacedKey = `ws:${workspaceId}:${key}`;
  if (!isBrowserStorage()) {
    const raw = _memWsData.get(namespacedKey);
    if (raw === undefined) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  // Backwards-compatible migration: if default Yugantar workspace has no namespaced key yet,
  // check legacy key once.
  const val = store.read<T | null>(namespacedKey, null as any);
  if (val !== null && val !== undefined) return val;
  if (workspaceId === YUGANTAR_DEFAULT_CONFIG.workspaceId) {
    return store.read<T>(key, fallback);
  }
  return fallback;
}

export function writeWorkspaceData<T>(workspaceId: string, key: string, value: T): void {
  const namespacedKey = `ws:${workspaceId}:${key}`;
  if (!isBrowserStorage()) {
    _memWsData.set(namespacedKey, JSON.stringify(value));
    return;
  }
  store.write(namespacedKey, value);
}

export function resetWorkspaceStorageForTests(): void {
  _memWorkspaces = null;
  _memActiveId = null;
  _memWsData.clear();
  setActiveBusinessConfig(YUGANTAR_DEFAULT_CONFIG);
}

export { createBusinessConfigFromPreset };
