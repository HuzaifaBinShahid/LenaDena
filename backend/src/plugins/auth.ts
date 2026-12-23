import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { AppConfig } from "../config.js";
import { DomainError } from "../domain/errors.js";
import { supabaseCallName, traced } from "../observability/upstream.js";

/** The claims of an access token Supabase has already verified; {} when it cannot be read. */
function claimsOf(token: string): { amr?: unknown; client_id?: unknown } {
  try {
    const payload: unknown = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? payload : {};
  } catch {
    return {};
  }
}

/** When the session was opened with a password (unix seconds), from the `amr` claim; anything unexpected gives undefined. */
function passwordSignInAt({ amr }: { amr?: unknown }): number | undefined {
  if (!Array.isArray(amr)) return undefined;
  const times = amr.flatMap((entry: unknown) => {
    const { method, timestamp } = (entry ?? {}) as { method?: unknown; timestamp?: unknown };
    return method === "password" && typeof timestamp === "number" && Number.isFinite(timestamp) ? [timestamp] : [];
  });
  return times.length ? Math.max(...times) : undefined;
}

/**
 * Turns `Authorization: Bearer <Supabase access token>` into `request.authUser` for every /v1 route. Accounts sign
 * up and sign in directly with Supabase Auth (email and password), so the API has no public sign-in routes: every
 * /v1 request needs a token Supabase vouches for.
 *
 * An assistant connected through Supabase's OAuth server holds a token that looks the same except for its `client_id`
 * claim. People approve those for reading balances only, so they work on /mcp and are refused on every /v1 route
 * (which can write, and delete the account); the app's own tokens are refused on /mcp.
 */
export const authPlugin = fp(async function authPlugin(fastify, config: AppConfig) {
  const supabase = config.authMode === "supabase" && config.supabaseUrl && config.supabaseSecretKey
    ? createClient(config.supabaseUrl, config.supabaseSecretKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: traced(fetch, supabaseCallName) } })
    : null;

  fastify.decorateRequest("authUser");
  fastify.addHook("onRequest", async (request, reply) => {
    // Decide from the route that matched, not the raw URL: `/%76%31/me/plan` is the same route as `/v1/me/plan` once
    // the router decodes it, but its raw text does not start with "/v1/". A request that matches no route gets a 404
    // before any handler runs, so it needs no check.
    const isMcp = request.routeOptions.url === "/mcp" && config.authMode === "supabase";
    if (!isMcp && !request.routeOptions.url?.startsWith("/v1/")) {
      return;
    }
    // Tells an MCP client where to sign in (RFC 9728). Only sent with a 401.
    const challenge = () => {
      if (isMcp) reply.header("www-authenticate", `Bearer resource_metadata="${config.publicApiUrl}/.well-known/oauth-protected-resource/mcp"`);
    };
    if (config.authMode === "demo") {
      const header = request.headers["x-user-id"];
      request.authUser = { id: typeof header === "string" && header ? header : "demo-user" };
      return;
    }
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ") || !supabase) {
      challenge();
      throw new DomainError("A bearer token is required", 401, "unauthorized");
    }
    const token = authorization.slice("Bearer ".length);
    const { data, error } = await supabase.auth.getUser(token);
    // A 401 tells the client its session is over; an unreachable Auth service must not say that.
    if (error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500)) {
      request.log.warn({ err: error }, "could not verify bearer token");
      throw new DomainError("Sign-in could not be checked right now. Try again in a moment.", 503, "auth_unavailable");
    }
    if (error || !data.user) {
      challenge();
      throw new DomainError("The bearer token is invalid or expired", 401, "unauthorized");
    }
    // Group invites are matched to the account's email address, so an address nobody has proven they own must not
    // reach any data. With "Confirm email" on, Supabase issues no session before the link is opened, so this is a
    // second lock. It does not replace that dashboard setting: with "Confirm email" off, Supabase fills in
    // `email_confirmed_at` itself and this check passes.
    if (!data.user.email_confirmed_at) {
      throw new DomainError("Confirm your email address first: open the link we sent to your inbox.", 403, "email_not_confirmed");
    }
    const claims = claimsOf(token);
    // Any client_id at all marks an OAuth token, so an odd value is refused on /v1 rather than let through.
    const fromAssistant = claims.client_id !== undefined && claims.client_id !== null && claims.client_id !== "";
    if (fromAssistant && !isMcp) {
      throw new DomainError("A connected assistant can only use the MCP endpoint", 403, "assistant_not_allowed");
    }
    if (isMcp && !fromAssistant) {
      challenge();
      throw new DomainError("Connect through the assistant's own sign-in", 401, "unauthorized");
    }
    const signedInAt = passwordSignInAt(claims);
    request.authUser = {
      id: data.user.id,
      ...(data.user.email ? { email: data.user.email } : {}),
      ...(signedInAt !== undefined ? { passwordSignInAt: signedInAt } : {}),
      ...(fromAssistant ? { oauthClientId: String(claims.client_id) } : {}),
    };
  });
} as FastifyPluginAsync<AppConfig>);
