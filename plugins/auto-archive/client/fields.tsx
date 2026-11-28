import { SettingsInput } from "@getpaseo/plugin/client/ui";
import React, { useEffect, useRef, useState } from "react";

/** Long enough that typing "14" saves once, not "1" and then "14" against a stale revision. */
const SAVE_DELAY_MS = 600;

/** A text field that saves what it parses once typing pauses, and shows why it won't when it can't. */
function DeferredField<Value>({
  label,
  hint,
  value,
  format,
  parse,
  onSave,
}: {
  label: string;
  hint?: string;
  value: Value;
  format: (value: Value) => string;
  /** Returns the value to save, or an error message. */
  parse: (text: string) => { value: Value } | { error: string };
  onSave: (value: Value) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <SettingsInput
      label={label}
      hint={hint}
      error={error}
      initialValue={format(value)}
      onChangeText={(text) => {
        if (timer.current) clearTimeout(timer.current);
        const parsed = parse(text);
        if ("error" in parsed) {
          setError(parsed.error);
          return;
        }
        setError(null);
        if (format(parsed.value) === format(value)) return;
        timer.current = setTimeout(() => save.current(parsed.value), SAVE_DELAY_MS);
      }}
    />
  );
}

export function NumberField(props: { label: string; hint?: string; value: number; min: number; onSave: (value: number) => void }) {
  return (
    <DeferredField<number>
      {...props}
      format={String}
      parse={(text) => {
        const trimmed = text.trim();
        const value = Number(trimmed);
        if (!/^\d+$/.test(trimmed) || value < props.min) return { error: `A whole number of at least ${props.min}.` };
        return { value };
      }}
    />
  );
}

export function TextField(props: { label: string; hint?: string; value: string; onSave: (value: string) => void }) {
  return <DeferredField<string> {...props} format={(value) => value} parse={(text) => ({ value: text.trim() })} />;
}

export function ListField(props: { label: string; hint?: string; value: readonly string[]; parse: (text: string) => string[]; onSave: (value: string[]) => void }) {
  return (
    <DeferredField<readonly string[]>
      label={props.label}
      hint={props.hint}
      value={props.value}
      format={(value) => value.join(", ")}
      parse={(text) => ({ value: props.parse(text) })}
      onSave={(value) => props.onSave([...value])}
    />
  );
}
