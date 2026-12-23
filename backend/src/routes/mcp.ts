/**
 * POST /mcp: the Model Context Protocol endpoint (Streamable HTTP, no sessions). Two modes:
 *
 *   demo   demo sign-in, never in production: the demo person's data, and only for callers on this computer
 *   oauth  real sign-in: the caller holds a token from Supabase's OAuth server, checked in plugins/auth.ts, and reads
 *          that person's own ledger. People sign in and approve on /oauth/consent (routes/oauth.ts)
 *
 * Input and output are validated by the MCP SDK from the tools' schemas, which is why this route has no TypeBox schema.
 */
import { localhostHostValidation, localhostOriginValidation, toNodeHandler, type NodeIncomingMessageLike } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { FastifyPluginAsync } from "fastify";
import type { AppConfig } from "../config.js";
import { createLedgerMcpServer } from "../mcp/server.js";

const DEMO_USER_ID = "demo-user";
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export type McpMode = "demo" | "oauth";

export function mcpMode(config: Pick<AppConfig, "mcpEnabled" | "authMode" | "nodeEnv" | "publicApiUrl" | "supabaseUrl" | "supabasePublishableKey">): McpMode | undefined {
  if (!config.mcpEnabled) return undefined;
  if (config.authMode === "demo") return config.nodeEnv === "production" ? undefined : "demo";
  return config.publicApiUrl && config.supabaseUrl && config.supabasePublishableKey ? "oauth" : undefined;
}

export const mcpRoutes: FastifyPluginAsync<{ mode: McpMode }> = async (fastify, { mode }) => {
  const hostAllowed = localhostHostValidation();
  const originAllowed = localhostOriginValidation();
  const handler = createMcpHandler(({ authInfo }) => {
    const userId = authInfo?.extra?.userId;
    if (typeof userId !== "string" || !userId) throw new Error("MCP request without a verified person");
    return createLedgerMcpServer({ ledger: fastify.ledger, userId, onError: (error) => fastify.log.error({ err: error }, "MCP tool failed") });
  });
  const serve = toNodeHandler(handler);
  fastify.addHook("onClose", async () => handler.close());

  fastify.route({
    method: ["GET", "POST", "DELETE"],
    url: "/mcp",
    schema: { hide: true },
    handler: async (request, reply) => {
      if (mode === "demo" && !LOOPBACK.has(request.ip)) {
        return reply.code(403).send({ statusCode: 403, code: "forbidden", message: "The demo MCP endpoint only answers this computer" });
      }
      // The SDK writes the response itself. In demo mode, with no token to ask for, its Host and Origin guards stop a
      // web page from reaching the endpoint through DNS rebinding; each answers 403 on its own.
      reply.hijack();
      if (mode === "demo" && (!hostAllowed(request.raw, reply.raw) || !originAllowed(request.raw, reply.raw))) return;
      const userId = mode === "demo" ? DEMO_USER_ID : request.authUser.id;
      // Node types `method` and `url` as possibly missing; on a request a server received they are always set.
      const raw = request.raw as NodeIncomingMessageLike;
      raw.auth = { token: "", clientId: mode === "demo" ? "demo" : request.authUser.oauthClientId ?? "", scopes: [], extra: { userId } };
      await serve(raw, reply.raw, request.body);
    },
  });
};
