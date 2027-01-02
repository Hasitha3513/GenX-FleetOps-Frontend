import { useState } from 'react';
import TablePagination from '@mui/material/TablePagination';

export function useReportPage(rows) {
  const [selection, setSelection] = useState(null);
  const page = selection?.rows === rows ? selection.page : 0;
  return {
    visibleRows: rows.slice(page * 25, page * 25 + 25),
    pagination: rows.length > 25 && (
      <TablePagination
        component="div"
        count={rows.length}
        page={page}
        rowsPerPage={25}
        rowsPerPageOptions={[]}
        onPageChange={(_, next) => setSelection({ rows, page: next })}
      />
    ),
  };
}
