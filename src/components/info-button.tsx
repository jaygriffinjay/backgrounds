import { Info } from "lucide-react";
import { type ReactNode, useState } from "react";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { Modal } from "./modal";

interface InfoButtonProps {
  /** what the button and the modal are called */
  label: string;
  children: ReactNode;
}

/** An info button that opens a modal with the details. */
export function InfoButton({ label, children }: InfoButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <GlassButton
        variant="outline"
        size="icon"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Info />
      </GlassButton>
      <Modal open={open} onOpenChange={setOpen} title={label}>
        {children}
      </Modal>
    </>
  );
}
