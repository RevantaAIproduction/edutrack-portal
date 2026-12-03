type PaginationProps = {
  count: number
  page: number
  pageSize: number
  label: string
  onPageChange: (page: number) => void
}

export function Pagination({ count, page, pageSize, label, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  if (count <= pageSize) return null
  const start = page * pageSize + 1
  const end = Math.min(count, start + pageSize - 1)
  return <nav className="pagination-controls" aria-label={`${label} pagination`}>
    <span aria-live="polite">Showing {start}–{end} of {count}</span>
    <div>
      <button className="outline-button" type="button" disabled={page === 0} onClick={() => onPageChange(page - 1)}>Previous</button>
      <span aria-current="page">Page {page + 1} of {pageCount}</span>
      <button className="outline-button" type="button" disabled={page + 1 >= pageCount} onClick={() => onPageChange(page + 1)}>Next</button>
    </div>
  </nav>
}
