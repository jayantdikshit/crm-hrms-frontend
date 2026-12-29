export interface DataTablePaginationInput {
  totalCount?: number;
  pageIndex: number;
  pageSize: number;
  hasManualPagination: boolean;
  dataLength: number;
  showRangeSummary?: boolean;
  hideWhenEmpty?: boolean;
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
  showRangeSummary = false,
  hideWhenEmpty = false,
}: DataTablePaginationInput): DataTablePaginationState {
  const hasKnownTotal = typeof totalCount === "number";
  const pageCount = hasKnownTotal
    ? pageSize > 0
      ? Math.ceil(totalCount / pageSize)
      : 0
    : undefined;

  const isEmptyKnownTotal = hasKnownTotal && totalCount === 0;
  const showPagination =
    (hasManualPagination || pageCount !== undefined) &&
    !(hideWhenEmpty && isEmptyKnownTotal);
  const canPrevPage = pageIndex > 0 && !isEmptyKnownTotal;
  const canNextPage =
    pageCount !== undefined && pageCount > 0
      ? pageIndex < pageCount - 1
      : false;

  let totalLabel: string;
  if (hasKnownTotal) {
    if (showRangeSummary && totalCount > 0 && pageSize > 0) {
      const startRecord = Math.min(pageIndex * pageSize + 1, totalCount);
      const endRecord = Math.min((pageIndex + 1) * pageSize, totalCount);
      totalLabel = `Showing ${startRecord.toLocaleString()}–${endRecord.toLocaleString()} of ${totalCount.toLocaleString()} records`;
    } else {
      totalLabel = `${totalCount.toLocaleString()} total records`;
    }
  } else {
    totalLabel = `${dataLength} records`;
  }

  let pageLabel: string;
  if (pageCount === undefined) {
    pageLabel = `Page ${pageIndex + 1} of ?`;
  } else if (pageCount === 0) {
    pageLabel = showRangeSummary || hideWhenEmpty ? "" : "No pages";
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
