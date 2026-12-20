'use client';

import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type OnChangeFn,
  type PaginationState,
  type RowData,
  type SortDirection,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns,
  sortFns,
  columnMeta: {} as { align?: 'left' | 'right' | 'center' },
});

export type DataTableFeatures = typeof dataTableFeatures;

export type DataTableColumn<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any
>;

export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}

export function getAriaSortValue(
  sorted: false | SortDirection,
): 'ascending' | 'descending' | undefined {
  if (sorted === 'asc') return 'ascending';
  if (sorted === 'desc') return 'descending';
  return undefined;
}

export function computePageBounds(
  pageIndex: number,
  pageSize: number,
  totalRows: number,
): { from: number; to: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(totalRows / Math.max(1, pageSize)));
  if (totalRows === 0) {
    return { from: 0, to: 0, totalPages: 1 };
  }
  const from = pageIndex * pageSize + 1;
  const to = Math.min(totalRows, (pageIndex + 1) * pageSize);
  return { from, to, totalPages };
}

export interface DataTableProps<TData extends RowData> {
  caption: string;
  data: TData[];
  columns: DataTableColumn<TData>[];
  enableSearch?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  isLoading?: boolean;
  pageSize?: number;
  toolbar?: ReactNode;
  /** Controlled server-side mode options */
  manualSorting?: boolean;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  manualPagination?: boolean;
  pagination?: PaginationState;
  onPaginationChange?: OnChangeFn<PaginationState>;
  rowCount?: number;
  manualFiltering?: boolean;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  testId?: string;
}

export function DataTable<TData extends RowData>({
  caption,
  data,
  columns,
  enableSearch = true,
  searchPlaceholder,
  emptyMessage,
  isLoading = false,
  pageSize = 10,
  toolbar,
  manualSorting = false,
  sorting: controlledSorting,
  onSortingChange: controlledOnSortingChange,
  manualPagination = false,
  pagination: controlledPagination,
  onPaginationChange: controlledOnPaginationChange,
  rowCount,
  manualFiltering = false,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange: controlledOnGlobalFilterChange,
  testId,
}: DataTableProps<TData>) {
  const t = useTranslations('common.table');
  const captionId = useId();
  const searchInputId = useId();
  const sortHintId = useId();

  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [internalPagination, setInternalPagination] = useState<PaginationState>(
    {
      pageIndex: 0,
      pageSize,
    },
  );
  const [internalGlobalFilter, setInternalGlobalFilter] = useState<string>('');
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>('');

  const sorting = controlledSorting ?? internalSorting;
  const onSortingChange = controlledOnSortingChange ?? setInternalSorting;

  const pagination = controlledPagination ?? internalPagination;
  const onPaginationChange =
    controlledOnPaginationChange ?? setInternalPagination;

  const globalFilter = controlledGlobalFilter ?? internalGlobalFilter;
  const handleGlobalFilterChange = (next: string) => {
    if (controlledOnGlobalFilterChange) {
      controlledOnGlobalFilterChange(next);
    } else {
      setInternalGlobalFilter(next);
      setInternalPagination((prev) => ({ ...prev, pageIndex: 0 }));
    }
  };

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    manualSorting,
    manualPagination,
    manualFiltering,
    rowCount: manualPagination ? rowCount : undefined,
    state: {
      sorting,
      pagination,
      globalFilter,
    },
    onSortingChange,
    onPaginationChange,
    onGlobalFilterChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(globalFilter) : updater;
      handleGlobalFilterChange(String(next ?? ''));
    },
  });

  const rows = table.getRowModel().rows;
  const totalRows = manualPagination
    ? (rowCount ?? data.length)
    : table.getFilteredRowModel().rows.length;
  const bounds = computePageBounds(
    pagination.pageIndex,
    pagination.pageSize,
    totalRows,
  );

  return (
    <div className="space-y-3" data-testid={testId}>
      {(enableSearch || toolbar) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {enableSearch ? (
            <div className="relative w-full sm:max-w-xs">
              <label htmlFor={searchInputId} className="sr-only">
                {t('searchLabel')}
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id={searchInputId}
                type="search"
                value={globalFilter}
                onChange={(e) => handleGlobalFilterChange(e.target.value)}
                placeholder={searchPlaceholder ?? t('searchPlaceholder')}
                className="pl-9"
              />
            </div>
          ) : (
            <div />
          )}
          {toolbar && (
            <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
          )}
        </div>
      )}

      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-border bg-card shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <table className="w-full min-w-[540px] border-collapse text-sm">
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const align = header.column.columnDef.meta?.align ?? 'left';
                  const alignClass =
                    align === 'right'
                      ? 'text-right justify-end'
                      : align === 'center'
                        ? 'text-center justify-center'
                        : 'text-left justify-start';

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={canSort ? getAriaSortValue(sorted) : undefined}
                      className={
                        canSort
                          ? 'p-0 whitespace-nowrap'
                          : `px-3 py-2.5 whitespace-nowrap ${alignClass}`
                      }
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          aria-describedby={sortHintId}
                          onClick={(event) => {
                            const handler =
                              header.column.getToggleSortingHandler();
                            handler?.(event);
                            const nextDir =
                              sorted === 'asc'
                                ? t('descending')
                                : t('ascending');
                            const label =
                              typeof header.column.columnDef.header === 'string'
                                ? header.column.columnDef.header
                                : header.column.id;
                            setStatusAnnouncement(
                              t('sortedAnnouncement', {
                                column: label,
                                direction: nextDir,
                              }),
                            );
                          }}
                          className={`inline-flex min-h-10 w-full items-center gap-1.5 px-3 py-2 font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${alignClass}`}
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' ? (
                            <ArrowUp
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                          ) : sorted === 'desc' ? (
                            <ArrowDown
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpDown
                              className="h-3.5 w-3.5 shrink-0 opacity-50"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-muted-foreground"
                >
                  {t('loading')}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-sm text-muted-foreground"
                >
                  {emptyMessage ?? t('empty')}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors hover:bg-muted/30"
                >
                  {row.getAllCells().map((cell) => {
                    const align = cell.column.columnDef.meta?.align ?? 'left';
                    const alignClass =
                      align === 'right'
                        ? 'text-right'
                        : align === 'center'
                          ? 'text-center'
                          : 'text-left';
                    return (
                      <td
                        key={cell.id}
                        className={`px-3 py-2.5 align-middle ${alignClass}`}
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <span id={sortHintId} className="sr-only">
        {t('sortable')}
      </span>

      <div role="status" className="sr-only">
        {statusAnnouncement}
      </div>

      {totalRows > pagination.pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {t('showingRange', {
              from: bounds.from,
              to: bounds.to,
              total: totalRows,
            })}
          </span>
          <div className="flex items-center gap-2">
            <span>
              {t('pageOf', {
                page: pagination.pageIndex + 1,
                totalPages: bounds.totalPages,
              })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              {t('previous')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              {t('next')}
              <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
