"use client";

import { Plus, X } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { FIELD_GROUPS, RECIPES, STATUS_NOTES, SYNTAX, SYNTAX_NOTES } from "@/lib/formula/guide";

type Props = {
  open: boolean;
  onClose: () => void;
  onInsert: (signature: string) => void;
  onUseRecipe: (source: string) => void;
};

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-[15px] font-semibold">{children}</h3>;
}

export function FormulaGuide({ open, onClose, onInsert, onUseRecipe }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      aria-labelledby="rehber-baslik"
      className="ml-auto mr-0 mt-0 h-[100dvh] max-h-none w-full max-w-[640px] border-l border-line-strong bg-surface text-ink backdrop:bg-[rgb(15_18_22/0.45)]"
    >
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
          <h2 id="rehber-baslik" className="text-base font-semibold">Formül rehberi</h2>
          <button type="button" onClick={onClose} aria-label="Rehberi kapat" className="btn w-8 !px-0"><X size={15} /></button>
        </div>

        <div className="grid min-h-0 flex-1 gap-7 overflow-auto p-4">
          <section>
            <Heading>Bir formül nasıl yazılır?</Heading>
            <p className="max-w-[60ch] leading-relaxed text-ink-2">
              Formül, hisselerin sağlaması gereken koşullardan oluşur. Her koşul bir alanı bir değerle karşılaştırır, koşullar <code className="num">and</code> ile bağlanır:
            </p>
            <pre className="num mt-2 overflow-auto rounded-[6px] bg-bg p-3 leading-relaxed">{`FiyatKazancOrani() > 0\nand FiyatKazancOrani() < 15\nand NetKarBuyume() > UFE(12)`}</pre>
            <p className="mt-2 max-w-[60ch] leading-relaxed text-ink-2">
              Bu örnek: zarar etmeyen, F/K&apos;sı 15&apos;in altında ve net kârı enflasyondan hızlı büyüyen hisseler. Alan adını yazmaya başlayınca öneriler çıkar.
            </p>
          </section>

          <section>
            <Heading>Hazır örnekler</Heading>
            <ul className="grid gap-2">
              {RECIPES.map((recipe) => (
                <li key={recipe.title} className="flex items-start justify-between gap-3 rounded-[6px] border border-line p-3">
                  <div className="min-w-0">
                    <p className="font-medium">{recipe.title}</p>
                    <p className="mt-0.5 text-ink-2">{recipe.detail}</p>
                    <pre className="num mt-1.5 whitespace-pre-wrap break-words text-ink-2">{recipe.source}</pre>
                  </div>
                  <button type="button" className="btn shrink-0" onClick={() => onUseRecipe(recipe.source)}>Dene</button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <Heading>Kullanılabilir alanlar</Heading>
            <div className="grid gap-5">
              {FIELD_GROUPS.map((group) => (
                <div key={group.title}>
                  <h4 className="mb-1 font-medium text-ink-2">{group.title}</h4>
                  <ul className="divide-y divide-line border-y border-line">
                    {group.fields.map((field) => (
                      <li key={field.key} className="py-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="num min-w-0 break-all font-medium">{field.signature}</code>
                          <button type="button" className="btn !h-7 shrink-0" onClick={() => onInsert(field.signature)} aria-label={`${field.signature} alanını formüle ekle`}>
                            <Plus size={13} /> Ekle
                          </button>
                        </div>
                        <p className="mt-1 leading-relaxed">
                          {field.meaning} <span className="text-ink-3">Birim: {field.unit}.</span>
                        </p>
                        <p className="mt-0.5 leading-relaxed text-ink-2">Boş kaldığı durum: {field.emptyWhen}</p>
                        <p className="num mt-1 break-words text-ink-2">{field.example}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section>
            <Heading>Yazım kuralları</Heading>
            <div className="overflow-auto">
              <table className="w-full min-w-[480px] border-collapse">
                <thead>
                  <tr className="border-b border-line-strong text-left text-ink-2">
                    <th scope="col" className="py-1.5 pr-3 font-medium">İşaret</th>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Anlamı</th>
                    <th scope="col" className="py-1.5 font-medium">Örnek</th>
                  </tr>
                </thead>
                <tbody>
                  {SYNTAX.map((row) => (
                    <tr key={row.token} className="border-b border-line/60 align-top">
                      <td className="num whitespace-nowrap py-1.5 pr-3 font-medium">{row.token}</td>
                      <td className="py-1.5 pr-3">{row.meaning}</td>
                      <td className="num py-1.5 text-ink-2">{row.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 grid list-disc gap-1 pl-5 leading-relaxed">
              {SYNTAX_NOTES.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </section>

          <section>
            <Heading>Sonuçlar ne anlama gelir?</Heading>
            <dl className="grid gap-2">
              {STATUS_NOTES.map((note) => (
                <div key={note.term}>
                  <dt className="font-medium">{note.term}</dt>
                  <dd className="leading-relaxed text-ink-2">{note.detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </dialog>
  );
}
