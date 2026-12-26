import type {
  CreatedPersonalTransaction,
  CreateExpenseInput,
  CreateGroupInput,
  CreatePersonalTransactionInput,
  CreatePersonInput,
  ExpenseDetail,
  Group,
  GroupPeople,
  InviteLink,
  Person,
  Plan,
  SettlementStatus,
  UpdateExpenseInput,
  UpdatePersonalTransactionInput,
  UpdatePersonInput,
} from "@/features/ledger/types";
import type { NudgeStatus } from "@/features/push/pushRules";

/** Runs a write, shows what it changed (`patch`) and reloads in the background. See `useLedgerStore`. */
export type Save = <T>(write: () => Promise<T>, patch?: (plan: Plan, result: T) => Plan) => Promise<T>;

export type LedgerActions = {
  refresh: () => Promise<void>;
  createGroup: (input: CreateGroupInput) => Promise<void>;
  createExpense: (input: CreateExpenseInput) => Promise<void>;
  /** Saves an individual entry. This never sends an email: the owner emails a statement by hand. */
  createPersonalTransaction: (input: CreatePersonalTransactionInput) => Promise<CreatedPersonalTransaction>;
  /** One expense in full, to fill the edit form. Rejects with the server's message (not found, no longer available). */
  getExpense: (id: string) => Promise<ExpenseDetail>;
  /** Replaces an expense's details and split. Rejects with a plain message when the caller may not, or someone in it has left. */
  updateExpense: (id: string, input: UpdateExpenseInput) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  /** Changes an individual balance. Rejects with a plain message when payments lock the change. */
  updatePersonalTransaction: (id: string, input: UpdatePersonalTransactionInput) => Promise<void>;
  deletePersonalTransaction: (id: string) => Promise<void>;
  settlePersonalTransaction: (id: string, amountMinor?: number) => Promise<void>;
  settlePersonalTransactions: (ids: string[]) => Promise<void>;
  /** Saves someone to People. Rejects with a friendly message for a duplicate name or a server without People. */
  createPerson: (input: CreatePersonInput) => Promise<Person>;
  /** Renaming also renames their history rows (server side). Adding or changing their email sends nothing. */
  updatePerson: (id: string, input: UpdatePersonInput) => Promise<Person>;
  /**
   * Emails a saved person their complete statement with a PDF, only when the owner taps Send. Rejects with friendly
   * copy: no email, a statement already sent in the last 5 minutes, nothing to send, or a server without email.
   */
  emailPerson: (id: string) => Promise<{ queuedAt: string }>;
  /** Their entries stay in Activity, unlinked. */
  deletePerson: (id: string) => Promise<void>;
  /**
   * Emails a saved person (with an email) an invite to install Fairvault, with the app link when one is configured.
   * Rejects with friendly copy: no email, already invited in the last 12 hours, or a server without People.
   */
  invitePerson: (id: string) => Promise<{ queuedAt: string }>;
  updateProfile: (input: { name: string; avatarUri?: string | null }) => Promise<void>;
  claimSettlement: (input: { groupId: string; recipientMemberId: string; amountMinor: number; note?: string; proofUri?: string }) => Promise<void>;
  reviewSettlement: (id: string, status: Extract<SettlementStatus, "confirmed" | "needs_attention">, note?: string) => Promise<void>;
  selfConfirmSettlement: (id: string) => Promise<void>;
  createInvite: (groupId: string, email?: string) => Promise<InviteLink>;
  /** Invites an email address. The same answer whether or not it has an account; an account also sees it in the app. */
  inviteByEmail: (groupId: string, email: string) => Promise<InviteLink>;
  acceptInvitation: (id: string) => Promise<Group>;
  declineInvitation: (id: string) => Promise<void>;
  /** Members with roles, who can leave or be removed now, and the open invitations. */
  getGroupPeople: (groupId: string) => Promise<GroupPeople>;
  leaveGroup: (groupId: string) => Promise<void>;
  removeMember: (groupId: string, memberId: string) => Promise<void>;
  renameGroup: (groupId: string, name: string) => Promise<void>;
  /** Asks the server to send a push reminder to someone who owes you here. `no_device`, `failed` and `unavailable` mean the app should offer the share sheet instead. */
  remindMember: (groupId: string, memberId: string) => Promise<NudgeStatus>;
  acceptInvite: (token: string) => Promise<Group>;
};
