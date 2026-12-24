import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import type { AppConfig } from "../config.js";
import { MemoryLedgerRepository } from "../repositories/MemoryLedgerRepository.js";

const apps: FastifyInstance[] = [];
const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function start(config: Partial<AppConfig> = {}, repository = new MemoryLedgerRepository()) {
  const { app } = await buildApp({ config: { nodeEnv: "test", authMode: "demo", mcpEnabled: true, ...config }, repository });
  apps.push(app);
  await app.listen({ host: "127.0.0.1", port: 0 });
  return { app, url: new URL(`http://127.0.0.1:${(app.server.address() as AddressInfo).port}/mcp`) };
}

async function connect(url: URL) {
  const client = new Client({ name: "mcp-test", version: "1.0.0" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(url));
  return client;
}

const text = (result: { content?: unknown }) => (result.content as Array<{ text: string }>)[0]?.text ?? "";

describe("MCP endpoint", () => {
  it("lists three read-only tools with schemas", async () => {
    const client = await connect((await start()).url);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(["get_balances", "get_group_details", "list_people"]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.outputSchema).toBeDefined();
    }
  });

  it("returns the demo balances without email addresses", async () => {
    const client = await connect((await start()).url);
    const result = await client.callTool({ name: "get_balances", arguments: {} });
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as { individual: unknown[]; groups: Array<{ name: string }> };
    // Ali: one open entry (the camera loan is settled).
    expect(data.individual).toEqual([{ person: "Ali", standing: "you_owe_them", balance: { currency: "PKR", amountMinor: 185000, formatted: "PKR 1,850" }, openEntries: 1 }]);
    expect(data.groups.map((group) => group.name).sort()).toEqual(["Flat bills", "Weekend crew"]);
    expect(text(result)).not.toContain("@");
  });

  it("lists saved people with what is open", async () => {
    const client = await connect((await start()).url);
    const result = await client.callTool({ name: "list_people", arguments: {} });
    expect(result.structuredContent).toMatchObject({ people: [{ name: "Ali", openBalances: [{ standing: "you_owe_them" }] }] });
    expect(text(result)).not.toContain("@");
  });

  it("finds a group by name whatever the case", async () => {
    const client = await connect((await start()).url);
    const result = await client.callTool({ name: "get_group_details", arguments: { group: "weekend CREW" } });
    expect(result.structuredContent).toMatchObject({ groupId: "weekend-crew", members: ["Huzaifa (you)", "Sara", "Hamza"] });
    expect(text(result)).not.toContain("@");
  });

  it("says which groups exist when the name is unknown", async () => {
    const client = await connect((await start()).url);
    const result = await client.callTool({ name: "get_group_details", arguments: { group: "Trip" } });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("Weekend crew");
  });

  it("refuses a call without the group", async () => {
    const client = await connect((await start()).url);
    const result = await client.callTool({ name: "get_group_details", arguments: {} }).catch((error: Error) => ({ isError: true, content: [{ text: error.message }] }));
    expect(result.isError).toBe(true);
  });

  it("hides the details of an unexpected failure", async () => {
    class Broken extends MemoryLedgerRepository {
      override async getPlan(): Promise<never> {
        throw new Error("connection string postgres://secret");
      }
    }
    const client = await connect((await start({}, new Broken())).url);
    const result = await client.callTool({ name: "get_balances", arguments: {} });
    expect(result.isError).toBe(true);
    expect(text(result)).not.toContain("secret");
  });

  it("refuses a web page's origin", async () => {
    const { url } = await start();
    const response = await fetch(url, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
    expect(response.status).toBe(403);
  });

  it("refuses callers from another machine", async () => {
    const { app } = await start();
    const response = await app.inject({ method: "POST", url: "/mcp", remoteAddress: "192.168.1.20", payload: {} });
    expect(response.statusCode).toBe(403);
  });

  it.each([
    ["the switch is off", { mcpEnabled: false }],
    ["production", { nodeEnv: "production" as const }],
    ["real sign-in", { authMode: "supabase" as const, supabaseUrl: "https://abc123.supabase.co", supabaseSecretKey: "sb_secret_test" }],
  ])("does not exist when %s", async (_why, config) => {
    const { app } = await buildApp({ config: { nodeEnv: "test", authMode: "demo", mcpEnabled: true, ...config }, repository: new MemoryLedgerRepository() });
    apps.push(app);
    const response = await app.inject({ method: "POST", url: "/mcp", payload: {} });
    expect(response.statusCode).toBe(404);
  });
});
