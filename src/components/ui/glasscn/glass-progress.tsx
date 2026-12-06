"use client";

import { Progress as ProgressPrimitive } from "@base-ui/react/progress";

import { type FrostGlassVariantProp, glassVariantStyles } from "@/lib/glass-variants";
import { cn } from "@/lib/utils";

type GlassProgressProps = ProgressPrimitive.Root.Props & FrostGlassVariantProp;

const progressIndicatorStyles =
  "relative z-10 h-full rounded-none bg-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition-all";

function GlassProgress({
  className,
  children,
  value,
  glassVariant = "subtle",
  ...props
}: GlassProgressProps) {
  return (
    <ProgressPrimitive.Root
      value={value}
      data-slot="glass-progress"
      data-glass-variant={glassVariant}
      className={cn("flex h-2 w-full flex-wrap gap-3", className)}
      {...props}
    >
      {children}
      <GlassProgressTrack glassVariant={glassVariant} />
    </ProgressPrimitive.Root>
  );
}

function GlassProgressTrack({ glassVariant }: Required<FrostGlassVariantProp>) {
  return (
    <ProgressPrimitive.Track
      data-slot="glass-progress-track"
      className={cn(
        "relative flex h-full w-full items-center overflow-hidden rounded-sm",
        glassVariantStyles[glassVariant],
      )}
    >
      <ProgressPrimitive.Indicator
        data-slot="glass-progress-indicator"
        className={progressIndicatorStyles}
      />
    </ProgressPrimitive.Track>
  );
}

export { GlassProgress };
