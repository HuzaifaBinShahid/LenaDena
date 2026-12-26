export type TabKey = "plan" | "groups" | "reviews" | "activity";

export type SplitMethod = "equal" | "exact" | "percentage";

export type TransactionKind = "expense" | "loan" | "payment";

export type TransactionDirection = "incoming" | "outgoing";

export type TransactionStatus = "open" | "settled";

export type SettlementStatus = "claimed" | "awaiting_review" | "confirmed" | "needs_attention";

export type Member = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  createdAt?: string;
};

/** Someone the user tracks individual balances with (not necessarily a Fairvault user). */
export type Person = {
  id: string;
  name: string;
  email?: string;
  /** Short-lived signed URL of their photo. */
  avatarUrl?: string;
  /** Storage path of their photo, kept so an edit can leave it unchanged. */
  avatarPath?: string;
  /** Left over from when Fairvault emailed on new entries. It no longer does anything. */
  emailUpdates?: boolean;
  /** Weekly or monthly emails of what is still open; off unless chosen. */
  reminderFrequency?: ReminderFrequency;
  createdAt: string;
};

export type ReminderFrequency = "off" | "weekly" | "monthly";

/** Saving an entry never sends an email: Fairvault only emails a person when you tap Send. */
export type CreatedPersonalTransaction = {
  id: string;
};

export type Group = {
  id: string;
  name: string;
  currency: string;
  accent: string;
  members: Member[];
  balanceMinor: number;
  role: "owner" | "admin" | "member";
};

export type ExpenseShare = {
  memberId: string;
  amountMinor: number;
  percentageBasisPoints?: number;
};

export type Expense = {
  id: string;
  groupId: string;
  eventName: string;
  eventDate: string;
  note?: string;
  amountMinor: number;
  currency: string;
  paidByMemberId: string;
  splitMethod: SplitMethod;
  shares: ExpenseShare[];
  receiptUri?: string;
  createdAt: string;
};

export type Settlement = {
  id: string;
  groupId: string;
  debtor: Member;
  recipient: Member;
  amountMinor: number;
  currency: string;
  status: SettlementStatus;
  proofUri?: string;
  note?: string;
  eventName?: string;
  eventDate?: string;
  recipientHasOpenedApp?: boolean;
  canSelfSettle?: boolean;
  selfSettleAvailableAt?: string;
  confirmationMethod?: "recipient_review" | "claimant_fallback";
  createdAt: string;
};

export type ActivityItem = {
  id: string;
  icon: "file-text" | "send" | "check-circle" | "alert-circle" | "users";
  title: string;
  detail: string;
  createdAt: string;
  tone: "neutral" | "positive" | "warning";
};

export type TransactionItem = {
  id: string;
  source: "personal" | "group";
  groupId?: string;
  groupName?: string;
  title: string;
  eventDate: string;
  amountMinor: number;
  currency: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  counterparty?: string;
  /** Set on personal rows linked to a saved person. */
  personId?: string;
  note?: string;
  receiptUri?: string;
  status?: TransactionStatus;
  /** How much of `amountMinor` has been paid so far. Only personal entries use it. */
  settledAmountMinor?: number;
  settledAt?: string;
  /**
   * Whether the signed-in person may edit or delete this row. Payments never can. A server without editing leaves
   * both unset, which the app reads as "no".
   */
  canEdit?: boolean;
  canDelete?: boolean;
  /** When a group expense was last edited. */
  editedAt?: string;
  createdAt: string;
};

export type Plan = {
  user: Member;
  totals: Array<{ currency: string; oweMinor: number; owedMinor: number }>;
  groups: Group[];
  reviews: Settlement[];
  claims: Settlement[];
  activity: ActivityItem[];
  transactions: TransactionItem[];
  people: Person[];
};

export type CreateExpenseInput = {
  groupId: string;
  eventName: string;
  eventDate: string;
  note?: string;
  amountMinor: number;
  paidByMemberId: string;
  splitMethod: SplitMethod;
  shares: ExpenseShare[];
  receiptUri?: string;
};

/** One expense in full, for the edit screen, with what the signed-in person may do to it. */
export type ExpenseDetail = Omit<Expense, "receiptUri"> & {
  /** The photo's storage path, and a short-lived link to show it. */
  receiptPath?: string;
  receiptUrl?: string;
  editedAt?: string;
  canEdit: boolean;
  /** Why `canEdit` is false: someone else's expense, or someone in it has since left the group. */
  editBlockedReason?: "not_yours" | "member_left";
  canDelete: boolean;
};

/**
 * Editing an expense replaces its name, date, note, amount, split method and shares; the group and the payer never
 * change. `receiptUri`: leave it out to keep the photo, `null` to remove it, or a local image to upload and replace it.
 */
export type UpdateExpenseInput = Omit<CreateExpenseInput, "groupId" | "paidByMemberId" | "receiptUri"> & {
  receiptUri?: string | null;
};

/** Same fields as creating an entry; `receiptUri` works as in {@link UpdateExpenseInput}. */
export type UpdatePersonalTransactionInput = Omit<CreatePersonalTransactionInput, "receiptUri"> & {
  receiptUri?: string | null;
};

export type CreatePersonalTransactionInput = {
  title: string;
  eventDate: string;
  amountMinor: number;
  currency: string;
  kind: Extract<TransactionKind, "expense" | "loan">;
  direction: TransactionDirection;
  counterparty: string;
  /** Link to a saved person; without it the API finds or creates a person by `counterparty`. */
  personId?: string;
  note?: string;
  receiptUri?: string;
};

/** A new saved person. `avatarUri` is a local image; the LedgerProvider uploads it and sends the storage path. */
export type CreatePersonInput = {
  name: string;
  email?: string;
  avatarUri?: string;
};

/** An omitted field stays as it is; `null` clears the email or the photo. */
export type UpdatePersonInput = {
  name?: string;
  email?: string | null;
  avatarUri?: string | null;
  reminderFrequency?: ReminderFrequency;
};

export type CreateGroupInput = {
  name: string;
  currency: string;
  accent: string;
  inviteEmails: string[];
};

/** An invitation to a group, addressed to the signed-in person's own email. */
export type Invitation = { id: string; groupId: string; groupName: string; invitedBy: string; createdAt: string; expiresAt: string };

export type GroupPerson = {
  id: string;
  name: string;
  avatarUrl?: string;
  role: "owner" | "admin" | "member";
  /** Settled and nothing waiting for review, so they can leave or be removed. */
  settled: boolean;
  /** What this person owes you in this group; negative means you owe them. */
  owesYouMinor: number;
  joinedAt: string;
};

/** An invitation the group has sent that nobody has answered yet. */
export type PendingInvitation = { id: string; email: string; invitedBy: string; createdAt: string; expiresAt: string };

export type GroupPeople = { canManage: boolean; members: GroupPerson[]; invitations: PendingInvitation[] };

export type InviteLink = {
  url: string;
  expiresAt: string;
};
