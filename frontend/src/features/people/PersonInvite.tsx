import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { InviteCard, InviteRow } from "@/components/people/InviteCard";
import { Button } from "@/components/ui/Button";
import type { Person } from "@/features/ledger/types";
import { isHistoryPersonId, personFirstName } from "@/features/people/people";
import { usePersonInvite } from "@/features/people/usePersonInvite";

/**
 * Invite them to Fairvault: share a message from any app (anyone, saved or not), or have Fairvault email them (saved
 * people with an email; one invite every 12 hours). Names remembered only from past entries can share but not email.
 */
export function PersonInvite({ person }: { person: Person }) {
  const { share, email, sharing, emailing } = usePersonInvite();
  const [sentKey, setSentKey] = useState<string | null>(null);
  const first = personFirstName(person.name);
  const remembered = isHistoryPersonId(person.id);
  const address = person.email?.trim();
  const key = `${person.id}:${address ?? ""}`;
  const sent = sentKey === key;

  return (
    <View style={styles.invite}>
      <InviteCard
        title={`Invite ${first} to Fairvault`}
        footnote={remembered ? `To email ${first} an invite, save them with their email first.` : undefined}
      >
        {remembered ? null : (
          <InviteRow
            key="email"
            icon="send"
            muted={!address}
            title="Email an invite"
            detail={!address
              ? "Add their email in Edit to send one."
              : sent
                ? `Sent to ${address}. You can send another in 12 hours.`
                : `Fairvault emails ${address} how to get the app.`}
            trailing={(
              <Button
                label={sent ? "Sent" : "Send"}
                {...(sent ? { icon: "check" as const } : {})}
                size="sm"
                variant={sent ? "secondary" : "primary"}
                loading={emailing}
                disabled={!address || sent}
                accessibilityHint={address ? `Emails ${first} an invite to Fairvault` : "Add their email first"}
                onPress={async () => {
                  if (await email(person)) setSentKey(key);
                }}
              />
            )}
          />
        )}
        <InviteRow
          key="share"
          icon="share"
          title="Share an invite"
          detail="A ready-to-send message for WhatsApp, SMS or any app."
          trailing={(
            <Button
              label="Share"
              size="sm"
              variant="secondary"
              loading={sharing}
              accessibilityHint={`Opens the share sheet with an invite for ${first}`}
              onPress={() => share(person.name)}
            />
          )}
        />
      </InviteCard>
    </View>
  );
}

const styles = StyleSheet.create({
  invite: {
    marginTop: 26,
  },
});
