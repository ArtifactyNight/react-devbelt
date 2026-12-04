"use client";

import type { ReactNode } from "react";
import { Button } from "@ui-sdk/react/button";
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { CheckIcon } from "lucide-react";

// The grouped rows of a Settings pane. Plugins use them too, through `react-devbelt/ui`.

const rowClass = "flex min-h-10 w-full items-center gap-2.5 px-3 py-2 text-start";
const pressableClass = `${rowClass} hover:bg-hover focus-visible:outline-none`;
const cardClass = "divide-y divide-line overflow-hidden rounded-[10px] bg-hover";
const headingClass = "px-1 pb-1.5 text-[11px] font-semibold text-fg-secondary";

function Text({ label, hint }: { label: ReactNode; hint?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate">{label}</span>
      {hint ? <span className="block text-[11px] text-fg-tertiary">{hint}</span> : null}
    </span>
  );
}

/** A titled card of rows. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title ? <h3 className={headingClass}>{title}</h3> : null}
      <div className={cardClass}>{children}</div>
    </section>
  );
}

/** A label with whatever control belongs at the end of its row. */
export function SettingsRow({
  icon,
  label,
  hint,
  children,
}: {
  icon?: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={rowClass}>
      {icon}
      <Text label={label} hint={hint} />
      {children}
    </div>
  );
}

/** A whole row that does something when pressed. */
export function SettingsAction({
  icon,
  label,
  hint,
  trailing,
  onClick,
}: {
  icon?: ReactNode;
  label: string;
  hint?: ReactNode;
  trailing?: ReactNode;
  onClick: () => void;
}) {
  return (
    <Button aria-label={label} className={pressableClass} onClick={onClick}>
      {icon}
      <Text label={label} hint={hint} />
      {trailing}
    </Button>
  );
}

export function SettingsSwitch({
  label,
  checked,
  onCheckedChange,
}: {
  /** Accessible name; the row shows the visible text. */
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <Switch
      aria-label={label}
      checked={checked}
      onCheckedChange={onCheckedChange}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-track p-0.5 transition-colors duration-75 after:absolute after:inset-x-0 after:-inset-y-0.5 focus-visible:outline-none data-checked:bg-inverse"
    >
      <SwitchThumb className="block size-4 rounded-full bg-inverse shadow transition-[translate] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-checked:translate-x-4 data-checked:bg-surface motion-reduce:transition-none" />
    </Switch>
  );
}

/** One choice out of several, a row each, with a check on the chosen one. */
export function SettingsChoices({
  title,
  value,
  onValueChange,
  options,
}: {
  title: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly { value: string; label: string; icon?: ReactNode; hint?: ReactNode }[];
}) {
  return (
    <section>
      <h3 className={headingClass}>{title}</h3>
      <RadioGroup
        aria-label={title}
        value={value}
        onValueChange={(next) => {
          if (next !== null) onValueChange(next);
        }}
        className={cardClass}
      >
        {options.map((option) => (
          <Radio
            key={option.value}
            value={option.value}
            aria-label={option.label}
            className={pressableClass}
          >
            {option.icon}
            <Text label={option.label} hint={option.hint} />
            <RadioIndicator keepMounted className="inline-flex data-unchecked:invisible">
              <CheckIcon className="size-3.5" aria-hidden="true" />
            </RadioIndicator>
          </Radio>
        ))}
      </RadioGroup>
    </section>
  );
}
