"use client";

import type * as React from "react";

import { type FrostGlassVariantProp, glassVariantStyles } from "@/lib/glass-variants";
import { cn } from "@/lib/utils";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../alert-dialog";

type GlassAlertDialogContentProps = React.ComponentProps<typeof AlertDialogContent> &
  FrostGlassVariantProp;

function GlassAlertDialogContent({
  className,
  glassVariant = "frosted",
  children,
  ...props
}: GlassAlertDialogContentProps) {
  return (
    <AlertDialogContent
      data-slot="glass-alert-dialog-content"
      data-glass-variant={glassVariant}
      className={cn(
        glassVariantStyles[glassVariant],
        "gap-5 border-white/30 bg-white/60 shadow-2xl ring-white/20 dark:border-white/10 dark:bg-black/60 dark:ring-white/10 [&_[data-slot=alert-dialog-footer]]:mt-2 [&_[data-slot=alert-dialog-footer]]:rounded-b-[inherit]",
        className,
      )}
      {...props}
    >
      {children}
    </AlertDialogContent>
  );
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  GlassAlertDialogContent,
};
