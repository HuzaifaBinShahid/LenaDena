/**
 * Fairvault's MCP server: what Claude or another MCP client can ask about one person's ledger. Read-only for now.
 * A new instance is made for every request and is bound to that request's user, so a tool can never be asked about
 * someone else: no tool takes a user id.
 */
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { DomainError } from "../domain/errors.js";
import type { LedgerRepository } from "../repositories/LedgerRepository.js";
import { balancesView, groupView, peopleView } from "./views.js";

type Context = {
  ledger: LedgerRepository;
  userId: string;
  /** Told about unexpected failures; the client only ever gets a plain message. */
  onError?: (error: unknown) => void;
};

const money = z.object({ currency: z.string(), amountMinor: z.number().int(), formatted: z.string() });
const standing = z.enum(["they_owe_you", "you_owe_them", "settled"]);
const openBalance = z.object({ standing, balance: money, openEntries: z.number().int() });

const balancesOutput = z.object({
  individual: z.array(openBalance.extend({ person: z.string() })),
  groups: z.array(z.object({ groupId: z.string(), name: z.string(), standing, balance: money })),
  groupTotals: z.array(z.object({ currency: z.string(), youOwe: money, owedToYou: money })),
  paymentsWaitingForYourReview: z.array(z.object({ from: z.string(), amount: money, group: z.string() })),
});

const peopleOutput = z.object({
  people: z.array(z.object({ name: z.string(), openBalances: z.array(openBalance) })),
});

const groupOutput = z.object({
  groupId: z.string(),
  name: z.string(),
  currency: z.string(),
  yourRole: z.enum(["owner", "admin", "member"]),
  members: z.array(z.string()),
  standing,
  balance: money,
  recentEntries: z.array(z.object({
    title: z.string(),
    date: z.string(),
    kind: z.enum(["expense", "loan", "payment"]),
    yourSide: z.enum(["owed_to_you", "you_owe"]),
    amount: money,
  })),
  moreEntries: z.number().int(),
});

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const answer = (data: Record<string, unknown>): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data) }],
  structuredContent: data,
});

const refuse = (message: string): CallToolResult => ({ content: [{ type: "text", text: message }], isError: true });

export function createLedgerMcpServer({ ledger, userId, onError }: Context) {
  const server = new McpServer(
    { name: "fairvault", version: "0.1.0" },
    { instructions: "Fairvault tracks money owed between friends. It never moves money. These tools only read the signed-in person's own ledger. Amounts are given in minor units and as formatted text; never add amounts in different currencies together." },
  );

  /** Domain errors are safe to show; anything else is reported and replaced by a plain message. */
  const guarded = async (run: () => Promise<CallToolResult>) => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof DomainError) return refuse(error.message);
      onError?.(error);
      return refuse("Fairvault could not read that right now. Try again in a moment.");
    }
  };

  server.registerTool("get_balances", {
    title: "Get balances",
    description: "Who owes you and whom you owe: individual balances per person, your balance in each group, and payments waiting for your review. Use this for questions such as \"how much does Ali owe me?\" or \"what do I owe?\".",
    inputSchema: z.object({}),
    outputSchema: balancesOutput,
    annotations: readOnly,
  }, () => guarded(async () => answer(balancesView(await ledger.getPlan(userId)))));

  server.registerTool("list_people", {
    title: "List people",
    description: "The people you keep individual balances with, and what is still open with each. Group members who are not saved as people are not listed; use get_group_details for them.",
    inputSchema: z.object({}),
    outputSchema: peopleOutput,
    annotations: readOnly,
  }, () => guarded(async () => answer(peopleView(await ledger.getPlan(userId)))));

  server.registerTool("get_group_details", {
    title: "Get group details",
    description: "Members, your balance and the latest entries of one of your groups. Give the group's name (or its groupId from get_balances).",
    inputSchema: z.object({
      group: z.string().trim().min(1).max(120).describe("Group name or groupId"),
    }),
    outputSchema: groupOutput,
    annotations: readOnly,
  }, ({ group }) => guarded(async () => {
    const plan = await ledger.getPlan(userId);
    const wanted = group.toLowerCase();
    const byId = plan.groups.filter((item) => item.id === group);
    const matches = byId.length ? byId : plan.groups.filter((item) => item.name.toLowerCase() === wanted);
    const names = plan.groups.map((item) => item.name).join(", ") || "none";
    if (matches.length > 1) return refuse(`More than one group is called "${group}". Ask which one, then use its groupId: ${matches.map((item) => item.id).join(", ")}.`);
    const view = matches[0] ? groupView(plan, matches[0].id) : undefined;
    if (!view) return refuse(`You have no group called "${group}". Your groups: ${names}.`);
    return answer(view);
  }));

  return server;
}
