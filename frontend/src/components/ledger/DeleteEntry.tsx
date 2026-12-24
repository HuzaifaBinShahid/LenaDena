import { ConfirmDelete } from "@/components/ledger/ConfirmDelete";
import type { ConfirmedDelete } from "@/components/ledger/useConfirmedDelete";
import { Button } from "@/components/ui/Button";

type DeleteEntryProps = {
  removal: ConfirmedDelete;
  /** The button's words, also on the confirmation: "Delete expense". */
  label: string;
  question: string;
  warning: string;
  disabled?: boolean;
};

/** The delete button of an edit form, which turns into the question before anything is deleted. */
export function DeleteEntry({ removal, label, question, warning, disabled = false }: DeleteEntryProps) {
  return removal.confirming ? (
    <ConfirmDelete title={question} message={warning} confirmLabel={label} busy={removal.deleting} onConfirm={() => void removal.confirm()} onCancel={removal.cancel} />
  ) : (
    <Button label={label} icon="trash-2" variant="danger" size="lg" fullWidth disabled={disabled} onPress={removal.ask} />
  );
}
