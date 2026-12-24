import { friendlyPeopleError } from "@/features/ledger/actions/friendlyPeopleError";
import type { Save } from "@/features/ledger/actions/types";
import { withoutPerson, withPerson, withUser } from "@/features/ledger/planPatches";
import type { CreatePersonInput, Member, Person, UpdatePersonInput } from "@/features/ledger/types";
import { APP_DOWNLOAD_URL } from "@/features/people/invite";
import { isHistoryPersonId } from "@/features/people/people";
import { apiRequest, uploadPrivateImage } from "@/lib/api";

/** Saved people and your own profile. `personName` reads the current name, for error messages. */
export function peopleActions(save: Save, personName: (id: string) => string | undefined) {
  // People are contact details, not money: no idempotency key. Demo mode goes through the demo API like every
  // other mutation here (its memory store keeps people too), and photos stay local URIs there.
  const createPerson = async (input: CreatePersonInput) => {
    const name = input.name.trim();
    const email = input.email?.trim();
    try {
      const avatarPath = input.avatarUri ? await uploadPrivateImage("avatar", input.avatarUri) : undefined;
      return await save(
        () => apiRequest<Person>("/v1/people", {
          method: "POST",
          body: { name, ...(email ? { email } : {}), ...(avatarPath ? { avatarPath } : {}) },
        }),
        withPerson,
      );
    } catch (error) {
      throw friendlyPeopleError(error, { name, peopleRoute: true });
    }
  };

  const updatePerson = async (id: string, input: UpdatePersonInput) => {
    const body: { name?: string; email?: string | null; avatarPath?: string | null; reminderFrequency?: string } = {};
    if (input.name !== undefined) body.name = input.name.trim();
    if (Object.hasOwn(input, "email")) body.email = input.email?.trim() || null;
    if (input.reminderFrequency !== undefined) body.reminderFrequency = input.reminderFrequency;
    try {
      if (Object.hasOwn(input, "avatarUri")) {
        body.avatarPath = input.avatarUri ? await uploadPrivateImage("avatar", input.avatarUri) : null;
      }
      return await save(() => apiRequest<Person>(`/v1/people/${encodeURIComponent(id)}`, { method: "PATCH", body }), withPerson);
    } catch (error) {
      throw friendlyPeopleError(error, { name: body.name, peopleRoute: true });
    }
  };

  const deletePerson = async (id: string) => {
    try {
      await save(() => apiRequest(`/v1/people/${encodeURIComponent(id)}`, { method: "DELETE" }), (current) => withoutPerson(current, id));
    } catch (error) {
      throw friendlyPeopleError(error, { peopleRoute: true });
    }
  };

  const invitePerson = async (id: string) => {
    // A name remembered only from past entries isn't saved yet, so the API can't know their email.
    if (isHistoryPersonId(id)) throw new Error("Save this person with their email first.");
    try {
      return await apiRequest<{ queuedAt: string }>(`/v1/people/${encodeURIComponent(id)}/invite`, {
        method: "POST",
        body: APP_DOWNLOAD_URL ? { downloadUrl: APP_DOWNLOAD_URL } : {},
      });
    } catch (error) {
      throw friendlyPeopleError(error, { name: personName(id), peopleRoute: true });
    }
  };

  const emailPerson = async (id: string) => {
    // A name remembered only from past entries isn't saved yet, so the API can't know their email.
    if (isHistoryPersonId(id)) throw new Error("Save this person with their email first.");
    try {
      return await apiRequest<{ queuedAt: string }>(`/v1/people/${encodeURIComponent(id)}/email`, {
        method: "POST",
        body: { kind: "statement" },
      });
    } catch (error) {
      throw friendlyPeopleError(error, { name: personName(id), peopleRoute: true });
    }
  };

  const updateProfile = async (input: { name: string; avatarUri?: string | null }) => {
    const body: { name: string; avatarPath?: string | null } = { name: input.name };
    if (Object.hasOwn(input, "avatarUri")) {
      body.avatarPath = input.avatarUri ? await uploadPrivateImage("avatar", input.avatarUri) : null;
    }
    await save(() => apiRequest<Member>("/v1/me/profile", { method: "PATCH", body }), withUser);
  };

  return { createPerson, updatePerson, deletePerson, invitePerson, emailPerson, updateProfile };
}
