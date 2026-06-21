import React from 'https://esm.sh/react@18.2.0';
import { db, storage, todayStr, nowTimeStr } from '../db.js';
import { extractInvoiceFields } from '../extract.js';
import { CameraCapture } from '../components/CameraCapture.js';
import { Modal, useToast, EmptyState, Spinner } from '../components/UI.js';
const h = React.createElement;

function formatDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function isPdfDataUrl(dataUrl) {
  return typeof dataUrl === 'string' && dataUrl.startsWith('data:application/pdf');
}

export function InvoicesScreen({ session }) {
  const isAdmin = session.role === 'admin';
  const [invoices, setInvoices] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [flowOpen, setFlowOpen] = React.useState(null);
  const [editing, setEditing] = React.useState(null);
  const [viewing, setViewing] = React.useState(null);
  const [toast, showToast] = useToast();
  const fileInputRef = React.useRef(null);

  // ---------------- Scanner inbox (flatbed/sheet-fed scanner support) ----------------
  const [inboxConnected, setInboxConnected] = React.useState(storage.isInboxConnected());
  const [inboxFiles, setInboxFiles] = React.useState([]);
  const [inboxChecking, setInboxChecking] = React.useState(false);

  async function refresh() {
    setLoading(true);
    setInvoices(await db.listInvoices());
    setLoading(false);
  }
  React.useEffect(() => { refresh(); }, []);

  async function refreshInbox() {
    if (!storage.isInboxConnected()) return;
    setInboxChecking(true);
    const files = await storage.listInboxFiles();
    setInboxFiles(files);
    setInboxChecking(false);
  }

  // Try to silently resume a previously-connected inbox folder on mount,
  // then poll it every few seconds while this screen is open.
  React.useEffect(() => {
    (async () => {
      if (!storage.isInboxConnected() && (await storage.hasRememberedInbox())) {
        const ok = await storage.tryResumeInbox();
        setInboxConnected(ok);
      }
      refreshInbox();
    })();
    const interval = setInterval(refreshInbox, 4000);
    return () => clearInterval(interval);
  }, []);

  async function connectInboxFolder() {
    try {
      await storage.chooseInboxFolder();
      setInboxConnected(true);
      refreshInbox();
      showToast('Scanner folder connected.');
    } catch (err) {
      if (err?.name !== 'AbortError') showToast('Could not connect that folder.');
    }
  }

  async function disconnectInboxFolder() {
    await storage.disconnectInbox();
    setInboxConnected(false);
    setInboxFiles([]);
  }

  async function importInboxFile(file) {
    const dataUrl = await storage.readInboxFileAsDataUrl(file.name);
    if (!dataUrl) { showToast('Could not read that file.'); return; }
    setFlowOpen({ mode: 'scan-details', imageDataUrl: dataUrl, sourceInboxName: file.name });
  }

  const filtered = invoices.filter(inv => {
    if (fromDate && inv.invoiceDate < fromDate) return false;
    if (toDate && inv.invoiceDate > toDate) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      inv.invoiceNo?.toLowerCase().includes(q) ||
      inv.supplierName?.toLowerCase().includes(q) ||
      inv.invoiceDate?.includes(q) ||
      inv.dateFolder?.includes(q)
    );
  });

  function handleFilePicked(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFlowOpen({ mode: 'upload-details', imageDataUrl: reader.result });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function deleteInvoice(id) {
    if (!confirm('Delete this invoice record? This cannot be undone.')) return;
    await db.deleteInvoice(id);
    showToast('Invoice deleted.');
    refresh();
  }

  return h('div', null,
    toast,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' } },
      h('div', null,
        h('h2', { className: 'page-title' }, 'Invoices'),
        h('p', { className: 'page-sub' }, 'Scan, upload, or pull from your document scanner — fields are extracted automatically.')
      ),
      h('div', { style: { display: 'flex', gap: '10px' } },
        h('button', { className: 'btn btn-secondary', onClick: () => fileInputRef.current?.click() },
          '\u2191 Upload'),
        h('button', { className: 'btn btn-primary', onClick: () => setFlowOpen({ mode: 'scan-camera' }) },
          '\uD83D\uDCF7 Scan')
      ),
      h('input', { ref: fileInputRef, type: 'file', accept: 'image/*,application/pdf', style: { display: 'none' }, onChange: handleFilePicked })
    ),

    h(ScannerInboxPanel, {
      connected: inboxConnected, files: inboxFiles, checking: inboxChecking,
      onConnect: connectInboxFolder, onDisconnect: disconnectInboxFolder,
      onRefresh: refreshInbox, onImport: importInboxFile,
    }),

    h('div', { className: 'toolbar', style: { marginTop: '20px' } },
      h('div', { className: 'toolbar-left' },
        h('div', { className: 'search-box' },
          h('span', { className: 'ic' }, '\uD83D\uDD0D'),
          h('input', {
            placeholder: 'Search by invoice no, supplier, or date…',
            value: search, onChange: e => setSearch(e.target.value),
          })
        ),
        h('label', { style: { fontSize: '13px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '6px' } }, 'From',
          h('input', { type: 'date', value: fromDate, onChange: e => setFromDate(e.target.value), style: { padding: '8px 10px', border: '1px solid var(--line)', borderRadius: '7px' } })
        ),
        h('label', { style: { fontSize: '13px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '6px' } }, 'To',
          h('input', { type: 'date', value: toDate, onChange: e => setToDate(e.target.value), style: { padding: '8px 10px', border: '1px solid var(--line)', borderRadius: '7px' } })
        ),
        (fromDate || toDate) && h('button', { className: 'btn-ghost', style: { fontSize: '13px' }, onClick: () => { setFromDate(''); setToDate(''); } }, 'Clear dates')
      )
    ),

    loading
      ? h('div', { style: { padding: '40px', textAlign: 'center' } }, h(Spinner, { dark: true }))
      : filtered.length === 0
        ? h(EmptyState, {
            icon: '\uD83E\uDDFE',
            title: search || fromDate || toDate ? 'No matching invoices' : 'No invoices yet',
            body: search || fromDate || toDate ? 'Try a different invoice number, supplier, or date range.' : 'Scan or upload your first bill to get started.',
          })
        : h('div', null,
            h('div', { className: 'panel table-scroll' },
              h('table', { className: 'reg' },
                h('thead', null,
                  h('tr', null,
                    h('th', null, 'S.No'),
                    h('th', null, 'Supplier'),
                    h('th', null, 'Invoice No'),
                    h('th', null, 'Date'),
                    h('th', null, 'Time'),
                    h('th', null, 'Amount'),
                    h('th', null, 'Uploaded by'),
                    h('th', null, 'Added'),
                    h('th', null, 'File'),
                    h('th', null, 'View'),
                    isAdmin && h('th', null, 'Actions')
                  )
                ),
                h('tbody', null,
                  filtered.map(inv =>
                    h('tr', { key: inv.id },
                      h('td', { className: 'mono' }, inv.srNo),
                      h('td', null, inv.supplierName),
                      h('td', { className: 'mono' }, inv.invoiceNo),
                      h('td', { className: 'mono' }, inv.invoiceDate),
                      h('td', { className: 'mono' }, inv.invoiceTime || '—'),
                      h('td', { className: 'mono' }, '\u20B9' + Number(inv.totalAmount).toLocaleString()),
                      h('td', null, inv.uploadedBy),
                      h('td', { style: { fontSize: '12.5px', color: 'var(--muted)' } }, formatDateTime(inv.uploadedAt)),
                      h('td', null, h('span', { className: 'stamp-badge' }, inv.fileName)),
                      h('td', null,
                        h('button', { className: 'icon-btn', title: 'View invoice', onClick: () => setViewing(inv) }, '\uD83D\uDC41')
                      ),
                      isAdmin && h('td', null,
                        h('div', { className: 'action-icons' },
                          h('button', { className: 'icon-btn', title: 'Edit', onClick: () => setEditing(inv) }, '\u270E'),
                          h('button', { className: 'icon-btn danger', title: 'Delete', onClick: () => deleteInvoice(inv.id) }, '\uD83D\uDDD1')
                        )
                      )
                    )
                  )
                )
              )
            ),
            h('div', { className: 'rec-cards' },
              filtered.map(inv =>
                h('div', { className: 'rec-card', key: inv.id },
                  h('div', { className: 'rec-card-top' },
                    h('span', { className: 'rec-card-title' }, inv.supplierName),
                    h('span', { className: 'stamp-badge' }, inv.fileName)
                  ),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Invoice No'), h('span', { className: 'mono' }, inv.invoiceNo)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Date'), h('span', { className: 'mono' }, inv.invoiceDate)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Time'), h('span', { className: 'mono' }, inv.invoiceTime || '—')),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Amount'), h('span', { className: 'mono' }, '\u20B9' + Number(inv.totalAmount).toLocaleString())),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Uploaded by'), h('span', null, inv.uploadedBy)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Added'), h('span', null, formatDateTime(inv.uploadedAt))),
                  h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
                    h('button', { className: 'btn btn-secondary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setViewing(inv) }, '\uD83D\uDC41 View'),
                    isAdmin && h('button', { className: 'icon-btn', onClick: () => setEditing(inv) }, '\u270E'),
                    isAdmin && h('button', { className: 'icon-btn danger', onClick: () => deleteInvoice(inv.id) }, '\uD83D\uDDD1')
                  )
                )
              )
            )
          ),

    flowOpen?.mode === 'scan-camera' && h(Modal, {
      title: 'Scan invoice', onClose: () => setFlowOpen(null),
    },
      h(CameraCapture, {
        onCancel: () => setFlowOpen(null),
        onCapture: (dataUrl) => setFlowOpen({ mode: 'scan-details', imageDataUrl: dataUrl }),
      })
    ),

    (flowOpen?.mode === 'scan-details' || flowOpen?.mode === 'upload-details') && h(InvoiceDetailsForm, {
      imageDataUrl: flowOpen.imageDataUrl,
      autoExtract: flowOpen.mode === 'scan-details',
      sourceLabel: flowOpen.sourceInboxName ? `From scanner: ${flowOpen.sourceInboxName}` : (flowOpen.mode === 'scan-details' ? 'Captured via Scan' : 'Uploaded file'),
      session,
      onClose: () => setFlowOpen(null),
      onSaved: async () => {
        if (flowOpen.sourceInboxName) await storage.clearInboxFile(flowOpen.sourceInboxName);
        setFlowOpen(null);
        showToast('Invoice saved.');
        refresh();
        refreshInbox();
      },
    }),

    editing && h(InvoiceEditModal, {
      invoice: editing, onClose: () => setEditing(null),
      onSaved: () => { setEditing(null); showToast('Invoice updated.'); refresh(); },
    }),

    viewing && h(Modal, { title: `${viewing.fileName} — ${viewing.supplierName}`, onClose: () => setViewing(null) },
      viewing.isPdf
        ? h('a', { href: viewing.imageUrl, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn-secondary' }, '\uD83D\uDCC4 Open PDF in new tab')
        : h('img', { src: viewing.imageUrl, className: 'thumb-preview', style: { maxHeight: '70vh' }, alt: 'Invoice' }),
      h('div', { style: { marginTop: '14px', fontSize: '13.5px', color: 'var(--muted)', display: 'grid', gap: '4px' } },
        h('div', null, 'Invoice No: ', h('span', { className: 'mono', style: { color: 'var(--ink)' } }, viewing.invoiceNo)),
        h('div', null, 'Date: ', h('span', { className: 'mono', style: { color: 'var(--ink)' } }, viewing.invoiceDate), '  Time: ', h('span', { className: 'mono', style: { color: 'var(--ink)' } }, viewing.invoiceTime || '—')),
        h('div', null, 'Amount: ', h('span', { className: 'mono', style: { color: 'var(--ink)' } }, '\u20B9' + Number(viewing.totalAmount).toLocaleString()))
      )
    )
  );
}

// ----------------------------------------------------------------------------
// Shared details form for both scan and upload flows
// Date and time always default to "now" — supplier/invoice fields are
// auto-filled from extraction (scan flow) but date/time stay tied to today
// unless the person deliberately edits them.
// ----------------------------------------------------------------------------
function InvoiceDetailsForm({ imageDataUrl, autoExtract, sourceLabel, session, onClose, onSaved }) {
  const [supplierName, setSupplierName] = React.useState('');
  const [invoiceNo, setInvoiceNo] = React.useState('');
  const [invoiceDate, setInvoiceDate] = React.useState(todayStr());
  const [invoiceTime, setInvoiceTime] = React.useState(nowTimeStr());
  const [totalAmount, setTotalAmount] = React.useState('');
  const [extracting, setExtracting] = React.useState(autoExtract);
  const [extractError, setExtractError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const isPdf = isPdfDataUrl(imageDataUrl);

  React.useEffect(() => {
    if (!autoExtract) return;
    let cancelled = false;
    (async () => {
      try {
        const fields = await extractInvoiceFields(imageDataUrl);
        if (cancelled) return;
        setSupplierName(fields.supplierName);
        setInvoiceNo(fields.invoiceNo);
        // Date/time intentionally stay defaulted to today/now — not overwritten
        // by extraction — per the "always today's date & current time" rule.
        setTotalAmount(fields.totalAmount ? String(fields.totalAmount) : '');
      } catch (err) {
        if (!cancelled) setExtractError(err.message || 'Could not auto-extract — please fill in manually.');
      } finally {
        if (!cancelled) setExtracting(false);
      }
    })();
    return () => { cancelled = true; };
  }, [imageDataUrl, autoExtract]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await db.saveInvoice({
        supplierName, invoiceNo, invoiceDate, invoiceTime, totalAmount: parseFloat(totalAmount) || 0,
        imageDataUrl, uploadedBy: session.name, method: autoExtract ? 'scan' : 'upload',
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return h(Modal, {
    title: 'Invoice details', onClose, wide: true,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'inv-details-form', disabled: saving || extracting },
        saving ? h(Spinner, null) : 'Save invoice')
    ),
  },
    h('div', { className: 'row-2' },
      h('div', null,
        isPdf
          ? h('div', { style: { padding: '40px 20px', textAlign: 'center', background: 'var(--hover)', borderRadius: '8px', border: '1px solid var(--line)' } },
              h('div', { style: { fontSize: '32px', marginBottom: '8px' } }, '\uD83D\uDCC4'),
              h('div', { style: { fontSize: '13.5px', color: 'var(--muted)' } }, 'PDF document — preview not shown here, but it will be saved and viewable after.')
            )
          : h('img', { src: imageDataUrl, className: 'thumb-preview', alt: 'Captured invoice' }),
        h('p', { className: 'hint', style: { marginTop: '8px' } }, sourceLabel)
      ),
      h('div', null,
        extracting && h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '13.5px', color: 'var(--muted)' } },
          h(Spinner, { dark: true }), 'Reading the invoice…'
        ),
        extractError && h('div', { className: 'login-error' }, extractError),
        h('form', { onSubmit: submit, id: 'inv-details-form' },
          h('div', { className: 'field' },
            h('label', null, 'Supplier name'),
            h('input', { value: supplierName, onChange: e => setSupplierName(e.target.value), required: true })
          ),
          h('div', { className: 'field' },
            h('label', null, 'Invoice no.'),
            h('input', { value: invoiceNo, onChange: e => setInvoiceNo(e.target.value), required: true })
          ),
          h('div', { className: 'row-2' },
            h('div', { className: 'field' },
              h('label', null, 'Date'),
              h('input', { type: 'date', value: invoiceDate, onChange: e => setInvoiceDate(e.target.value), required: true })
            ),
            h('div', { className: 'field' },
              h('label', null, 'Time'),
              h('input', { type: 'time', value: invoiceTime, onChange: e => setInvoiceTime(e.target.value), required: true })
            )
          ),
          h('div', { className: 'field' },
            h('label', null, 'Total amount (\u20B9)'),
            h('input', { type: 'number', step: '0.01', value: totalAmount, onChange: e => setTotalAmount(e.target.value), required: true })
          )
        )
      )
    )
  );
}

function InvoiceEditModal({ invoice, onClose, onSaved }) {
  const [supplierName, setSupplierName] = React.useState(invoice.supplierName);
  const [invoiceNo, setInvoiceNo] = React.useState(invoice.invoiceNo);
  const [invoiceDate, setInvoiceDate] = React.useState(invoice.invoiceDate);
  const [invoiceTime, setInvoiceTime] = React.useState(invoice.invoiceTime || nowTimeStr());
  const [totalAmount, setTotalAmount] = React.useState(String(invoice.totalAmount));
  const [saving, setSaving] = React.useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await db.updateInvoice(invoice.id, { supplierName, invoiceNo, invoiceDate, invoiceTime, totalAmount: parseFloat(totalAmount) || 0 });
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return h(Modal, {
    title: `Edit invoice — ${invoice.fileName}`, onClose,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'inv-edit-form', disabled: saving },
        saving ? h(Spinner, null) : 'Save changes')
    ),
  },
    h('form', { onSubmit: submit, id: 'inv-edit-form' },
      h('div', { className: 'field' },
        h('label', null, 'Supplier name'),
        h('input', { value: supplierName, onChange: e => setSupplierName(e.target.value), required: true })
      ),
      h('div', { className: 'field' },
        h('label', null, 'Invoice no.'),
        h('input', { value: invoiceNo, onChange: e => setInvoiceNo(e.target.value), required: true })
      ),
      h('div', { className: 'row-2' },
        h('div', { className: 'field' },
          h('label', null, 'Date'),
          h('input', { type: 'date', value: invoiceDate, onChange: e => setInvoiceDate(e.target.value), required: true })
        ),
        h('div', { className: 'field' },
          h('label', null, 'Time'),
          h('input', { type: 'time', value: invoiceTime, onChange: e => setInvoiceTime(e.target.value), required: true })
        )
      ),
      h('div', { className: 'field' },
        h('label', null, 'Total amount (\u20B9)'),
        h('input', { type: 'number', step: '0.01', value: totalAmount, onChange: e => setTotalAmount(e.target.value), required: true })
      )
    )
  );
}

// ----------------------------------------------------------------------------
// Scanner inbox panel — lets the person connect the folder their flatbed/
// sheet-fed scanner software saves to (browsers can't talk to TWAIN/WIA
// scanner drivers directly, so this watched-folder approach is the bridge).
// ----------------------------------------------------------------------------
function ScannerInboxPanel({ connected, files, checking, onConnect, onDisconnect, onRefresh, onImport }) {
  const [expanded, setExpanded] = React.useState(true);

  if (!connected) {
    return h('div', { className: 'panel panel-pad', style: { marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' } },
      h('div', null,
        h('strong', { style: { fontSize: '14px' } }, '\uD83D\uDDA8\uFE0F Have a flatbed or sheet-fed scanner?'),
        h('p', { style: { fontSize: '13px', color: 'var(--muted)', margin: '4px 0 0' } },
          "Browsers can't connect to scanner drivers directly. Instead, point this app at the folder your scanner software saves to, and new scans will show up here ready to add.")
      ),
      h('button', { className: 'btn btn-secondary', onClick: onConnect }, 'Connect scanner folder')
    );
  }

  return h('div', { className: 'panel panel-pad', style: { marginTop: '20px' } },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
        h('strong', { style: { fontSize: '14px' } }, '\uD83D\uDDA8\uFE0F Scanner inbox'),
        checking
          ? h(Spinner, { dark: true })
          : h('span', { className: 'status-pill status-with-us' }, `${files.length} waiting`)
      ),
      h('div', { style: { display: 'flex', gap: '8px' } },
        h('button', { className: 'btn-ghost', style: { fontSize: '13px' }, onClick: onRefresh }, 'Check now'),
        h('button', { className: 'btn-ghost', style: { fontSize: '13px' }, onClick: () => setExpanded(e => !e) }, expanded ? 'Hide' : 'Show'),
        h('button', { className: 'btn-ghost', style: { fontSize: '13px', color: 'var(--alert)' }, onClick: onDisconnect }, 'Disconnect')
      )
    ),
    expanded && (
      files.length === 0
        ? h('p', { style: { fontSize: '13px', color: 'var(--muted)', marginTop: '12px', marginBottom: 0 } },
            'No new scans waiting. Scan a document with your scanner\u2019s software, saving it into the connected folder, and it will appear here within a few seconds.')
        : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' } },
            files.map(f =>
              h('div', {
                key: f.name,
                style: {
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 12px', background: 'var(--hover)', borderRadius: '8px', gap: '10px', flexWrap: 'wrap',
                },
              },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 } },
                  h('span', { style: { fontSize: '18px' } }, /\.pdf$/i.test(f.name) ? '\uD83D\uDCC4' : '\uD83D\uDDBC\uFE0F'),
                  h('div', { style: { minWidth: 0 } },
                    h('div', { className: 'mono', style: { fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, f.name),
                    h('div', { style: { fontSize: '11.5px', color: 'var(--muted)' } }, new Date(f.lastModified).toLocaleString())
                  )
                ),
                h('button', { className: 'btn btn-primary', style: { fontSize: '12.5px', padding: '6px 12px' }, onClick: () => onImport(f) }, '+ Add to invoices')
              )
            )
          )
    )
  );
}
