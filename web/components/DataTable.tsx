"use client";

import { CaretDown, CaretUp } from "@phosphor-icons/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState, type ReactNode } from "react";

export type Column<T> = {
  id: string;
  header: string;
  width: number;
  align?: "left" | "right";
  /** Sıralama değeri. Boş değerler yön ne olursa olsun sonda kalır. */
  sortValue?: (row: T) => string | number | null | undefined;
  render: (row: T) => ReactNode;
};

export type SortState = { id: string; direction: "asc" | "desc" };

const ROW_HEIGHT = 34;

type Props<T> = {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  stickyColumns?: number;
  initialSort?: SortState;
  compare?: (a: string, b: string) => number;
  onRowClick?: (row: T) => void;
  empty: ReactNode;
};

export function DataTable<T>({ rows, columns, rowKey, stickyColumns = 1, initialSort, compare, onRowClick, empty }: Props<T>) {
  const scroller = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<SortState | undefined>(initialSort);

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.id === sort?.id);
    if (!sort || !column?.sortValue) return rows;
    const direction = sort.direction === "asc" ? 1 : -1;
    const value = column.sortValue;
    return [...rows].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (left == null) return right == null ? 0 : 1;
      if (right == null) return -1;
      if (typeof left === "string" && typeof right === "string") {
        return direction * (compare ? compare(left, right) : left.localeCompare(right));
      }
      return direction * (Number(left) - Number(right));
    });
  }, [rows, columns, sort, compare]);

  const virtualizer = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const stickyLeft = useMemo(() => {
    const offsets: number[] = [];
    let left = 0;
    columns.forEach((column, index) => {
      offsets.push(index < stickyColumns ? left : -1);
      left += column.width;
    });
    return offsets;
  }, [columns, stickyColumns]);

  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);

  function toggleSort(column: Column<T>) {
    if (!column.sortValue) return;
    setSort((current) =>
      current?.id !== column.id
        ? { id: column.id, direction: column.align === "right" ? "desc" : "asc" }
        : { id: column.id, direction: current.direction === "asc" ? "desc" : "asc" },
    );
  }

  return (
    <div ref={scroller} className="h-full overflow-auto bg-surface">
      <div role="table" aria-rowcount={sorted.length + 1} style={{ minWidth: totalWidth }}>
        <div role="row" className="sticky top-0 z-20 flex border-b border-line-strong bg-surface" style={{ height: 36 }}>
          {columns.map((column, index) => (
            <div
              key={column.id}
              role="columnheader"
              aria-sort={sort?.id === column.id ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}
              className={`flex shrink-0 items-center bg-surface px-3 ${stickyLeft[index] >= 0 ? "sticky z-10" : ""}`}
              style={{ width: column.width, left: stickyLeft[index] >= 0 ? stickyLeft[index] : undefined, flexGrow: index === columns.length - 1 ? 1 : 0 }}
            >
              <button
                type="button"
                disabled={!column.sortValue}
                onClick={() => toggleSort(column)}
                className={`flex w-full items-center gap-1 font-medium text-ink-2 enabled:hover:text-ink ${column.align === "right" ? "justify-end text-right" : ""}`}
              >
                <span className="truncate">{column.header}</span>
                {sort?.id === column.id && (sort.direction === "asc" ? <CaretUp size={12} className="shrink-0" /> : <CaretDown size={12} className="shrink-0" />)}
              </button>
            </div>
          ))}
        </div>

        {sorted.length === 0 ? (
          <div className="sticky left-0 w-full max-w-[100vw] p-10 text-center text-ink-2">{empty}</div>
        ) : (
          <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = sorted[item.index];
              return (
                <div
                  key={rowKey(row)}
                  role="row"
                  aria-rowindex={item.index + 2}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`group absolute left-0 flex w-full border-b border-line/60 ${onRowClick ? "cursor-pointer" : ""}`}
                  style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)` }}
                >
                  {columns.map((column, index) => (
                    <div
                      key={column.id}
                      role="cell"
                      className={`flex shrink-0 items-center overflow-hidden bg-surface px-3 group-hover:bg-surface-2 ${column.align === "right" ? "justify-end" : ""} ${stickyLeft[index] >= 0 ? "sticky z-[5]" : ""}`}
                      style={{ width: column.width, left: stickyLeft[index] >= 0 ? stickyLeft[index] : undefined, flexGrow: index === columns.length - 1 ? 1 : 0 }}
                    >
                      {column.render(row)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
