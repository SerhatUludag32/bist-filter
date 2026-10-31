"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Formula, Status } from "@/lib/formula";
import { conditionFunnel, conditionNotes, describeNode } from "@/lib/formula/guide";

type Props = {
  formula: Formula;
  results: Array<{ conditions: Array<boolean | null>; status: Status }>;
};

export function FormulaExplainer({ formula, results }: Props) {
  const total = results.length;
  const steps = useMemo(
    () => conditionFunnel(results.map((result) => result.conditions), formula.conditions.length),
    [results, formula.conditions.length],
  );
  const notes = useMemo(() => conditionNotes(formula), [formula]);
  const details = useRef<HTMLDetailsElement>(null);

  // Geniş ekranda açık başlar; mobilde sonuçları aşağı itmesin diye kapalıdır.
  useEffect(() => {
    if (details.current && window.matchMedia("(min-width: 1024px)").matches) details.current.open = true;
  }, []);

  return (
    <details ref={details} className="group rounded-[6px] border border-line">
      <summary className="cursor-pointer select-none px-3 py-2 font-medium hover:bg-surface-2">Bu formül ne yapıyor?</summary>
      <div className="border-t border-line">
        <p className="px-3 py-2 leading-relaxed text-ink-2">
          {total} hisseyi {formula.conditions.length} koşuldan geçirir. &quot;Kalan&quot;, o koşula kadarkilerin hepsini sağlayan hisse sayısıdır.
        </p>
        <ol>
          {formula.conditions.map((condition, index) => (
            <li key={index} className="border-t border-line/60 px-3 py-2">
              {notes[index] && <p className="mb-1 text-ink-3">{notes[index]}</p>}
              <p className="leading-relaxed">{describeNode(condition)}</p>
              <p className="num mt-1 flex flex-wrap gap-x-3 text-ink-2">
                <span>Sağlayan {steps[index].passed}</span>
                {steps[index].unknown > 0 && <span>Verisi yok {steps[index].unknown}</span>}
                <span className="font-medium text-ink">Kalan {steps[index].remaining}</span>
              </p>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
