import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/api";

/** Delete with a question first (`DeleteEntry` draws it). `remove` deletes, leaves the screen and says so. */
export function useConfirmedDelete(remove: () => Promise<void>) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    setDeleting(true);
    try {
      await remove();
    } catch (error) {
      setConfirming(false);
      toast.error("Couldn't delete it", errorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return { confirming, deleting, ask: () => setConfirming(true), cancel: () => setConfirming(false), confirm };
}

export type ConfirmedDelete = ReturnType<typeof useConfirmedDelete>;
