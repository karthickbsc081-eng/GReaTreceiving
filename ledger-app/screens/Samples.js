import React from 'https://esm.sh/react@18.2.0';
import { db, uid } from '../db.js';
import { CameraCapture } from '../components/CameraCapture.js';
import { Modal, useToast, EmptyState, Spinner } from '../components/UI.js';
const h = React.createElement;

function daysHeld(dateStr, returnedAtIso) {
  if (!dateStr) return '—';
  const start = new Date(dateStr + 'T00:00:00');
  const end = returnedAtIso ? new Date(returnedAtIso) : new Date();
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff < 0 ? 0 : diff;
}

function itemsSummary(items) {
  if (!items || items.length === 0) return '—';
  if (items.length === 1) return items[0].item || '—';
  return `${items[0].item || '—'} +${items.length - 1} more`;
}

export function SamplesScreen({ session }) {
  const isAdmin = session.role === 'admin';
  const [records, setRecords] = React.useState([]);
  const [departments, setDepartments] = React.useState([]);
  const [units, setUnits] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [returning, setReturning] = React.useState(null);
  const [viewingChallan, setViewingChallan] = React.useState(null);
  const [viewingItems, setViewingItems] = React.useState(null);
  const [toast, showToast] = useToast();

  async function refresh() {
    setLoading(true);
    const [recs, depts, uoms] = await Promise.all([db.listSamples(), db.listDepartments(), Promise.resolve(db.listUnits())]);
    setRecords(recs);
    setDepartments(depts);
    setUnits(uoms);
    setLoading(false);
  }
  React.useEffect(() => { refresh(); }, []);

  const filtered = records.filter(r => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      r.supplierName?.toLowerCase().includes(q) ||
      r.department?.toLowerCase().includes(q) ||
      r.challanNo?.toLowerCase().includes(q) ||
      (r.items || []).some(it => it.item?.toLowerCase().includes(q))
    );
  });

  async function remove(id) {
    if (!confirm('Delete this sample entry?')) return;
    await db.deleteSample(id);
    showToast('Entry deleted.');
    refresh();
  }

  return h('div', null,
    toast,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' } },
      h('div', null,
        h('h2', { className: 'page-title' }, 'Sample Register'),
        h('p', { className: 'page-sub' }, 'Sample items brought in by suppliers, with delivery challan on file.')
      ),
      h('button', { className: 'btn btn-primary', onClick: () => setFormOpen(true) }, '+ Add sample')
    ),

    h('div', { className: 'scope-tabs' },
      h('button', { className: statusFilter === 'all' ? 'active' : '', onClick: () => setStatusFilter('all') }, 'All'),
      h('button', { className: statusFilter === 'with us' ? 'active' : '', onClick: () => setStatusFilter('with us') }, 'With us'),
      h('button', { className: statusFilter === 'returned' ? 'active' : '', onClick: () => setStatusFilter('returned') }, 'Returned')
    ),

    h('div', { className: 'toolbar' },
      h('div', { className: 'search-box' },
        h('span', { className: 'ic' }, '\uD83D\uDD0D'),
        h('input', { placeholder: 'Search supplier, item, department, or challan no…', value: search, onChange: e => setSearch(e.target.value) })
      )
    ),

    loading
      ? h('div', { style: { padding: '40px', textAlign: 'center' } }, h(Spinner, { dark: true }))
      : filtered.length === 0
        ? h(EmptyState, { icon: '\uD83E\uDDEA', title: 'No samples recorded', body: 'Add a sample brought in by a supplier to start tracking it.' })
        : h('div', null,
            h('div', { className: 'panel table-scroll' },
              h('table', { className: 'reg' },
                h('thead', null,
                  h('tr', null,
                    h('th', null, 'Date'), h('th', null, 'Time'), h('th', null, 'Challan No'),
                    h('th', null, 'Supplier'), h('th', null, 'Items'), h('th', null, 'Department'),
                    h('th', null, 'Challan'), h('th', null, 'Status'),
                    statusFilter !== 'with us' && h('th', null, 'Returned'),
                    statusFilter !== 'with us' && h('th', null, 'Days held'),
                    h('th', null, 'Actions')
                  )
                ),
                h('tbody', null,
                  filtered.map(r =>
                    h('tr', { key: r.id },
                      h('td', { className: 'mono' }, r.date),
                      h('td', { className: 'mono' }, r.time || '—'),
                      h('td', { className: 'mono' }, r.challanNo || '—'),
                      h('td', null, r.supplierName),
                      h('td', null,
                        h('button', { className: 'btn-ghost', style: { fontSize: '13px', textDecoration: 'underline', padding: 0 }, onClick: () => setViewingItems(r) },
                          itemsSummary(r.items))
                      ),
                      h('td', null, r.department),
                      h('td', null,
                        r.challanUrl
                          ? h('button', { className: 'icon-btn', title: 'View challan', onClick: () => setViewingChallan({ url: r.challanUrl, label: 'Delivery challan' }) }, '\uD83D\uDC41')
                          : h('span', { style: { color: 'var(--muted)' } }, '—')
                      ),
                      h('td', null,
                        h('span', { className: `status-pill ${r.status === 'returned' ? 'status-returned' : 'status-with-us'}` },
                          r.status === 'returned' ? 'Returned' : 'With us')
                      ),
                      statusFilter !== 'with us' && h('td', { className: 'mono' }, r.returnedAt ? r.returnedAt.slice(0, 10) : '—'),
                      statusFilter !== 'with us' && h('td', { className: 'mono' }, daysHeld(r.date, r.returnedAt)),
                      h('td', null,
                        h('div', { className: 'action-icons' },
                          r.status === 'with us' && h('button', { className: 'btn btn-secondary', style: { padding: '6px 10px', fontSize: '12.5px' }, onClick: () => setReturning(r) }, '\u21A9 Return'),
                          r.returnChallanUrl && h('button', { className: 'icon-btn', title: 'View return challan', onClick: () => setViewingChallan({ url: r.returnChallanUrl, label: 'Return challan' }) }, '\uD83D\uDC41'),
                          isAdmin && h('button', { className: 'icon-btn', onClick: () => setEditing(r) }, '\u270E'),
                          isAdmin && h('button', { className: 'icon-btn danger', onClick: () => remove(r.id) }, '\uD83D\uDDD1')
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
                    h('span', { className: `status-pill ${r.status === 'returned' ? 'status-returned' : 'status-with-us'}` }, r.status === 'returned' ? 'Returned' : 'With us')
                  ),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Items'), h('span', null, itemsSummary(r.items))),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Challan No'), h('span', { className: 'mono' }, r.challanNo || '—')),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Department'), h('span', null, r.department)),
                  h('div', { className: 'rec-card-row' }, h('span', null, 'Date / Time'), h('span', { className: 'mono' }, `${r.date} ${r.time || ''}`)),
                  r.status === 'returned' && h('div', { className: 'rec-card-row' }, h('span', null, 'Returned'), h('span', { className: 'mono' }, `${r.returnedAt ? r.returnedAt.slice(0, 10) : '—'} (${daysHeld(r.date, r.returnedAt)}d)`)),
                  h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' } },
                    h('button', { className: 'btn btn-secondary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setViewingItems(r) }, 'Items'),
                    r.challanUrl && h('button', { className: 'btn btn-secondary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setViewingChallan({ url: r.challanUrl, label: 'Delivery challan' }) }, 'View challan'),
                    r.returnChallanUrl && h('button', { className: 'btn btn-secondary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setViewingChallan({ url: r.returnChallanUrl, label: 'Return challan' }) }, 'View return challan'),
                    r.status === 'with us' && h('button', { className: 'btn btn-primary', style: { fontSize: '12.5px', padding: '6px 10px' }, onClick: () => setReturning(r) }, '\u21A9 Return sample'),
                    isAdmin && h('button', { className: 'icon-btn', onClick: () => setEditing(r) }, '\u270E'),
                    isAdmin && h('button', { className: 'icon-btn danger', onClick: () => remove(r.id) }, '\uD83D\uDDD1')
                  )
                )
              )
            )
          ),

    formOpen && h(SampleForm, {
      departments, units, onClose: () => setFormOpen(false),
      onSaved: () => { setFormOpen(false); showToast('Sample recorded.'); refresh(); },
      onDepartmentAdded: (depts) => setDepartments(depts),
    }),

    editing && h(SampleForm, {
      record: editing, departments, units, onClose: () => setEditing(null),
      onSaved: () => { setEditing(null); showToast('Sample updated.'); refresh(); },
      onDepartmentAdded: (depts) => setDepartments(depts),
    }),

    returning && h(ReturnSampleModal, {
      record: returning, onClose: () => setReturning(null),
      onReturned: () => { setReturning(null); showToast('Sample marked as returned.'); refresh(); },
    }),

    viewingChallan && h(Modal, { title: viewingChallan.label, onClose: () => setViewingChallan(null) },
      h('img', { src: viewingChallan.url, className: 'thumb-preview', style: { maxHeight: '70vh' }, alt: viewingChallan.label })
    ),

    viewingItems && h(Modal, { title: `Items — ${viewingItems.supplierName}`, onClose: () => setViewingItems(null) },
      h('div', { className: 'panel table-scroll' },
        h('table', { className: 'reg' },
          h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', null, 'Qty'), h('th', null, 'UOM'))),
          h('tbody', null,
            (viewingItems.items || []).map(it =>
              h('tr', { key: it.id }, h('td', null, it.item), h('td', { className: 'mono' }, it.qty), h('td', null, it.unit))
            )
          )
        )
      )
    )
  );
}

// ----------------------------------------------------------------------------
// Add / edit sample form — one challan/supplier/date/time/department, with
// multiple item rows (item, qty, UOM) and a button to add more rows.
// ----------------------------------------------------------------------------
function SampleForm({ record, departments, units, onClose, onSaved, onDepartmentAdded }) {
  const [date, setDate] = React.useState(record?.date || new Date().toISOString().slice(0, 10));
  const [time, setTime] = React.useState(record?.time || new Date().toTimeString().slice(0, 5));
  const [challanNo, setChallanNo] = React.useState(record?.challanNo || '');
  const [supplierName, setSupplierName] = React.useState(record?.supplierName || '');
  const [department, setDepartment] = React.useState(record?.department || departments[0] || '');
  const [items, setItems] = React.useState(
    record?.items?.length ? record.items.map(it => ({ ...it })) : [{ id: uid(), item: '', qty: '', unit: units[0] || '' }]
  );
  const [existingChallanUrl, setExistingChallanUrl] = React.useState(record?.challanUrl || null);
  const [newChallanImage, setNewChallanImage] = React.useState(null);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [showAddDept, setShowAddDept] = React.useState(false);
  const [newDeptName, setNewDeptName] = React.useState('');
  const [deptError, setDeptError] = React.useState('');
  const fileInputRef = React.useRef(null);

  function updateItem(id, field, value) {
    setItems(prev => prev.map(it => (it.id === id ? { ...it, [field]: value } : it)));
  }
  function addItemRow() {
    setItems(prev => [...prev, { id: uid(), item: '', qty: '', unit: units[0] || '' }]);
  }
  function removeItemRow(id) {
    setItems(prev => (prev.length > 1 ? prev.filter(it => it.id !== id) : prev));
  }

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

  async function addDepartment() {
    setDeptError('');
    try {
      const updated = await db.addDepartment(newDeptName);
      onDepartmentAdded(updated);
      setDepartment(newDeptName.trim());
      setNewDeptName('');
      setShowAddDept(false);
    } catch (err) {
      setDeptError(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanItems = items
        .filter(it => it.item.trim())
        .map(it => ({ id: it.id, item: it.item, qty: parseFloat(it.qty) || 0, unit: it.unit }));
      const payload = { date, time, challanNo, supplierName, department, items: cleanItems };
      if (newChallanImage) payload.challanImage = newChallanImage;
      if (record) await db.updateSample(record.id, payload);
      else await db.saveSample(payload);
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  if (cameraOpen) {
    return h(Modal, { title: 'Capture delivery challan', onClose: () => setCameraOpen(false) },
      h(CameraCapture, {
        onCancel: () => setCameraOpen(false),
        onCapture: (dataUrl) => { setNewChallanImage(dataUrl); setCameraOpen(false); },
      })
    );
  }

  const previewSrc = newChallanImage || existingChallanUrl;

  return h(Modal, {
    title: record ? 'Edit sample entry' : 'Add sample', onClose, wide: true,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'sample-form', disabled: saving },
        saving ? h(Spinner, null) : 'Save')
    ),
  },
    h('form', { onSubmit: submit, id: 'sample-form' },
      h('div', { className: 'row-2' },
        h('div', { className: 'field' }, h('label', null, 'Date'), h('input', { type: 'date', value: date, onChange: e => setDate(e.target.value), required: true })),
        h('div', { className: 'field' }, h('label', null, 'Time'), h('input', { type: 'time', value: time, onChange: e => setTime(e.target.value), required: true }))
      ),
      h('div', { className: 'row-2' },
        h('div', { className: 'field' }, h('label', null, 'Delivery challan no.'), h('input', { value: challanNo, onChange: e => setChallanNo(e.target.value), required: true })),
        h('div', { className: 'field' }, h('label', null, 'Supplier name'), h('input', { value: supplierName, onChange: e => setSupplierName(e.target.value), required: true }))
      ),

      h('div', { className: 'field' },
        h('label', null, 'Department'),
        showAddDept
          ? h('div', null,
              deptError && h('div', { className: 'login-error' }, deptError),
              h('div', { style: { display: 'flex', gap: '8px' } },
                h('input', { value: newDeptName, onChange: e => setNewDeptName(e.target.value), placeholder: 'New department name', autoFocus: true }),
                h('button', { type: 'button', className: 'btn btn-secondary', onClick: addDepartment }, 'Add'),
                h('button', { type: 'button', className: 'btn-ghost', onClick: () => { setShowAddDept(false); setDeptError(''); } }, 'Cancel')
              )
            )
          : h('div', { style: { display: 'flex', gap: '8px' } },
              h('select', { value: department, onChange: e => setDepartment(e.target.value), style: { flex: 1 } },
                departments.map(d => h('option', { key: d, value: d }, d))
              ),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setShowAddDept(true) }, '+ New')
            )
      ),

      h('div', { className: 'field' },
        h('label', null, 'Items'),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          items.map((it, idx) =>
            h('div', { key: it.id, style: { display: 'grid', gridTemplateColumns: '1fr 90px 110px auto', gap: '8px', alignItems: 'center' } },
              h('input', { placeholder: 'Item name', value: it.item, onChange: e => updateItem(it.id, 'item', e.target.value), required: idx === 0 }),
              h('input', { type: 'number', step: '0.01', placeholder: 'Qty', value: it.qty, onChange: e => updateItem(it.id, 'qty', e.target.value) }),
              h('select', { value: it.unit, onChange: e => updateItem(it.id, 'unit', e.target.value) },
                units.map(u => h('option', { key: u, value: u }, u))
              ),
              h('button', { type: 'button', className: 'icon-btn danger', disabled: items.length === 1, onClick: () => removeItemRow(it.id), title: 'Remove item' }, '\uD83D\uDDD1')
            )
          )
        ),
        h('button', { type: 'button', className: 'btn btn-secondary', style: { marginTop: '8px' }, onClick: addItemRow }, '+ Add item')
      ),

      h('div', { className: 'field' },
        h('label', null, 'Delivery challan photo'),
        previewSrc
          ? h('div', null,
              h('img', { src: previewSrc, className: 'thumb-preview', style: { maxHeight: '180px', marginBottom: '8px' } }),
              h('div', { style: { display: 'flex', gap: '8px' } },
                h('button', { type: 'button', className: 'btn btn-secondary', onClick: clearChallan }, 'Remove')
              )
            )
          : h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setCameraOpen(true) }, '\uD83D\uDCF7 Capture'),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => fileInputRef.current?.click() }, '\u2191 Upload'),
              h('input', { ref: fileInputRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: handleFile })
            )
      )
    )
  );
}

// ----------------------------------------------------------------------------
// Return flow — capture/upload return notes + optional return challan
// ----------------------------------------------------------------------------
function ReturnSampleModal({ record, onClose, onReturned }) {
  const [returnNotes, setReturnNotes] = React.useState('');
  const [returnChallanImage, setReturnChallanImage] = React.useState(null);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const fileInputRef = React.useRef(null);

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setReturnChallanImage(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await db.returnSample(record.id, { returnNotes, returnChallanImage });
      onReturned();
    } finally {
      setSaving(false);
    }
  }

  if (cameraOpen) {
    return h(Modal, { title: 'Capture return challan', onClose: () => setCameraOpen(false) },
      h(CameraCapture, {
        onCancel: () => setCameraOpen(false),
        onCapture: (dataUrl) => { setReturnChallanImage(dataUrl); setCameraOpen(false); },
      })
    );
  }

  return h(Modal, {
    title: `Return sample — ${record.supplierName}`, onClose,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'return-form', disabled: saving },
        saving ? h(Spinner, null) : 'Confirm return')
    ),
  },
    h('p', { style: { fontSize: '13.5px', color: 'var(--muted)', marginTop: 0 } },
      `Returning sample from ${record.supplierName} (${record.department}). Add notes and, if available, a challan for the return.`),
    h('form', { onSubmit: submit, id: 'return-form' },
      h('div', { className: 'field' },
        h('label', null, 'Return notes'),
        h('textarea', { rows: 3, value: returnNotes, onChange: e => setReturnNotes(e.target.value), required: true, placeholder: 'Condition of sample, reason for return, who collected it…' })
      ),
      h('div', { className: 'field' },
        h('label', null, 'Return challan (optional)'),
        returnChallanImage
          ? h('div', null,
              h('img', { src: returnChallanImage, className: 'thumb-preview', style: { maxHeight: '160px', marginBottom: '8px' } }),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setReturnChallanImage(null) }, 'Remove')
            )
          : h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => setCameraOpen(true) }, '\uD83D\uDCF7 Capture'),
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: () => fileInputRef.current?.click() }, '\u2191 Upload'),
              h('input', { ref: fileInputRef, type: 'file', accept: 'image/*', style: { display: 'none' }, onChange: handleFile })
            )
      )
    )
  );
}
