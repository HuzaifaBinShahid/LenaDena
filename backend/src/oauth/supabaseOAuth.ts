import { supabaseCallName, traced } from "../observability/upstream.js";

/**
 * The few Supabase Auth calls the approval page makes for a person: sign in, read what an assistant asks for, and
 * record their answer. Plain REST with the publishable key, because supabase-js only does this for a stored session.
 */

/** Why a step failed, in terms the page can explain. */
export type OAuthFailure = "wrong_password" | "email_not_confirmed" | "too_many" | "expired" | "unavailable";
export type OAuthResult<T> = { ok: true; value: T } | { ok: false; reason: OAuthFailure };

export type AuthorizationRequest =
  | { kind: "ask"; clientName: string; redirectUri: string; email: string }
  /** The person approved this assistant before, so Supabase already has the way back. */
  | { kind: "approved"; redirectUrl: string };

// Declared here because the build machine's typings for the global `Response` can be incomplete.
type Reply = { ok: boolean; status: number; json(): Promise<unknown> };
type Json = Record<string, unknown>;
const tracedFetch = traced((url: string, init: object) => fetch(url, init as never) as unknown as Promise<Reply>, supabaseCallName);
const TIMEOUT_MS = 8000;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const record = (value: unknown): Json => (value && typeof value === "object" ? value as Json : {});

/** Only addresses a browser can safely be sent to: an app's own scheme is fine, a script or inline page is not. */
export function safeRedirect(value: string): boolean {
  try {
    return !["javascript:", "data:", "vbscript:", "blob:", "file:", "about:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export class SupabaseOAuth {
  constructor(private readonly url: string, private readonly publishableKey: string) {}

  private async call(method: "GET" | "POST", path: string, token?: string, body?: Json): Promise<{ status: number; data: Json }> {
    try {
      const response = await tracedFetch(`${this.url.replace(/\/+$/, "")}/auth/v1${path}`, {
        method,
        headers: { apikey: this.publishableKey, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return { status: response.status, data: record(await response.json().catch(() => null)) };
    } catch {
      return { status: 0, data: {} };
    }
  }

  private failure(status: number, otherwise: OAuthFailure): { ok: false; reason: OAuthFailure } {
    if (status === 429) return { ok: false, reason: "too_many" };
    return { ok: false, reason: status === 0 || status >= 500 ? "unavailable" : otherwise };
  }

  /** The access token of a fresh session. The refresh token is dropped: the page needs a few minutes, not a session. */
  async signIn(email: string, password: string): Promise<OAuthResult<string>> {
    const { status, data } = await this.call("POST", "/token?grant_type=password", undefined, { email, password });
    const token = text(data.access_token);
    if (status === 200 && token) {
      return text(record(data.user).email_confirmed_at) ? { ok: true, value: token } : { ok: false, reason: "email_not_confirmed" };
    }
    if (data.error_code === "email_not_confirmed") return { ok: false, reason: "email_not_confirmed" };
    return this.failure(status, "wrong_password");
  }

  async details(token: string, authorizationId: string): Promise<OAuthResult<AuthorizationRequest>> {
    const { status, data } = await this.call("GET", `/oauth/authorizations/${encodeURIComponent(authorizationId)}`, token);
    if (status !== 200) return this.failure(status, "expired");
    if (safeRedirect(text(data.redirect_url))) return { ok: true, value: { kind: "approved", redirectUrl: text(data.redirect_url) } };
    const redirectUri = text(data.redirect_uri);
    if (!text(data.authorization_id) || !safeRedirect(redirectUri)) return { ok: false, reason: "expired" };
    return { ok: true, value: { kind: "ask", clientName: text(record(data.client).name), redirectUri, email: text(record(data.user).email) } };
  }

  /** Records the answer and returns where to send the browser. */
  async decide(token: string, authorizationId: string, approve: boolean): Promise<OAuthResult<string>> {
    const { status, data } = await this.call("POST", `/oauth/authorizations/${encodeURIComponent(authorizationId)}/consent`, token, { action: approve ? "approve" : "deny" });
    const redirectUrl = text(data.redirect_url);
    if (status !== 200 || !safeRedirect(redirectUrl)) return this.failure(status, "expired");
    return { ok: true, value: redirectUrl };
  }
}
