function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value !== 'number' && text !== '-' && /^[\s\x00-\x1f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function reportCsv(headers, rows) {
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function downloadCsv(name, headers, rows) {
  const file = new Blob([reportCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function escapeText(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function printRegister(title, headers, rows) {
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) return false;
  const cells = (row, tag) => row.map((v) => '<' + tag + '>' + escapeText(v) + '</' + tag + '>').join('');
  win.document.write(
    '<!doctype html><title>' +
      escapeText(title) +
      '</title>' +
      '<style>body{font:12px sans-serif}table{border-collapse:collapse;width:100%}td,th{padding:5px;border:1px solid #aaa;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}@page{size:landscape}</style>' +
      '<h1>' +
      escapeText(title) +
      '</h1><p>Records: ' +
      rows.length +
      '</p><table><thead><tr>' +
      cells(headers, 'th') +
      '</tr></thead><tbody>' +
      rows.map((row) => '<tr>' + cells(row, 'td') + '</tr>').join('') +
      '</tbody></table>',
  );
  win.document.close();
  win.focus();
  win.print();
  return true;
}
