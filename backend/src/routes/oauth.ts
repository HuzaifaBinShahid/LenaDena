import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";
import { SupabaseOAuth, type OAuthFailure } from "../oauth/supabaseOAuth.js";
import { contactFrom } from "../pages/layout.js";
import { approvalPage, problemPage, returnPage, signInPage } from "../pages/oauthConsent.js";

/**
 * How an assistant gets a person's permission. Supabase is the OAuth server (it registers assistants, issues and
 * renews their tokens); this adds the two things it leaves to the app:
 *
 *   GET  /.well-known/oauth-protected-resource[/mcp]   tells the assistant which server signs people in (RFC 9728)
 *   GET  /oauth/consent?authorization_id=...           where Supabase sends the person: sign in, then approve or not
 *
 * The person's access token lives in a strict, HttpOnly cookie for ten minutes between the two forms. A strict cookie
 * is not sent when another site opens the page, so it always starts at the sign-in form.
 */

const COOKIE = "__Host-ld_consent";
const COOKIE_RULES = "Path=/; Secure; HttpOnly; SameSite=Strict";
const COOKIE_SECONDS = 600;
const AUTHORIZATION_ID = /^[A-Za-z0-9_-]{8,128}$/;

const consentToken = (request: FastifyRequest) =>
  (request.headers.cookie ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export const oauthRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (fastify, { config }) => {
  const { publicApiUrl, supabaseUrl, supabasePublishableKey } = config;
  if (!publicApiUrl || !supabaseUrl || !supabasePublishableKey) throw new Error("OAuth routes need PUBLIC_API_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY");
  const contact = contactFrom(config);
  const oauth = new SupabaseOAuth(supabaseUrl, supabasePublishableKey);

  const metadata = {
    resource: `${publicApiUrl}/mcp`,
    authorization_servers: [`${supabaseUrl.replace(/\/+$/, "")}/auth/v1`],
    bearer_methods_supported: ["header"],
    scopes_supported: ["email"],
    resource_name: "Fairvault",
  };
  for (const path of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
    fastify.get(path, { schema: { hide: true } }, async (_request, reply) => reply.header("cache-control", "public, max-age=300").send(metadata));
  }

  fastify.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string", bodyLimit: 8 * 1024 }, (_request, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });

  const html = (reply: FastifyReply, status: number, page: string) => reply
    .code(status)
    .type("text/html; charset=utf-8")
    .header("cache-control", "no-store")
    // The API's default policy sends no origin at all with a form; this keeps it for our own forms only.
    .header("referrer-policy", "same-origin")
    .header("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
    .header("x-frame-options", "DENY")
    .send(page);
  const forget = (reply: FastifyReply) => reply.header("set-cookie", `${COOKIE}=; ${COOKIE_RULES}; Max-Age=0`);
  const statusFor = (reason: OAuthFailure) => (reason === "unavailable" ? 503 : reason === "too_many" ? 429 : 400);

  const form = (request: FastifyRequest) => (request.body && typeof request.body === "object" ? request.body as Record<string, string> : {});
  /** Only our own page may post these forms: a form on another site would act with the person's cookie or sign them in as someone else. */
  const ownForm = async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.headers.origin !== publicApiUrl) return html(reply, 403, problemPage(contact, "expired"));
  };

  fastify.get("/oauth/consent", { schema: { hide: true } }, async (request, reply) => {
    const id = (request.query as Record<string, unknown>).authorization_id;
    if (typeof id !== "string" || !AUTHORIZATION_ID.test(id)) return html(reply, 400, problemPage(contact, "expired"));
    return html(reply, 200, signInPage(contact, id));
  });

  fastify.post("/oauth/consent/sign-in", {
    schema: { hide: true },
    preValidation: ownForm,
    // Per address tried, not per caller: guessing one person's password from many places counts together.
    config: { rateLimit: { max: 10, timeWindow: "10 minutes", hook: "preHandler", keyGenerator: (request: FastifyRequest) => `consent:${(form(request).email ?? "").trim().toLowerCase()}` } },
  }, async (request, reply) => {
    const { authorization_id: id = "", email = "", password = "" } = form(request);
    if (!AUTHORIZATION_ID.test(id)) return html(reply, 400, problemPage(contact, "expired"));
    const address = email.trim().toLowerCase();
    if (!address || address.length > 254 || !password || password.length > 200) return html(reply, 400, signInPage(contact, id, "wrong_password", address.slice(0, 254)));
    const session = await oauth.signIn(address, password);
    if (!session.ok) return html(reply, statusFor(session.reason), signInPage(contact, id, session.reason, address));
    const asked = await oauth.details(session.value, id);
    if (!asked.ok) return html(reply, statusFor(asked.reason), problemPage(contact, asked.reason));
    if (asked.value.kind === "approved") return html(reply, 200, returnPage(contact, asked.value.redirectUrl, true));
    reply.header("set-cookie", `${COOKIE}=${session.value}; ${COOKIE_RULES}; Max-Age=${COOKIE_SECONDS}`);
    return html(reply, 200, approvalPage(contact, id, asked.value));
  });

  fastify.post("/oauth/consent/decision", { schema: { hide: true }, preValidation: ownForm }, async (request, reply) => {
    const { authorization_id: id = "", decision } = form(request);
    const token = consentToken(request);
    forget(reply);
    if (!token || !AUTHORIZATION_ID.test(id) || (decision !== "approve" && decision !== "deny")) return html(reply, 400, problemPage(contact, "expired"));
    const answer = await oauth.decide(token, id, decision === "approve");
    if (!answer.ok) return html(reply, statusFor(answer.reason), problemPage(contact, answer.reason));
    return html(reply, 200, returnPage(contact, answer.value, decision === "approve"));
  });
};
