export interface DataTablePaginationInput {
  totalCount?: number;
  pageIndex: number;
  pageSize: number;
  hasManualPagination: boolean;
  dataLength: number;
}

export interface DataTablePaginationState {
  pageCount: number | undefined;
  showPagination: boolean;
  canPrevPage: boolean;
  canNextPage: boolean;
  totalLabel: string;
  pageLabel: string;
}

export function getDataTablePaginationState({
  totalCount,
  pageIndex,
  pageSize,
  hasManualPagination,
  dataLength,
}: DataTablePaginationInput): DataTablePaginationState {
  const hasKnownTotal = typeof totalCount === "number";
  const pageCount = hasKnownTotal
    ? pageSize > 0
      ? Math.ceil(totalCount / pageSize)
      : 0
    : undefined;

  const showPagination = hasManualPagination || pageCount !== undefined;
  const canPrevPage = pageIndex > 0;
  const canNextPage =
    pageCount !== undefined && pageCount > 0
      ? pageIndex < pageCount - 1
      : false;

  const totalLabel = hasKnownTotal
    ? `${totalCount.toLocaleString()} total records`
    : `${dataLength} records`;

  let pageLabel: string;
  if (pageCount === undefined) {
    pageLabel = `Page ${pageIndex + 1} of ?`;
  } else if (pageCount === 0) {
    pageLabel = "No pages";
  } else {
    pageLabel = `Page ${pageIndex + 1} of ${pageCount}`;
  }

  return {
    pageCount,
    showPagination,
    canPrevPage,
    canNextPage,
    totalLabel,
    pageLabel,
  };
}
