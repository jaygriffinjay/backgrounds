"use client";

import { type FrostGlassVariantProp, glassVariantStyles } from "@/lib/glass-variants";
import { cn } from "@/lib/utils";

import { RadioGroupItem } from "../radio-group";

type GlassRadioGroupItemProps = React.ComponentProps<typeof RadioGroupItem> & FrostGlassVariantProp;

function GlassRadioGroupItem({
  className,
  glassVariant = "subtle",
  ...props
}: GlassRadioGroupItemProps) {
  return (
    <RadioGroupItem
      data-slot="glass-radio-group-item"
      data-glass-variant={glassVariant}
      className={cn(glassVariantStyles[glassVariant], className)}
      {...props}
    />
  );
}

export { GlassRadioGroupItem };
