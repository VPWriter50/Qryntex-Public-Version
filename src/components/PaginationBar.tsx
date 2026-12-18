import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = 'results',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]">
      <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        Showing <span className="text-slate-900 dark:text-slate-200 font-semibold">{startIdx}–{endIdx}</span> of{' '}
        <span className="text-slate-900 dark:text-slate-200 font-semibold">{totalItems}</span> {itemLabel}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:pointer-events-none transition-colors min-h-[34px]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <span className="px-2.5 py-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
            Page {safePage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:pointer-events-none transition-colors min-h-[34px]"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
