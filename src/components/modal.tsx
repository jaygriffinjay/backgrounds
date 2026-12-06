import { X } from "lucide-react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogTitle,
  GlassAlertDialogContent,
} from "@/components/ui/glasscn/glass-alert-dialog";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { cn } from "@/lib/utils";
import styles from "./modal.module.css";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** one line under the title, saying what this is for */
  description?: string;
  children?: ReactNode;
  /** the buttons along the bottom, at the right */
  footer?: ReactNode;
  /** a wider box, for lists */
  wide?: boolean;
  /** no close button in the corner (for a question the footer answers) */
  hideClose?: boolean;
  className?: string;
}

/** The one standard modal: a title, a close button, a body and a row of buttons. Esc or Close leaves it. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
  hideClose,
  className,
}: ModalProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <GlassAlertDialogContent
        glassVariant="frosted"
        className={cn(styles.surface, wide ? styles.wide : styles.normal, className)}
      >
        <header className={styles.header}>
          <div className={styles.heading}>
            <AlertDialogTitle className={styles.title}>{title}</AlertDialogTitle>
            {description && (
              <AlertDialogDescription className={styles.description}>
                {description}
              </AlertDialogDescription>
            )}
          </div>
          {!hideClose && (
            <GlassButton
              variant="outline"
              size="icon"
              aria-label="Close"
              onClick={() => onOpenChange(false)}
            >
              <X />
            </GlassButton>
          )}
        </header>
        {children && <div className={styles.body}>{children}</div>}
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </GlassAlertDialogContent>
    </AlertDialog>
  );
}
