import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import type { AppConfig } from "../config.js";
import { MemoryLedgerRepository } from "../repositories/MemoryLedgerRepository.js";

const ID = "auth_request_0001";
const PUBLIC = "https://api.example.com";
const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const APP_TOKEN = jwt({ sub: "demo-user", amr: [{ method: "password", timestamp: 1 }] });
const ASSISTANT_TOKEN = jwt({ sub: "demo-user", client_id: "claude-client", amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }] });

/** Speaks just enough of Supabase Auth: password sign-in, who a token belongs to, and the OAuth server's consent calls. */
class FakeAuth {
  url = "";
  confirmed = true;
  signInStatus = 200;
  client = { name: "Claude" };
  redirectUri = "https://claude.ai/api/mcp/auth_callback";
  alreadyApproved = false;
  readonly decisions: Array<{ token: string; action: string }> = [];
  private server!: Server;

  async start() {
    this.server = createServer(async (request, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) as Record<string, string> : {};
      const send = (status: number, value: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
      const token = request.headers.authorization?.replace("Bearer ", "") ?? "";
      const known = token === APP_TOKEN || token === ASSISTANT_TOKEN;
      const user = { id: "demo-user", email: "huzaifa@example.com", email_confirmed_at: this.confirmed ? "2026-11-01T00:00:00Z" : null };
      const redirect = (extra: string) => ({ redirect_url: `${this.redirectUri}?${extra}&state=a"b` });
      if (request.url === "/auth/v1/token?grant_type=password") {
        if (this.signInStatus !== 200) return send(this.signInStatus, {});
        return body.password === "right-pass-1" ? send(200, { access_token: APP_TOKEN, refresh_token: "refresh-secret", user }) : send(400, { error_code: "invalid_credentials" });
      }
      if (!known) return send(401, { error_code: "bad_jwt", msg: "invalid JWT" });
      if (request.url === "/auth/v1/user") return send(200, { aud: "authenticated", role: "authenticated", ...user, app_metadata: {}, user_metadata: {}, created_at: "2026-11-01T00:00:00Z" });
      if (request.url === `/auth/v1/oauth/authorizations/${ID}`) return send(200, this.alreadyApproved ? redirect("code=old") : { authorization_id: ID, redirect_uri: this.redirectUri, client: this.client, user, scope: "email" });
      if (request.url === `/auth/v1/oauth/authorizations/${ID}/consent`) {
        this.decisions.push({ token, action: body.action ?? "" });
        return send(200, redirect(body.action === "approve" ? "code=abc" : "error=access_denied"));
      }
      return send(404, {});
    });
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }
  stop() { return new Promise<void>((resolve) => { this.server.close(() => resolve()); this.server.closeAllConnections(); }); }
}

const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => { for (const clean of cleanups.splice(0).reverse()) await clean(); });

async function setup(config: Partial<AppConfig> = {}) {
  const auth = await new FakeAuth().start();
  const { app } = await buildApp({
    config: { nodeEnv: "test", authMode: "supabase", supabaseUrl: auth.url, supabaseSecretKey: "secret", supabasePublishableKey: "publishable", mcpEnabled: true, publicApiUrl: PUBLIC, ...config },
    repository: new MemoryLedgerRepository(),
  });
  cleanups.push(() => auth.stop(), () => app.close());
  return { auth, app };
}

const post = (app: FastifyInstance, url: string, fields: Record<string, string>, headers: Record<string, string> = {}) =>
  app.inject({ method: "POST", url, headers: { origin: PUBLIC, "content-type": "application/x-www-form-urlencoded", ...headers }, payload: new URLSearchParams(fields).toString() });
const signIn = (app: FastifyInstance, fields: Record<string, string> = {}, headers = {}) =>
  post(app, "/oauth/consent/sign-in", { authorization_id: ID, email: " Huzaifa@Example.com ", password: "right-pass-1", ...fields }, headers);
const cookieOf = (response: { headers: Record<string, unknown> }) => String(response.headers["set-cookie"] ?? "");

describe("connecting an assistant", () => {
  it("tells an assistant without a token where to sign in", async () => {
    const { app, auth } = await setup();
    const refused = await app.inject({ method: "POST", url: "/mcp", payload: {} });
    expect(refused.statusCode).toBe(401);
    expect(refused.headers["www-authenticate"]).toBe(`Bearer resource_metadata="${PUBLIC}/.well-known/oauth-protected-resource/mcp"`);
    for (const url of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
      expect((await app.inject({ url })).json()).toMatchObject({ resource: `${PUBLIC}/mcp`, authorization_servers: [`${auth.url}/auth/v1`] });
    }
  });

  it("goes from sign-in to approval and back, and the assistant can then read that person's balances", async () => {
    const { app, auth } = await setup();
    const first = await app.inject({ url: `/oauth/consent?authorization_id=${ID}` });
    expect(first.statusCode).toBe(200);
    expect(first.body).toContain('type="password"');

    const asked = await signIn(app);
    expect(asked.statusCode).toBe(200);
    expect(asked.body).toContain("<strong>Claude</strong>");
    expect(asked.body).toContain("<strong>claude.ai</strong>");
    expect(asked.body).not.toContain(APP_TOKEN);
    expect(asked.body + cookieOf(asked)).not.toContain("refresh-secret");
    expect(cookieOf(asked)).toMatch(/^__Host-ld_consent=.+; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=600$/);
    expect(auth.decisions).toEqual([]);

    const done = await post(app, "/oauth/consent/decision", { authorization_id: ID, decision: "approve" }, { cookie: cookieOf(asked).split(";")[0]! });
    expect(auth.decisions).toEqual([{ token: APP_TOKEN, action: "approve" }]);
    expect(done.body).toContain('content="0;url=https://claude.ai/api/mcp/auth_callback?code=abc&amp;state=a');
    expect(done.body).not.toContain('a"b');
    expect(cookieOf(done)).toContain("Max-Age=0");

    await app.listen({ host: "127.0.0.1", port: 0 });
    const client = new Client({ name: "test", version: "1.0.0" });
    cleanups.push(() => client.close());
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${(app.server.address() as AddressInfo).port}/mcp`), { requestInit: { headers: { authorization: `Bearer ${ASSISTANT_TOKEN}` } } }));
    const result = await client.callTool({ name: "get_balances", arguments: {} });
    expect(result.structuredContent).toMatchObject({ individual: [{ person: "Ali" }] });
  });

  it("records a refusal as one", async () => {
    const { app, auth } = await setup();
    const asked = await signIn(app);
    const done = await post(app, "/oauth/consent/decision", { authorization_id: ID, decision: "deny" }, { cookie: cookieOf(asked).split(";")[0]! });
    expect(auth.decisions[0]?.action).toBe("deny");
    expect(done.body).toContain("Not allowed");
  });

  it("skips the question for an assistant approved before, but never the sign-in", async () => {
    const { app, auth } = await setup();
    auth.alreadyApproved = true;
    expect((await signIn(app)).body).toContain("code=old");
  });
});

describe("what a connected assistant may not do", () => {
  it("cannot use the rest of the API, and cannot delete the account even right after a password sign-in", async () => {
    const { app } = await setup();
    const headers = { authorization: `Bearer ${ASSISTANT_TOKEN}` };
    expect((await app.inject({ url: "/v1/me/plan", headers })).json()).toMatchObject({ code: "assistant_not_allowed" });
    expect((await app.inject({ method: "POST", url: "/v1/me/delete", headers, payload: { confirm: "DELETE" } })).statusCode).toBe(403);
  });

  it("is refused on /v1 even while the MCP endpoint is off", async () => {
    const { app } = await setup({ mcpEnabled: false });
    expect((await app.inject({ url: "/v1/me/plan", headers: { authorization: `Bearer ${ASSISTANT_TOKEN}` } })).statusCode).toBe(403);
    expect((await app.inject({ url: `/oauth/consent?authorization_id=${ID}` })).statusCode).toBe(404);
  });

  it("the app's own token works on /v1 and not on /mcp; an unconfirmed address works nowhere", async () => {
    const { app, auth } = await setup();
    expect((await app.inject({ url: "/v1/me/plan", headers: { authorization: `Bearer ${APP_TOKEN}` } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/mcp", headers: { authorization: `Bearer ${APP_TOKEN}` }, payload: {} })).statusCode).toBe(401);
    auth.confirmed = false;
    expect((await app.inject({ method: "POST", url: "/mcp", headers: { authorization: `Bearer ${ASSISTANT_TOKEN}` }, payload: {} })).statusCode).toBe(403);
  });
});

describe("the approval pages", () => {
  it("refuse forms from other sites, or with no origin", async () => {
    const { app, auth } = await setup();
    for (const origin of ["https://evil.example", "null", ""]) {
      expect((await signIn(app, {}, { origin })).statusCode).toBe(403);
      expect((await post(app, "/oauth/consent/decision", { authorization_id: ID, decision: "approve" }, { origin, cookie: `__Host-ld_consent=${APP_TOKEN}` })).statusCode).toBe(403);
    }
    expect(auth.decisions).toEqual([]);
  });

  it("cannot be framed, cached or run script", async () => {
    const { app } = await setup();
    const { headers, body } = await app.inject({ url: `/oauth/consent?authorization_id=${ID}` });
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["referrer-policy"]).toBe("same-origin");
    expect(body).not.toContain("<script");
  });

  it("need the sign-in cookie before an answer counts", async () => {
    const { app, auth } = await setup();
    expect((await post(app, "/oauth/consent/decision", { authorization_id: ID, decision: "approve" })).statusCode).toBe(400);
    expect(auth.decisions).toEqual([]);
  });

  it("explain a wrong password, an unconfirmed address and an outage without repeating the password", async () => {
    const { app, auth } = await setup();
    const wrong = await signIn(app, { password: "wrong-pass-9" });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.body).toContain("isn&#39;t right".replace("&#39;", "'"));
    expect(wrong.body).not.toContain("wrong-pass-9");
    auth.confirmed = false;
    expect((await signIn(app)).body).toContain("Confirm your email");
    auth.signInStatus = 500;
    expect((await signIn(app)).statusCode).toBe(503);
  });

  it("limit guesses at one person's password, however the address is written", async () => {
    const { app } = await setup();
    for (let i = 0; i < 10; i += 1) expect((await signIn(app, { email: i % 2 ? "HUZAIFA@example.com" : "huzaifa@example.com", password: "nope" })).statusCode).toBe(400);
    expect((await signIn(app)).statusCode).toBe(429);
    expect((await signIn(app, { email: "sara@example.com" })).statusCode).toBe(200);
  });

  it("show an assistant's name as plain text, and refuse a way back that would run script", async () => {
    const { app, auth } = await setup();
    auth.client = { name: `<img src=x onerror=alert(1)>\u202e${"x".repeat(300)}` };
    const asked = await signIn(app);
    expect(asked.body).not.toContain("<img");
    expect(asked.body).not.toContain("\u202e");
    expect(asked.body).not.toContain("x".repeat(80));
    auth.redirectUri = "javascript:alert(1)//";
    const unsafe = await signIn(app);
    expect(unsafe.statusCode).toBe(400);
    expect(unsafe.body).not.toContain("javascript:");
  });

  it("refuse a request id that is not one", async () => {
    const { app } = await setup();
    for (const url of ["/oauth/consent", "/oauth/consent?authorization_id=../../user", `/oauth/consent?authorization_id=${ID}&authorization_id=${ID}`]) expect((await app.inject({ url })).statusCode).toBe(400);
  });
});

describe("switching it on", () => {
  it.each([["no public address", { publicApiUrl: "" }], ["a public address without https", { publicApiUrl: "http://api.example.com" }]])("stays off with %s", async (_why, config) => {
    const { app } = await setup(config);
    expect((await app.inject({ method: "POST", url: "/mcp", payload: {} })).statusCode).toBe(404);
  });
  it("runs in production with real sign-in", async () => {
    const { app } = await setup({ nodeEnv: "production" });
    expect((await app.inject({ method: "POST", url: "/mcp", payload: {} })).statusCode).toBe(401);
  });
});
