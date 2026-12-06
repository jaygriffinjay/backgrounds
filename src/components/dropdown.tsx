import { Select as SelectPrimitive } from "@base-ui/react/select";
import { ChevronDown } from "lucide-react";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { GlassSelect, GlassSelectContent } from "@/components/ui/glasscn/glass-select";
import { SelectGroup, SelectItem, SelectLabel } from "@/components/ui/select";
import styles from "./dropdown.module.css";

export interface DropdownOption {
  value: string;
  label: string;
}

export interface DropdownGroup {
  label: string;
  options: DropdownOption[];
}

interface DropdownProps {
  value: string;
  onChange: (value: string) => void;
  /** a plain list, or groups of them */
  options?: DropdownOption[];
  groups?: DropdownGroup[];
  /** what a screen reader calls it, when no visible label sits next to it */
  label?: string;
  className?: string;
}

/** A dropdown: a regular glass button showing the choice, which opens a glass list. Values are text; callers convert numbers. */
export function Dropdown({ value, onChange, options, groups, label, className }: DropdownProps) {
  const all = options ?? groups?.flatMap((g) => g.options) ?? [];
  return (
    <GlassSelect
      glassVariant="subtle"
      value={value}
      items={all}
      onValueChange={(next) => next !== null && onChange(String(next))}
    >
      <SelectPrimitive.Trigger
        render={
          <GlassButton
            variant="outline"
            aria-label={label}
            wrapperClassName={styles.wrap}
            className={className ?? styles.trigger}
          />
        }
      >
        <SelectPrimitive.Value />
        <ChevronDown />
      </SelectPrimitive.Trigger>
      <GlassSelectContent alignItemWithTrigger={false} className={styles.content}>
        {options?.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
        {groups?.map((g) => (
          <SelectGroup key={g.label}>
            <SelectLabel>{g.label}</SelectLabel>
            {g.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </GlassSelectContent>
    </GlassSelect>
  );
}
