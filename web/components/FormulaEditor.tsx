"use client";

import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { FIELDS, MACRO_FIELDS, norm, type FormulaField } from "@/lib/formula";

const ALL_FIELDS = [...FIELDS, ...MACRO_FIELDS];
const KEYWORDS = new Set(["and", "or", "not", "ve", "veya", "degil"]);
const MAX_SUGGESTIONS = 7;

type Props = {
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy?: string;
};

function wordBefore(text: string, caret: number): { start: number; word: string } {
  let start = caret;
  while (start > 0 && /[\p{L}\p{N}_]/u.test(text[start - 1])) start--;
  return { start, word: text.slice(start, caret) };
}

export function FormulaEditor({ value, onChange, invalid, describedBy }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const pendingCaret = useRef<number | null>(null);

  // Öneri kabul edilince imleç, değer DOM'a yazıldıktan hemen sonra konur.
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    area.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);

  const { start, word } = wordBefore(value, caret);

  const suggestions = useMemo<FormulaField[]>(() => {
    const query = norm(word);
    if (!focused || dismissed || query.length === 0 || KEYWORDS.has(query)) return [];
    if (value[caret] === "(") return [];
    return ALL_FIELDS.filter((field) => norm(field.name).includes(query))
      .sort((a, b) => Number(norm(b.name).startsWith(query)) - Number(norm(a.name).startsWith(query)))
      .slice(0, MAX_SUGGESTIONS);
  }, [word, focused, dismissed, value, caret]);

  function accept(field: FormulaField) {
    const next = value.slice(0, start) + field.signature + value.slice(caret);
    onChange(next);
    const position = start + field.signature.length;
    setCaret(position);
    setDismissed(true);
    pendingCaret.current = position;
    area.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (suggestions.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight((highlight + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      accept(suggestions[Math.min(highlight, suggestions.length - 1)]);
    } else if (event.key === "Escape") {
      setDismissed(true);
    }
  }

  return (
    <div className="relative">
      <textarea
        ref={area}
        id="formul"
        spellCheck={false}
        autoComplete="off"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={value}
        rows={10}
        onChange={(event) => {
          onChange(event.target.value);
          setCaret(event.target.selectionStart);
          setHighlight(0);
          setDismissed(false);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
        className={`num block min-h-[132px] w-full resize-y rounded-[6px] border bg-surface p-2.5 leading-[1.55] ${invalid ? "border-negative" : "border-line-strong"}`}
        style={{ height: "clamp(132px, 30dvh, 340px)" }}
      />
      {suggestions.length > 0 && (
        <ul role="listbox" aria-label="Alan önerileri" className="absolute inset-x-1 bottom-1 z-30 max-h-48 overflow-auto rounded-[6px] border border-line-strong bg-surface py-1 shadow-[0_8px_24px_rgb(20_25_35/0.16)]">
          {suggestions.map((field, index) => (
            <li key={field.key} role="option" aria-selected={index === highlight}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => {
                  event.preventDefault();
                  accept(field);
                }}
                className={`flex w-full flex-wrap items-baseline justify-between gap-x-3 px-2.5 py-1 text-left ${index === highlight ? "bg-accent-soft" : "hover:bg-surface-2"}`}
              >
                <span className="num font-medium">{field.signature}</span>
                <span className="text-ink-2">{field.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
