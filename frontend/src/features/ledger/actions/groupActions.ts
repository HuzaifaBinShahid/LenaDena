import type { Save } from "@/features/ledger/actions/types";
import { withGroup, withGroupName, withoutGroup } from "@/features/ledger/planPatches";
import type { CreateGroupInput, Group, GroupPeople, InviteLink } from "@/features/ledger/types";
import type { NudgeStatus } from "@/features/push/pushRules";
import { apiRequest, newIdempotencyKey } from "@/lib/api";

/** Groups: create, invite, answer invitations, members, reminders. `dropInvitation` removes an answered one from the list. */
export function groupActions(save: Save, dropInvitation: (id: string) => void) {
  const createGroup = async (input: CreateGroupInput) => {
    await save(() => apiRequest<Group>("/v1/groups", {
      method: "POST",
      body: input,
      idempotencyKey: newIdempotencyKey(),
    }), withGroup);
  };

  const createInvite = async (groupId: string, email?: string) => apiRequest<InviteLink>(`/v1/groups/${groupId}/invites`, {
    method: "POST",
    body: { email },
  });

  const inviteByEmail = (groupId: string, email: string) => apiRequest<InviteLink>(`/v1/groups/${encodeURIComponent(groupId)}/invitations`, {
    method: "POST",
    body: { email },
  });

  const acceptInvitation = async (id: string) => {
    const group = await save(() => apiRequest<Group>(`/v1/me/invitations/${encodeURIComponent(id)}/accept`, { method: "POST" }), withGroup);
    dropInvitation(id);
    return group;
  };

  const declineInvitation = async (id: string) => {
    await apiRequest(`/v1/me/invitations/${encodeURIComponent(id)}/decline`, { method: "POST" });
    dropInvitation(id);
  };

  const getGroupPeople = (groupId: string) => apiRequest<GroupPeople>(`/v1/groups/${encodeURIComponent(groupId)}/members`);

  const leaveGroup = async (groupId: string) => {
    await save(() => apiRequest(`/v1/groups/${encodeURIComponent(groupId)}/leave`, { method: "POST" }), (current) => withoutGroup(current, groupId));
  };

  const removeMember = async (groupId: string, memberId: string) => {
    await save(() => apiRequest(`/v1/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}`, { method: "DELETE" }));
  };

  const renameGroup = async (groupId: string, name: string) => {
    await save(() => apiRequest(`/v1/groups/${encodeURIComponent(groupId)}`, { method: "PATCH", body: { name } }), (current) => withGroupName(current, groupId, name));
  };

  const remindMember = async (groupId: string, memberId: string) => {
    const result = await apiRequest<{ status: NudgeStatus }>(`/v1/groups/${encodeURIComponent(groupId)}/nudges`, { method: "POST", body: { memberId } });
    return result.status;
  };

  const acceptInvite = async (token: string) => {
    const group = await save(() => apiRequest<Group>(`/v1/invites/${encodeURIComponent(token)}/accept`, { method: "POST" }), withGroup);
    return group;
  };

  return { createGroup, createInvite, inviteByEmail, acceptInvitation, declineInvitation, getGroupPeople, leaveGroup, removeMember, renameGroup, remindMember, acceptInvite };
}
