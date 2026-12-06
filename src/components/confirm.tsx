import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { Modal } from "./modal";

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** runs when the person agrees; the dialog closes itself */
  onConfirm: () => void;
}

/** Asks before something that can't be undone. */
export function Confirm({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: ConfirmProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      hideClose
      footer={
        <>
          <GlassButton variant="outline" onClick={() => onOpenChange(false)}>
            Keep it
          </GlassButton>
          <GlassButton
            variant="destructive"
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </GlassButton>
        </>
      }
    />
  );
}
