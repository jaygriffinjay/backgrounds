"use client";

import { type FrostGlassVariantProp, glassVariantStyles } from "@/lib/glass-variants";
import { cn } from "@/lib/utils";

import { Button } from "../button";

type GlassButtonProps = React.ComponentProps<typeof Button> &
  FrostGlassVariantProp & {
    /** classes for the glass layer around the button, such as how it sits in a row */
    wrapperClassName?: string;
  };

/** Icon buttons are circles; every other button is a bar with softly rounded corners. Never a pill. */
function GlassButton({
  className,
  wrapperClassName,
  glassVariant = "subtle",
  size,
  ...props
}: GlassButtonProps) {
  const shape = size?.startsWith("icon") ? "rounded-full" : "rounded-lg";
  // hovering lightens the glass (never turns it blue); an `active` button just takes the accent color
  const feel = "hover:bg-white/10 data-active:text-primary data-active:font-semibold";

  return (
    <Button
      data-slot="glass-button"
      data-glass-variant={glassVariant}
      size={size}
      className={cn(
        "text-foreground cursor-pointer",
        glassVariantStyles[glassVariant],
        feel,
        shape,
        className,
      )}
      {...props}
    />
  );
}

export { GlassButton };
