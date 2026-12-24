import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiRequest, uploadPrivateImage, ApiError } = vi.hoisted(() => {
  class ApiError extends Error {
    constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) {
      super(message);
    }
  }
  return { apiRequest: vi.fn(), uploadPrivateImage: vi.fn(), ApiError };
});
vi.mock("@/lib/api", () => ({ apiRequest, uploadPrivateImage, ApiError, newIdempotencyKey: () => "key" }));

import { entryActions } from "./entryActions";
import { groupActions } from "./groupActions";
import { peopleActions } from "./peopleActions";
import { settlementActions } from "./settlementActions";
import type { Save } from "./types";

const saved = vi.fn();
const save: Save = async (write) => {
  saved();
  return write();
};
const lastCall = () => apiRequest.mock.calls.at(-1);

beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue({ id: "new", queuedAt: "now", status: "sent" });
  uploadPrivateImage.mockReset().mockResolvedValue("stored/photo.jpg");
  saved.mockReset();
});

describe("ledger actions", () => {
  it("sends every money write through save, with an idempotency key", async () => {
    const entries = entryActions(save);
    const payments = settlementActions(save);
    const entry = { title: "Lunch", eventDate: "2026-12-24", amountMinor: 100, currency: "PKR", kind: "expense", direction: "incoming", counterparty: "Ali" } as const;
    await entries.createPersonalTransaction(entry);
    expect(lastCall()).toMatchObject(["/v1/personal-transactions", { method: "POST", idempotencyKey: "key", body: entry }]);
    await entries.settlePersonalTransaction("e1", 50);
    expect(lastCall()).toEqual(["/v1/personal-transactions/e1/settle", { method: "POST", body: { amountMinor: 50 }, idempotencyKey: "key" }]);
    await entries.settlePersonalTransaction("e1");
    expect(lastCall()?.[1].body).toEqual({});
    await entries.settlePersonalTransactions(["e1", "e2"]);
    expect(lastCall()).toMatchObject(["/v1/personal-transactions/settle-all", { body: { transactionIds: ["e1", "e2"] }, idempotencyKey: "key" }]);
    await payments.reviewSettlement("s1", "confirmed");
    expect(lastCall()).toMatchObject(["/v1/settlements/s1/confirm", { idempotencyKey: "key" }]);
    await payments.reviewSettlement("s1", "needs_attention", "Not received");
    expect(lastCall()).toMatchObject(["/v1/settlements/s1/attention", { body: { note: "Not received" }, idempotencyKey: "key" }]);
    await payments.selfConfirmSettlement("s1");
    expect(lastCall()).toMatchObject(["/v1/settlements/s1/self-confirm", { idempotencyKey: "key" }]);
    expect(saved).toHaveBeenCalledTimes(7);
  });

  it("settles nothing when no entries are given", async () => {
    await entryActions(save).settlePersonalTransactions([]);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("keeps, removes or replaces a photo when editing", async () => {
    const { updateExpense } = entryActions(save);
    const input = { eventName: "Dinner", eventDate: "2026-12-24", amountMinor: 100, splitMethod: "equal" as const, shares: [] };
    await updateExpense("x1", input);
    expect(lastCall()?.[1].body).not.toHaveProperty("receiptUri");
    await updateExpense("x1", { ...input, receiptUri: null });
    expect(lastCall()?.[1].body.receiptUri).toBeNull();
    expect(uploadPrivateImage).not.toHaveBeenCalled();
    await updateExpense("x1", { ...input, receiptUri: "file:///photo.jpg" });
    expect(uploadPrivateImage).toHaveBeenCalledWith("receipt", "file:///photo.jpg");
    expect(lastCall()?.[1].body.receiptUri).toBe("stored/photo.jpg");
  });

  it("removes an invitation only after the server took the answer", async () => {
    const drop = vi.fn();
    const { acceptInvitation, declineInvitation } = groupActions(save, drop);
    await acceptInvitation("i1");
    await declineInvitation("i2");
    expect(drop.mock.calls).toEqual([["i1"], ["i2"]]);
    apiRequest.mockRejectedValue(new Error("offline"));
    await expect(declineInvitation("i3")).rejects.toThrow("offline");
    expect(drop).toHaveBeenCalledTimes(2);
  });

  it("emails only saved people, and passes unknown errors through", async () => {
    const { emailPerson, invitePerson } = peopleActions(save, () => "Ali");
    await expect(emailPerson("history:ali")).rejects.toThrow("Save this person with their email first.");
    await expect(invitePerson("history:ali")).rejects.toThrow("Save this person with their email first.");
    expect(apiRequest).not.toHaveBeenCalled();
    await emailPerson("p1");
    expect(lastCall()).toEqual(["/v1/people/p1/email", { method: "POST", body: { kind: "statement" } }]);
    const failure = new Error("offline");
    apiRequest.mockRejectedValue(failure);
    await expect(emailPerson("p1")).rejects.toBe(failure);
  });

  it("names the person when the name is already taken", async () => {
    apiRequest.mockRejectedValue(new ApiError("raw", 409, "person_exists"));
    await expect(peopleActions(save, () => undefined).createPerson({ name: " Ali " })).rejects.toThrow("Ali is already in your people.");
  });
});
