import React from 'https://esm.sh/react@18.2.0';
import { db } from '../db.js';
import { CameraCapture } from '../components/CameraCapture.js';
import { Modal, useToast, EmptyState, Spinner } from '../components/UI.js';
const h = React.createElement;

export function RejectionScreen({ session }) {
  const isAdmin = session.role === 'admin';
  const [records, setRecords] = React.useState([]);
  const [units, setUnits] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [viewingChallan, setViewingChallan] = React.useState(null);
  const [toast, showToast] = useToast();

  async function refresh() {
    setLoading(true);
    setRecords(await db.listRejections());
    setUnits(db.listUnits());
    setLoading(false);
  }
  React.useEffect(() => { refresh(); }, []);

  const filtered = records.filter(r => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return r.supplierName?.toLowerCase().includes(q) || r.item?.toLowerCase().includes(q);
  });

  async function remove(id) {
    if (!confirm('Delete this rejection entry?')) return;
    await db.deleteRejection(id);
    showToast('Entry deleted.');
    refresh();
  }

  return h('div', null,
    toast,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' } },
      h('div', null,
        h('h2', { className: 'page-title' }, 'Rejection Register'),
        h('p', { className: 'page-sub' }, 'Spoiled or returned items from suppliers.')
      ),
      h('button', { className: 'btn btn-primary', onClick: () => setFormOpen(true) }, '+ Add entry')
    ),

    h('div', { className: 'toolbar', style: { marginTop: '20px' } },
      h('div', { className: 'search-box' },
        h('span', { className: 'ic' }, '\uD83D\uDD0D'),
        h('input', { placeholder: 'Search supplier or item…', value: search, onChange: e => setSearch(e.target.value) })
      )
    ),

    loading
      ? h('div', { style: { padding: '40px', textAlign: 'center' } }, h(Spinner, { dark: true }))
      : filtered.length === 0
        ? h(EmptyState, { icon: '\u26A0\uFE0F', title: 'No rejections recorded', body: 'Log a spoiled or returned item to start the register.' })
        : h('div', null,
            h('div', { className: 'panel table-scroll' },
              h('table', { className: 'reg' },
                h('thead', null,
                  h('tr', null,
                    h('th', null, 'Date'), h('th', null, 'Time'), h('th', null, 'Supplier'), h('th', null, 'Item'),
                    h('th', null, 'Qty'), h('th', null, 'UOM'), h('th', null, 'Challan'),
                    h('th', null, 'Remarks'), isAdmin && h('th', null, 'Actions')
                  )
                ),
                h('tbody', null,
                  filtered.map(r =>
                    h('tr', { key: r.id },
                      h('td', { className: 'mono' }, r.date),
                      h('td', { className: 'mono' }, r.time || '—'),
                      h('td', null, r.supplierName),
                      h('td', null, r.item),
                      h('td', { className: 'mono' }, r.qty),
                      h('td', null, r.unit || '—'),
                      h('td', null,
                        r.challanUrl
                          ? h('button', { className: 'icon-btn', title: 'View challan', onClick: () => setViewingChallan(r.challanUrl) }, '\uD83D\uDC41')
                          : h('span', { style: { color: 'var(--muted)' } }, '—')
                      ),
                      h('td', { style: { color: 'var(--muted)' } }, r.remarks),
                      isAdmin && h('td', null,
                        h('div', { className: 'action-icons' },
                          h('button', { className: 'icon-btn', onClick: () => setEditing(r) }, '\u270E'),
                          h('button', { className: 'icon-btn danger', onClick: () => remove(r.id) }, '\uD83D\uDDD1')
                        )
                      )
                    )
                  )
                )
              )
            ),
            h('div', { className: 'rec-cards' },
              filtered.map(r =>
                h('div', { className: 'rec-card', key: r.id },
                  h('div', { className: 'rec-card-top' },
                    h('span', { className: 'rec-card-title' }, r.supplierName),
                    h('span', { className: 'stamp-badge' }, r.date)
                  ),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Item'), h('span', null, r.item)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Qty'), h('span', { className: 'mono' }, `${r.qty} ${r.unit || ''}`)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Time'), h('span', { className: 'mono' }, r.time || '—')),
                  r.remarks && h('div', { className: 'rec-card-row' }, h('span', null, 'Remarks'), h('span', null, r.remarks)),
                  h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
                    r.challanUrl && h('button', { className: 'btn btn-secondary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setViewingChallan(r.challanUrl) }, 'View challan'),
                    isAdmin && h('button', { className: 'icon-btn', onClick: () => setEditing(r) }, '\u270E'),
                    isAdmin && h('button', { className: 'icon-btn danger', onClick: () => remove(r.id) }, '\uD83D\uDDD1')
                  )
                )
              )
            )
          ),

    formOpen && h(RejectionForm, {
      units, onClose: () => setFormOpen(false),
      onSaved: () => { setFormOpen(false); showToast('Entry added.'); refresh(); },
    }),

    editing && h(RejectionForm, {
      record: editing, units, onClose: () => setEditing(null),
      onSaved: () => { setEditing(null); showToast('Entry updated.'); refresh(); },
    }),

    viewingChallan && h(Modal, { title: 'Challan', onClose: () => setViewingChallan(null) },
      h('img', { src: viewingChallan, className: 'thumb-preview', style: { maxHeight: '70vh' }, alt: 'Challan' })
    )
  );
}

function RejectionForm({ record, units, onClose, onSaved }) {
  const [date, setDate] = React.useState(record?.date || new Date().toISOString().slice(0, 10));
  const [time, setTime] = React.useState(record?.time || new Date().toTimeString().slice(0, 5));
  const [supplierName, setSupplierName] = React.useState(record?.supplierName || '');
  const [item, setItem] = React.useState(record?.item || '');
  const [qty, setQty] = React.useState(record?.qty != null ? String(record.qty) : '');
  const [unit, setUnit] = React.useState(record?.unit || units[0] || '');
  const [remarks, setRemarks] = React.useState(record?.remarks || '');
  const [existingChallanUrl, setExistingChallanUrl] = React.useState(record?.challanUrl || null);
  const [newChallanImage, setNewChallanImage] = React.useState(null);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const fileInputRef = React.useRef(null);

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setNewChallanImage(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  }
  function clearChallan() {
    setExistingChallanUrl(null);
    setNewChallanImage(null);
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { date, time, supplierName, item, qty: parseFloat(qty) || 0, unit, remarks };
      if (newChallanImage) payload.challanImage = newChallanImage;
      if (record) await db.updateRejection(record.id, payload);
      else await db.saveRejection(payload);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  if (cameraOpen) {
    return h(Modal, { title: 'Capture challan', onClose: () => setCameraOpen(false) },
      h(CameraCapture, {
        onCancel: () => setCameraOpen(false),
        onCapture: (dataUrl) => { setNewChallanImage(dataUrl); setCameraOpen(false); },
      })
    );
  }

  const previewSrc = newChallanImage || existingChallanUrl;

  return h(Modal, {
    title: record ? 'Edit rejection entry' : 'Record rejection', onClose,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'rejection-form', disabled: saving },
        saving ? h(Spinner, null) : 'Save')
    ),
  },
    h('form', { onSubmit: submit, id: 'rejection-form' },
      h('div', { className: 'row-2' },
        h('div', { className: 'field' }, h('label', null, 'Date'), h('input', { type: 'date', value: date, onChange: e => setDate(e.target.value), required: true })),
        h('div', { className: 'field' }, h('label', null, 'Time'), h('input', { type: 'time', value: time, onChange: e => setTime(e.target.value), required: true }))
      ),
      h('div', { className: 'field' }, h('label', null, 'Supplier name'), h('input', { value: supplierName, onChange: e => setSupplierName(e.target.value), required: true })),
      h('div', { className: 'field' }, h('label', null, 'Item'), h('input', { value: item, onChange: e => setItem(e.target.value), required: true })),
      h('div', { className: 'row-2' },
        h('div', { className: 'field' }, h('label', null, 'Quantity'), h('input', { type: 'number', step: '0.01', value: qty, onChange: e => setQty(e.target.value), required: true })),
        h('div', { className: 'field' },
          h('label', null, 'UOM'),
          h('select', { value: unit, onChange: e => setUnit(e.target.value) }, units.map(u => h('option', { key: u, value: u }, u)))
        )
      ),
      h('div', { className: 'field' }, h('label', null, 'Remarks'), h('textarea', { rows: 3, value: remarks, onChange: e => setRemarks(e.target.value), placeholder: 'Reason for rejection / return…' })),
      h('div', { className: 'field' },
        h('label', null, 'Challan (optional)'),
        previewSrc
          ? h('div', null,
              h('img', { src: previewSrc, className: 'thumb-preview', style: { maxHeight: '180px', marginBottom: '8px' } }),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: clearChallan }, 'Remove')
            )
          : h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setCameraOpen(true) }, '\uD83D\uDCF7 Scan'),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => fileInputRef.current?.click() }, '\u2191 Upload'),
              h('input', { ref: fileInputRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: handleFile })
            )
      )
    )
  );
}
