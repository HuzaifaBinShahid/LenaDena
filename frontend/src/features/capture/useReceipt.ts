import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { useToast } from "@/components/ui/Toast";
import { recognizeReceipt } from "@/features/capture/ocr";
import { receiptChange, receiptDraft, shownReceipt, withNewReceipt, withoutReceipt, type ReceiptDraft } from "@/features/ledger/editRules";
import { useAppLock } from "@/features/security/AppLockProvider";

export type ReceiptSuggestions = { amount?: string | undefined; date?: string | undefined; name?: string | undefined };

/**
 * A form's receipt photo: choose, replace or remove it, and read it on the device. `suggest` receives whatever could
 * be read, to fill the form with. `initialUri` is a photo shared into the app.
 */
export function useReceipt(suggest: (found: ReceiptSuggestions) => void, initialUri?: string) {
  const { runWithoutLocking } = useAppLock();
  const toast = useToast();
  const [receipt, setReceipt] = useState<ReceiptDraft>(() => (initialUri ? withNewReceipt(receiptDraft(), initialUri) : receiptDraft()));
  const [scanning, setScanning] = useState(false);

  const scan = async (uri: string) => {
    setScanning(true);
    const result = await recognizeReceipt(uri);
    setScanning(false);
    if (!result.available) {
      toast.info("Receipt attached", "Scanning isn't available here, so enter the amount and date yourself.");
      return;
    }
    const { amount: suggestedAmount, date, eventName: suggestedName } = result.suggestions;
    if (suggestedAmount || date || suggestedName) {
      suggest({ amount: suggestedAmount, date, name: suggestedName });
      toast.success("Receipt scanned", "Check the suggested details before saving.");
    } else {
      toast.info("Couldn't read this receipt", "It's attached. Enter the details yourself.");
    }
  };

  const choose = async () => {
    const result = await runWithoutLocking(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true }));
    if (!result.canceled && result.assets[0]?.uri) {
      const uri = result.assets[0].uri;
      setReceipt((current) => withNewReceipt(current, uri));
      await scan(uri);
    }
  };

  return {
    /** The photo to show: the new one, or the saved one. */
    shown: shownReceipt(receipt),
    /** A photo chosen on this phone and not uploaded yet. */
    local: receipt.local,
    /** For saving an edit: a new photo, `null` to remove it, `undefined` to leave it. */
    change: () => receiptChange(receipt),
    scanning,
    scan,
    choose,
    remove: () => setReceipt((current) => withoutReceipt(current)),
    /** Starts from an entry's saved photo. */
    load: (savedUrl?: string) => setReceipt(receiptDraft(savedUrl)),
  };
}

export type Receipt = ReturnType<typeof useReceipt>;
