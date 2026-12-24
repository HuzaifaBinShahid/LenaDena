import type { Save } from "@/features/ledger/actions/types";
import { withoutSettlement } from "@/features/ledger/planPatches";
import type { SettlementStatus } from "@/features/ledger/types";
import { apiRequest, newIdempotencyKey, uploadPrivateImage } from "@/lib/api";

/** Payments inside a group: claim one, and confirm or question it. */
export function settlementActions(save: Save) {
  const claimSettlement = async (input: { groupId: string; recipientMemberId: string; amountMinor: number; note?: string; proofUri?: string }) => {
    const proofUri = input.proofUri ? await uploadPrivateImage("payment-proof", input.proofUri) : undefined;
    await save(() => apiRequest("/v1/settlements", {
      method: "POST",
      body: { ...input, proofUri },
      idempotencyKey: newIdempotencyKey(),
    }));
  };

  const reviewSettlement = async (id: string, status: Extract<SettlementStatus, "confirmed" | "needs_attention">, note?: string) => {
    await save(() => apiRequest(`/v1/settlements/${id}/${status === "confirmed" ? "confirm" : "attention"}`, {
      method: "POST",
      body: { note },
      idempotencyKey: newIdempotencyKey(),
    }), (current) => withoutSettlement(current, id));
  };

  const selfConfirmSettlement = async (id: string) => {
    await save(() => apiRequest(`/v1/settlements/${id}/self-confirm`, {
      method: "POST",
      idempotencyKey: newIdempotencyKey(),
    }), (current) => withoutSettlement(current, id));
  };

  return { claimSettlement, reviewSettlement, selfConfirmSettlement };
}
