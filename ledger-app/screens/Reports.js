import React from 'https://esm.sh/react@18.2.0';
import { db } from '../db.js';
import { EmptyState, Spinner } from '../components/UI.js';
const h = React.createElement;

function downloadCsv(filename, rows) {
  const csv = rows.map(row => row.map(cell => {
    const s = String(cell ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsScreen({ session }) {
  return h('div', null,
    h('h2', { className: 'page-title' }, 'Reports'),
    h('p', { className: 'page-sub' }, 'Choose a date range and submit to view invoice data, with extracted fields ready to export.'),
    h(InvoiceReport)
  );
}

function InvoiceReport() {
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [submitted, setSubmitted] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [allInvoices, setAllInvoices] = React.useState([]);
  const [error, setError] = React.useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!fromDate || !toDate) {
      setError('Choose both a from and to date to view the report.');
      return;
    }
    if (fromDate > toDate) {
      setError('The "from" date must be before the "to" date.');
      return;
    }
    setLoading(true);
    const data = await db.listInvoices();
    setAllInvoices(data);
    setLoading(false);
    setSubmitted(true);
  }

  const inRange = allInvoices.filter(inv => inv.invoiceDate >= fromDate && inv.invoiceDate <= toDate);
  const filtered = inRange.filter(inv => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return inv.invoiceNo?.toLowerCase().includes(q) || inv.supplierName?.toLowerCase().includes(q) || inv.invoiceDate?.includes(q);
  });

  const totalAmount = filtered.reduce((sum, i) => sum + Number(i.totalAmount || 0), 0);

  function exportCsv() {
    const rows = [
      ['S.No', 'File Name', 'Supplier Name', 'Invoice No', 'Invoice Date', 'Invoice Time', 'Total Amount', 'Uploaded By', 'Added At', 'Method'],
      ...filtered.map(i => [i.srNo, i.fileName, i.supplierName, i.invoiceNo, i.invoiceDate, i.invoiceTime, i.totalAmount, i.uploadedBy, i.uploadedAt, i.method]),
    ];
    downloadCsv(`invoice-report-${fromDate}_to_${toDate}.csv`, rows);
  }

  return h('div', null,
    h('form', { onSubmit: handleSubmit, className: 'panel panel-pad', style: { marginBottom: '20px' } },
      h('div', { style: { display: 'flex', gap: '14px', alignItems: 'flex-end', flexWrap: 'wrap' } },
        h('div', { className: 'field', style: { marginBottom: 0 } },
          h('label', null, 'From'),
          h('input', { type: 'date', value: fromDate, onChange: e => setFromDate(e.target.value), required: true })
        ),
        h('div', { className: 'field', style: { marginBottom: 0 } },
          h('label', null, 'To'),
          h('input', { type: 'date', value: toDate, onChange: e => setToDate(e.target.value), required: true })
        ),
        h('button', { type: 'submit', className: 'btn btn-primary', disabled: loading }, loading ? 'Loading…' : 'Submit')
      ),
      error && h('div', { className: 'login-error', style: { marginTop: '12px' } }, error)
    ),

    !submitted
      ? h(EmptyState, { icon: '\uD83D\uDCCA', title: 'Choose a date range', body: 'Pick a from and to date, then press Submit to view the invoice report.' })
      : h('div', null,
          h('div', { className: 'stat-grid' },
            h('div', { className: 'stat-card' }, h('div', { className: 'num' }, filtered.length), h('div', { className: 'lbl' }, 'Invoices')),
            h('div', { className: 'stat-card' }, h('div', { className: 'num' }, '\u20B9' + totalAmount.toLocaleString()), h('div', { className: 'lbl' }, 'Total value'))
          ),
          h('div', { className: 'toolbar' },
            h('div', { className: 'search-box' },
              h('span', { className: 'ic' }, '\uD83D\uDD0D'),
              h('input', { placeholder: 'Search invoice no, supplier, or date…', value: search, onChange: e => setSearch(e.target.value) })
            ),
            h('button', { className: 'btn btn-primary', onClick: exportCsv, disabled: filtered.length === 0 }, '\u2193 Download CSV')
          ),
          filtered.length === 0
            ? h(EmptyState, { icon: '\uD83D\uDCCA', title: 'No invoices in this range', body: 'Try a wider date range.' })
            : h('div', { className: 'panel table-scroll' },
                h('table', { className: 'reg' },
                  h('thead', null,
                    h('tr', null,
                      h('th', null, 'S.No'), h('th', null, 'File'), h('th', null, 'Supplier'),
                      h('th', null, 'Invoice No'), h('th', null, 'Date'), h('th', null, 'Time'),
                      h('th', null, 'Amount'), h('th', null, 'Uploaded by')
                    )
                  ),
                  h('tbody', null,
                    filtered.map(i =>
                      h('tr', { key: i.id },
                        h('td', { className: 'mono' }, i.srNo),
                        h('td', null, h('span', { className: 'stamp-badge' }, i.fileName)),
                        h('td', null, i.supplierName),
                        h('td', { className: 'mono' }, i.invoiceNo),
                        h('td', { className: 'mono' }, i.invoiceDate),
                        h('td', { className: 'mono' }, i.invoiceTime || '—'),
                        h('td', { className: 'mono' }, '\u20B9' + Number(i.totalAmount).toLocaleString()),
                        h('td', null, i.uploadedBy)
                      )
                    )
                  )
                )
              )
        )
  );
}
