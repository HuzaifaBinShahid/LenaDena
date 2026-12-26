export type SplitMethod = "equal" | "exact" | "percentage";
export type SettlementStatus = "awaiting_review" | "confirmed" | "needs_attention";
export type UploadKind = "receipt" | "payment-proof" | "avatar";
export type TransactionKind = "expense" | "loan" | "payment";
export type TransactionDirection = "incoming" | "outgoing";
export type TransactionStatus = "open" | "settled";

export type InviteLink = {
  url: string;
  expiresAt: string;
};

export type Member = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  createdAt?: string;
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
  receiptPath?: string;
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
  groupId: string;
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
  /** Set on personal rows linked to one of the owner's people. */
  personId?: string;
  note?: string;
  receiptUri?: string;
  status?: TransactionStatus;
  /** How much of `amountMinor` has been paid so far. Only personal entries use it; group rows leave it unset. */
  settledAmountMinor?: number;
  settledAt?: string;
  /** Whether the caller may edit or delete this row. Payments never can; individual balances always can. */
  canEdit?: boolean;
  canDelete?: boolean;
  /** When a group expense was last edited. */
  editedAt?: string;
  createdAt: string;
};

/** Someone the owner keeps individual balances with. Private to the owner; never a Fairvault account. */
export type Person = {
  id: string;
  /** Trimmed, 1..80 characters, unique per owner case-insensitively. */
  name: string;
  /** Trimmed and lowercased. */
  email?: string;
  /** Short-lived signed URL for the photo in the private `avatars` bucket. */
  avatarUrl?: string;
  /** Storage path of the photo, so a client can keep it when editing. */
  avatarPath?: string;
  /** Email them when an entry is added (needs an email address). On by default. */
  emailUpdates: boolean;
  /** How often they are emailed a reminder of what is still open. */
  reminderFrequency: ReminderFrequency;
  createdAt: string;
};

export type ReminderFrequency = "off" | "weekly" | "monthly";

/** An entry is saved with no email side effect: Fairvault only emails a person when the owner asks it to. */
export type CreatedPersonalTransaction = {
  id: string;
};

/** What a client can ask to have emailed to a saved person right now. */
export type PersonEmailKind = "statement";

/** A saved person after an edit. Adding or changing their email address sends nothing. */
export type PersonUpdate = Person;

export type Plan = {
  user: Member;
  totals: Array<{ currency: string; oweMinor: number; owedMinor: number }>;
  groups: Group[];
  reviews: Settlement[];
  claims: Settlement[];
  activity: Omit<ActivityItem, "groupId">[];
  transactions: TransactionItem[];
  /** Sorted by name, case-insensitively. */
  people: Person[];
};

export type CreateGroupInput = {
  name: string;
  currency: string;
  accent: string;
  inviteEmails: string[];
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

export type CreatePersonalTransactionInput = {
  title: string;
  eventDate: string;
  amountMinor: number;
  currency: string;
  kind: Extract<TransactionKind, "expense" | "loan">;
  direction: TransactionDirection;
  counterparty: string;
  /** Links the entry to this person; their current name replaces `counterparty`. */
  personId?: string;
  note?: string;
  receiptUri?: string;
};

/**
 * Editing an expense replaces its name, date, note, amount, split method and shares. The group and the payer never
 * change. `receiptUri`: leave it out to keep the photo, `null` to remove it, or a storage path from an upload.
 */
export type UpdateExpenseInput = Omit<CreateExpenseInput, "groupId" | "paidByMemberId" | "receiptUri"> & {
  receiptUri?: string | null;
};

/** Same fields as creating an entry; `receiptUri` works as in {@link UpdateExpenseInput}. */
export type UpdatePersonalTransactionInput = Omit<CreatePersonalTransactionInput, "receiptUri"> & {
  receiptUri?: string | null;
};

/** One expense in full, for the edit screen, with what the caller may do to it. */
export type ExpenseDetail = Expense & {
  /** Short-lived signed link to the photo, for the preview. `receiptPath` is what an edit keeps. */
  receiptUrl?: string;
  editedAt?: string;
  canEdit: boolean;
  /** Why `canEdit` is false: someone else's expense, or someone in it has since left the group. */
  editBlockedReason?: "not_yours" | "member_left";
  canDelete: boolean;
};

export type CreateSettlementInput = {
  groupId: string;
  recipientMemberId: string;
  amountMinor: number;
  note?: string;
  proofUri?: string;
};

export type UpdateProfileInput = {
  name: string;
  avatarPath?: string | null;
};

/** A blank or null email or photo means none. */
export type CreatePersonInput = {
  name: string;
  email?: string | null;
  avatarPath?: string | null;
};

/** An omitted field stays as it is; `null` clears the email or photo. */
export type UpdatePersonInput = {
  name?: string;
  email?: string | null;
  avatarPath?: string | null;
  emailUpdates?: boolean;
  reminderFrequency?: ReminderFrequency;
};
