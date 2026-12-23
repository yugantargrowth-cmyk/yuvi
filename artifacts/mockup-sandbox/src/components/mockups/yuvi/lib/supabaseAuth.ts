// lib/supabaseAuth.ts — Single-Owner Supabase Authentication & RLS Session Manager
// Protects all PostgREST endpoints and guarantees owner isolation (auth.uid() = owner_id).

export const DEFAULT_SUPABASE_URL = "https://alievzfakvarlnoqwnkp.supabase.co";
export const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFsaWV2emZha3Zhcmxub3F3bmtwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzODA5MDIsImV4cCI6MjEwNjk1NjkwMn0.4R3W-y2o5995kbrZp02X7YY2LRMu_2H_A96GWGgm7gs";

export interface OwnerSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  user: {
    id: string;
    email: string;
    role: string;
  };
}

const STORAGE_SESSION_KEY = "yuvi:owner_session_v1";

export class SupabaseAuthManager {
  private currentSession: OwnerSession | null = null;
  private supabaseUrl: string;
  private anonKey: string;

  constructor(url: string = DEFAULT_SUPABASE_URL, anonKey: string = DEFAULT_SUPABASE_ANON_KEY) {
    this.supabaseUrl = url.trim().replace(/\/$/, "");
    this.anonKey = anonKey.trim();
    this.loadSessionFromStorage();
  }

  private loadSessionFromStorage(): void {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      const raw = localStorage.getItem(STORAGE_SESSION_KEY);
      if (raw) {
        const session: OwnerSession = JSON.parse(raw);
        // Verify expiry
        if (session.expiresAt && session.expiresAt > Date.now()) {
          this.currentSession = session;
        } else {
          this.currentSession = null;
          localStorage.removeItem(STORAGE_SESSION_KEY);
        }
      }
    } catch {
      this.currentSession = null;
    }
  }

  public saveSession(session: OwnerSession): void {
    this.currentSession = session;
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
      }
    } catch {
      // storage error fallback
    }
  }

  public clearSession(): void {
    this.currentSession = null;
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.removeItem(STORAGE_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }

  public getSession(): OwnerSession | null {
    if (!this.currentSession) {
      this.loadSessionFromStorage();
    }
    return this.currentSession;
  }

  public isAuthenticated(): boolean {
    const session = this.getSession();
    return Boolean(session && session.accessToken && session.expiresAt > Date.now());
  }

  public getOwnerId(): string | null {
    const session = this.getSession();
    return session ? session.user.id : null;
  }

  /**
   * Returns HTTP headers for Supabase PostgREST queries.
   * If authenticated, passes the user's JWT so auth.uid() equals owner_id.
   * If unauthenticated, passes ONLY the public anon key.
   * Under Row Level Security, unauthenticated anon queries return 0 rows.
   */
  public getHeaders(): Record<string, string> {
    const session = this.getSession();
    if (session && session.accessToken) {
      return {
        apikey: this.anonKey,
        Authorization: `Bearer ${session.accessToken}`,
        "Content-Type": "application/json",
      };
    }

    // Unauthenticated public anon query
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${this.anonKey}`,
      "Content-Type": "application/json",
    };
  }

  /**
   * Authenticate owner using email and password via Supabase Auth GoTrue endpoint.
   */
  public async signInWithPassword(email: string, password: string): Promise<{ ok: boolean; session?: OwnerSession; error?: string }> {
    try {
      const res = await fetch(`${this.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: this.anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { ok: false, error: err.error_description || err.message || `Auth failed: ${res.status}` };
      }

      const data = await res.json();
      const expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
      const session: OwnerSession = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt,
        user: {
          id: data.user.id,
          email: data.user.email,
          role: data.user.role || "authenticated",
        },
      };

      this.saveSession(session);
      return { ok: true, session };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Self-service customer registration via Supabase Auth GoTrue /signup.
   * Never grants SUPER_ADMIN privileges.
   */
  public async signUp(
    email: string,
    password: string,
    fullName: string = "",
  ): Promise<{ ok: boolean; session?: OwnerSession; emailVerificationPending?: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.supabaseUrl}/auth/v1/signup`, {
        method: "POST",
        headers: {
          apikey: this.anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          data: { full_name: fullName.trim() },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error_description || data.msg || data.message || `Signup failed: ${res.status}` };
      }

      if (data.access_token && data.user) {
        const expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
        const session: OwnerSession = {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt,
          user: {
            id: data.user.id,
            email: data.user.email,
            role: data.user.role || "authenticated",
          },
        };
        this.saveSession(session);
        return { ok: true, session, emailVerificationPending: false };
      }

      return { ok: true, emailVerificationPending: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Refreshes an expired or near-expiry Supabase session using refreshToken.
   */
  public async refreshSession(): Promise<{ ok: boolean; session?: OwnerSession; error?: string }> {
    const current = this.getSession();
    if (!current?.refreshToken) {
      return { ok: false, error: "No refresh token available." };
    }
    try {
      const res = await fetch(`${this.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: this.anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current.refreshToken }),
      });
      if (!res.ok) {
        this.clearSession();
        return { ok: false, error: `Refresh failed: ${res.status}` };
      }
      const data = await res.json();
      const session: OwnerSession = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || current.refreshToken,
        expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
        user: {
          id: data.user?.id || current.user.id,
          email: data.user?.email || current.user.email,
          role: data.user?.role || current.user.role,
        },
      };
      this.saveSession(session);
      return { ok: true, session };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Establish a deterministic offline owner session for local testing / PWA offline usage.
   */
  public initializeLocalOwner(ownerId: string = "yugantar-owner-shlok", email: string = "shlok@yugantargrowth.com"): OwnerSession {
    const session: OwnerSession = {
      accessToken: `local_owner_token_${ownerId}`,
      expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000,
      user: {
        id: ownerId,
        email,
        role: "owner",
      },
    };
    this.saveSession(session);
    return session;
  }
}

export const supabaseAuth = new SupabaseAuthManager();
