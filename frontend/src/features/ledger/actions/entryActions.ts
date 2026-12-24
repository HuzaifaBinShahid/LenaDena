import { friendlyPeopleError } from "@/features/ledger/actions/friendlyPeopleError";
import type { Save } from "@/features/ledger/actions/types";
import { withEditedEntry, withNewEntry, withoutTransaction, withPayment } from "@/features/ledger/planPatches";
import type {
  CreatedPersonalTransaction,
  CreateExpenseInput,
  CreatePersonalTransactionInput,
  ExpenseDetail,
  UpdateExpenseInput,
  UpdatePersonalTransactionInput,
} from "@/features/ledger/types";
import { apiRequest, newIdempotencyKey, uploadPrivateImage } from "@/lib/api";

/** Group expenses and individual entries: add, change, delete, settle. */
export function entryActions(save: Save) {
  const createExpense = async (input: CreateExpenseInput) => {
    const receiptUri = input.receiptUri ? await uploadPrivateImage("receipt", input.receiptUri) : undefined;
    await save(() => apiRequest("/v1/expenses", {
      method: "POST",
      body: { ...input, receiptUri },
      idempotencyKey: newIdempotencyKey(),
    }));
  };

  // `personId` passes straight through: with it the entry joins that person; without it the API finds or
  // creates a person by `counterparty`, which is why a refresh afterwards can show a new person.
  const createPersonalTransaction = async (input: CreatePersonalTransactionInput) => {
    const receiptUri = input.receiptUri ? await uploadPrivateImage("receipt", input.receiptUri) : undefined;
    try {
      return await save(
        () => apiRequest<CreatedPersonalTransaction>("/v1/personal-transactions", {
          method: "POST",
          body: { ...input, receiptUri },
          idempotencyKey: newIdempotencyKey(),
        }),
        (current, created) => withNewEntry(current, created.id, input, new Date().toISOString()),
      );
    } catch (error) {
      throw friendlyPeopleError(error, { name: input.counterparty });
    }
  };

  const getExpense = (id: string) => apiRequest<ExpenseDetail>(`/v1/expenses/${encodeURIComponent(id)}`);

  // Photos: `undefined` keeps, `null` removes, a local image is uploaded first and its storage path replaces the old one.
  const updateExpense = async (id: string, input: UpdateExpenseInput) => {
    const { receiptUri, ...rest } = input;
    const change = receiptUri ? { receiptUri: await uploadPrivateImage("receipt", receiptUri) } : receiptUri === null ? { receiptUri: null } : {};
    await save(() => apiRequest(`/v1/expenses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { ...rest, ...change },
      idempotencyKey: newIdempotencyKey(),
    }));
  };

  const deleteExpense = async (id: string) => {
    await save(() => apiRequest(`/v1/expenses/${encodeURIComponent(id)}`, { method: "DELETE" }), (current) => withoutTransaction(current, id));
  };

  const updatePersonalTransaction = async (id: string, input: UpdatePersonalTransactionInput) => {
    const { receiptUri, ...rest } = input;
    const change = receiptUri ? { receiptUri: await uploadPrivateImage("receipt", receiptUri) } : receiptUri === null ? { receiptUri: null } : {};
    try {
      await save(
        () => apiRequest(`/v1/personal-transactions/${encodeURIComponent(id)}`, { method: "PATCH", body: { ...rest, ...change } }),
        (current) => withEditedEntry(current, id, input),
      );
    } catch (error) {
      throw friendlyPeopleError(error, { name: input.counterparty });
    }
  };

  const deletePersonalTransaction = async (id: string) => {
    await save(() => apiRequest(`/v1/personal-transactions/${encodeURIComponent(id)}`, { method: "DELETE" }), (current) => withoutTransaction(current, id));
  };

  const settlePersonalTransaction = async (id: string, amountMinor?: number) => {
    await save(() => apiRequest(`/v1/personal-transactions/${id}/settle`, {
      method: "POST",
      body: amountMinor === undefined ? {} : { amountMinor },
      idempotencyKey: newIdempotencyKey(),
    }), (current) => withPayment(current, [id], amountMinor, new Date().toISOString()));
  };

  const settlePersonalTransactions = async (ids: string[]) => {
    if (!ids.length) return;
    await save(() => apiRequest("/v1/personal-transactions/settle-all", {
      method: "POST",
      body: { transactionIds: ids },
      idempotencyKey: newIdempotencyKey(),
    }), (current) => withPayment(current, ids, undefined, new Date().toISOString()));
  };

  return { createExpense, createPersonalTransaction, getExpense, updateExpense, deleteExpense, updatePersonalTransaction, deletePersonalTransaction, settlePersonalTransaction, settlePersonalTransactions };
}
