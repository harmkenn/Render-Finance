export function DataTable({ rows, columns, empty = 'No data available.', getRowClassName }) {
  if (!rows?.length) {
    return <div className="empty-state">{empty}</div>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map(col => (
              <th key={col.key} className={col.align === 'right' ? 'align-right' : undefined}>
                {col.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.date || row.metric || index} className={getRowClassName?.(row) || undefined}>
              {columns.map(col => (
                <td key={col.key} className={col.align === 'right' ? 'align-right' : undefined}>
                  {col.render ? col.render(row[col.key], row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
