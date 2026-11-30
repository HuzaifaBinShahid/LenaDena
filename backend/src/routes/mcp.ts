/**
 * POST /mcp: the Model Context Protocol endpoint (Streamable HTTP, no sessions).
 *
 * Demo mode only for now. It has no sign-in of its own yet, so it is registered only when MCP_ENABLED=true, the API
 * is not in production, and sign-in is the demo one; and it answers only callers on this computer. Opening it to real
 * accounts needs OAuth first. Input and output are validated by the MCP SDK from the tools' schemas, which is why
 * this route has no TypeBox schema.
 */
import { localhostHostValidation, localhostOriginValidation, toNodeHandler, type NodeIncomingMessageLike } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { FastifyPluginAsync } from "fastify";
import type { AppConfig } from "../config.js";
import { createLedgerMcpServer } from "../mcp/server.js";

const DEMO_USER_ID = "demo-user";
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export function mcpAllowed(config: Pick<AppConfig, "mcpEnabled" | "authMode" | "nodeEnv">) {
  return config.mcpEnabled === true && config.authMode === "demo" && config.nodeEnv !== "production";
}

export const mcpRoutes: FastifyPluginAsync = async (fastify) => {
  const hostAllowed = localhostHostValidation();
  const originAllowed = localhostOriginValidation();
  const handler = createMcpHandler(() => createLedgerMcpServer({
    ledger: fastify.ledger,
    userId: DEMO_USER_ID,
    onError: (error) => fastify.log.error({ err: error }, "MCP tool failed"),
  }));
  const serve = toNodeHandler(handler);
  fastify.addHook("onClose", async () => handler.close());

  fastify.route({
    method: ["GET", "POST", "DELETE"],
    url: "/mcp",
    schema: { hide: true },
    handler: async (request, reply) => {
      if (!LOOPBACK.has(request.ip)) {
        return reply.code(403).send({ statusCode: 403, code: "forbidden", message: "The demo MCP endpoint only answers this computer" });
      }
      // The SDK writes the response itself. Its Host and Origin guards stop a web page from reaching the endpoint
      // through DNS rebinding; each answers 403 on its own.
      reply.hijack();
      if (!hostAllowed(request.raw, reply.raw) || !originAllowed(request.raw, reply.raw)) return;
      // Node types `method` and `url` as possibly missing; on a request a server received they are always set.
      await serve(request.raw as NodeIncomingMessageLike, reply.raw, request.body);
    },
  });
};
