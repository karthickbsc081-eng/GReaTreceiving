// ============================================================================
// DATA LAYER — backed by real files on the user's PC
// ----------------------------------------------------------------------------
// Folder layout inside the chosen root folder:
//
//   users.json
//   departments.json
//   invoices/
//     2026-06-20/
//       index.json
//       Inv_2026_06_20_001.jpg
//   rejections.json
//   rejections/
//     challans/
//       <rejectionId>.jpg
//   samples/
//     samples.json
//     challans/
//       <sampleId>.jpg
//       <sampleId>_return.jpg
//
// An in-memory cache mirrors what's on disk so list/search/filter stays fast;
// every write goes to disk immediately, and the cache is rebuilt from disk on
// connect so nothing is lost if the cache is stale.
//
// >>> TO CONNECT A SERVER BACKEND INSTEAD LATER: <<<
// Swap the body of each exported function for a fetch() call, keeping the
// same name/args/return shape. Search for "BACKEND HOOK" comments.
// ============================================================================

import { fsEngine } from './fsEngine.js';

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
function todayStr() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}
function nowTimeStr() {
  return new Date().toTimeString().slice(0, 5); // HH:MM
}
function pad3(n) { return String(n).padStart(3, '0'); }

const DEFAULT_DEPARTMENTS = ['Production', 'Quality Control', 'R&D', 'Procurement', 'Stores', 'Maintenance', 'Other'];
const DEFAULT_UNITS = ['Nos', 'Kg', 'Litre', 'Box', 'Bag', 'Meter', 'Roll', 'Ton', 'Pack'];

let cache = {
  users: [],
  departments: [],
  invoices: [],   // includes imageUrl (object URL) resolved at load time
  rejections: [], // includes challanUrl resolved at load time
  samples: [],    // includes challanUrl / returnChallanUrl resolved at load time
  loaded: false,
};

// ----------------------------------------------------------------------------
// Connection management — call these from the UI before using anything else
// ----------------------------------------------------------------------------
export const storage = {
  isSupported: fsEngine.isSupported,

  async hasRememberedFolder() {
    return fsEngine.hasRememberedFolder();
  },

  async tryResume() {
    const ok = await fsEngine.tryResume();
    if (ok) await loadAllFromDisk();
    return ok;
  },

  async chooseFolder() {
    await fsEngine.chooseFolder();
    await loadAllFromDisk();
  },

  isConnected() {
    return fsEngine.isConnected();
  },

  folderName() {
    return fsEngine.getFolderName();
  },

  // ---------------- Scanner inbox (separate, optional, watched folder) ----------------

  async hasRememberedInbox() {
    return fsEngine.hasRememberedInbox();
  },

  async tryResumeInbox() {
    return fsEngine.tryResumeInbox();
  },

  async chooseInboxFolder() {
    return fsEngine.chooseInboxFolder();
  },

  isInboxConnected() {
    return fsEngine.isInboxConnected();
  },

  inboxFolderName() {
    return fsEngine.getInboxFolderName();
  },

  async disconnectInbox() {
    return fsEngine.disconnectInbox();
  },

  async listInboxFiles() {
    return fsEngine.listInboxFiles();
  },

  // Reads an inbox file and returns it as a data URL (for the extraction +
  // save flow, which both expect data URLs, same as camera/upload do).
  async readInboxFileAsDataUrl(name) {
    const file = await fsEngine.readInboxFile(name);
    if (!file) return null;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  },

  async clearInboxFile(name) {
    return fsEngine.deleteInboxFile(name);
  },
};

async function loadAllFromDisk() {
  cache.users = await fsEngine.readJson([], 'users.json', []);
  cache.departments = await fsEngine.readJson([], 'departments.json', []);

  const rejectionRecords = await fsEngine.readJson([], 'rejections.json', []);
  const rejectionsWithImages = [];
  for (const rec of rejectionRecords) {
    const challanUrl = rec.challanFileName
      ? await fsEngine.readImageAsUrl(['rejections', 'challans'], rec.challanFileName)
      : null;
    rejectionsWithImages.push({ ...rec, challanUrl });
  }
  cache.rejections = rejectionsWithImages;

  // Invoices live one dateFolder per directory under invoices/
  const invoiceDirs = await fsEngine.listSubdirs(['invoices']);
  const allInvoices = [];
  for (const dateFolder of invoiceDirs) {
    const dayRecords = await fsEngine.readJson(['invoices', dateFolder], 'index.json', []);
    for (const rec of dayRecords) {
      const imageUrl = await fsEngine.readImageAsUrl(['invoices', dateFolder], rec.imageFileName);
      allInvoices.push({ ...rec, imageUrl });
    }
  }
  cache.invoices = allInvoices;

  // Samples
  const sampleRecords = await fsEngine.readJson(['samples'], 'samples.json', []);
  const samplesWithImages = [];
  for (const rec of sampleRecords) {
    const challanUrl = rec.challanFileName
      ? await fsEngine.readImageAsUrl(['samples', 'challans'], rec.challanFileName)
      : null;
    const returnChallanUrl = rec.returnChallanFileName
      ? await fsEngine.readImageAsUrl(['samples', 'challans'], rec.returnChallanFileName)
      : null;
    samplesWithImages.push({ ...rec, challanUrl, returnChallanUrl });
  }
  cache.samples = samplesWithImages;

  cache.loaded = true;
}

async function persistUsers() {
  await fsEngine.writeJson([], 'users.json', cache.users);
}
async function persistDepartments() {
  await fsEngine.writeJson([], 'departments.json', cache.departments);
}
async function persistRejections() {
  const plain = cache.rejections.map(({ challanUrl, ...rest }) => rest);
  await fsEngine.writeJson([], 'rejections.json', plain);
}
async function persistInvoiceDay(dateFolder) {
  const dayRecords = cache.invoices
    .filter(i => i.dateFolder === dateFolder)
    .map(({ imageUrl, ...rest }) => rest); // strip the runtime-only object URL before saving
  await fsEngine.writeJson(['invoices', dateFolder], 'index.json', dayRecords);
}
async function persistSamples() {
  const plain = cache.samples.map(({ challanUrl, returnChallanUrl, ...rest }) => rest);
  await fsEngine.writeJson(['samples'], 'samples.json', plain);
}

// ----------------------------------------------------------------------------
// PUBLIC DATA API
// ----------------------------------------------------------------------------
export const db = {

  // ---------------- AUTH ----------------

  // BACKEND HOOK: replace with POST /api/login
  async login(username, password) {
    const user = cache.users.find(
      u => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
    );
    if (!user) throw new Error('Incorrect username or password.');
    const { password: _pw, ...safe } = user;
    return safe;
  },

  async listUsers() {
    return cache.users.map(({ password, ...u }) => u);
  },

  async createUser({ name, username, password, role }) {
    if (cache.users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      throw new Error('That username is already taken.');
    }
    const user = { id: uid(), name, username, password, role };
    cache.users.push(user);
    await persistUsers();
    const { password: _pw, ...safe } = user;
    return safe;
  },

  async deleteUser(id) {
    cache.users = cache.users.filter(u => u.id !== id);
    await persistUsers();
  },

  // ---------------- DEPARTMENTS (admin-managed) ----------------

  async listDepartments() {
    return [...cache.departments];
  },

  async addDepartment(name) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Department name cannot be empty.');
    if (cache.departments.some(d => d.toLowerCase() === trimmed.toLowerCase())) {
      throw new Error('That department already exists.');
    }
    cache.departments.push(trimmed);
    await persistDepartments();
    return [...cache.departments];
  },

  async deleteDepartment(name) {
    cache.departments = cache.departments.filter(d => d !== name);
    await persistDepartments();
    return [...cache.departments];
  },

  // ---------------- UNITS OF MEASURE ----------------
  // Kept static for now (not requested as admin-editable) but centralized
  // here so every screen using UOM stays consistent.
  listUnits() {
    return [...DEFAULT_UNITS];
  },

  // ---------------- INVOICES ----------------

  async listInvoices() {
    return [...cache.invoices].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  },

  async nextSrNoForDate(dateFolder) {
    const count = cache.invoices.filter(i => i.dateFolder === dateFolder).length;
    return count + 1;
  },

  // Saves the JSON record AND the actual image/PDF file into invoices/<date>/
  async saveInvoice({ supplierName, invoiceNo, invoiceDate, invoiceTime, totalAmount, imageDataUrl, uploadedBy, method }) {
    const dateFolder = todayStr();
    const srNo = await db.nextSrNoForDate(dateFolder);
    const fileName = `Inv_${dateFolder.replace(/-/g, '_')}_${pad3(srNo)}`;
    const ext = imageDataUrl.startsWith('data:application/pdf') ? 'pdf' : 'jpg';
    const imageFileName = `${fileName}.${ext}`;

    await fsEngine.writeImageFromDataUrl(['invoices', dateFolder], imageFileName, imageDataUrl);

    const record = {
      id: uid(),
      srNo,
      dateFolder,
      supplierName,
      invoiceNo,
      invoiceDate,
      invoiceTime: invoiceTime || nowTimeStr(),
      totalAmount,
      fileName,
      imageFileName,
      isPdf: ext === 'pdf',
      uploadedBy,
      uploadedAt: new Date().toISOString(),
      method,
    };
    cache.invoices.push(record);
    await persistInvoiceDay(dateFolder);

    const imageUrl = await fsEngine.readImageAsUrl(['invoices', dateFolder], imageFileName);
    const full = { ...record, imageUrl };
    cache.invoices = cache.invoices.map(i => (i.id === record.id ? full : i));
    return full;
  },

  async updateInvoice(id, updates) {
    const idx = cache.invoices.findIndex(i => i.id === id);
    if (idx === -1) throw new Error('Invoice not found.');
    cache.invoices[idx] = { ...cache.invoices[idx], ...updates };
    await persistInvoiceDay(cache.invoices[idx].dateFolder);
    return cache.invoices[idx];
  },

  async deleteInvoice(id) {
    const rec = cache.invoices.find(i => i.id === id);
    if (!rec) return;
    cache.invoices = cache.invoices.filter(i => i.id !== id);
    await persistInvoiceDay(rec.dateFolder);
    await fsEngine.deleteFile(['invoices', rec.dateFolder], rec.imageFileName);
  },

  // ---------------- REJECTION REGISTER ----------------

  async listRejections() {
    return [...cache.rejections].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  },

  async saveRejection({ challanImage, ...entry }) {
    const id = uid();
    let challanFileName = null;
    if (challanImage) {
      challanFileName = `${id}.jpg`;
      await fsEngine.writeImageFromDataUrl(['rejections', 'challans'], challanFileName, challanImage);
    }
    const record = { id, challanFileName, ...entry };
    cache.rejections.push(record);
    await persistRejections();

    const challanUrl = challanFileName
      ? await fsEngine.readImageAsUrl(['rejections', 'challans'], challanFileName)
      : null;
    const full = { ...record, challanUrl };
    cache.rejections = cache.rejections.map(r => (r.id === id ? full : r));
    return full;
  },

  async updateRejection(id, { challanImage, ...updates }) {
    const idx = cache.rejections.findIndex(r => r.id === id);
    if (idx === -1) throw new Error('Record not found.');

    let challanFileName = cache.rejections[idx].challanFileName;
    let challanUrl = cache.rejections[idx].challanUrl;
    if (challanImage) {
      challanFileName = `${id}.jpg`;
      await fsEngine.writeImageFromDataUrl(['rejections', 'challans'], challanFileName, challanImage);
      challanUrl = await fsEngine.readImageAsUrl(['rejections', 'challans'], challanFileName);
    }

    cache.rejections[idx] = { ...cache.rejections[idx], ...updates, challanFileName, challanUrl };
    await persistRejections();
    return cache.rejections[idx];
  },

  async deleteRejection(id) {
    const rec = cache.rejections.find(r => r.id === id);
    if (!rec) return;
    cache.rejections = cache.rejections.filter(r => r.id !== id);
    await persistRejections();
    if (rec.challanFileName) await fsEngine.deleteFile(['rejections', 'challans'], rec.challanFileName);
  },

  // ---------------- SAMPLE REGISTER ----------------
  // A sample entry now holds MULTIPLE item rows under one challan/supplier.

  async listSamples() {
    return [...cache.samples].sort((a, b) => b.date.localeCompare(a.date));
  },

  async saveSample({ challanImage, items, ...entry }) {
    const id = uid();
    let challanFileName = null;
    if (challanImage) {
      challanFileName = `${id}.jpg`;
      await fsEngine.writeImageFromDataUrl(['samples', 'challans'], challanFileName, challanImage);
    }
    const record = {
      id,
      status: 'with us',
      returnNotes: '',
      returnedAt: null,
      challanFileName,
      items: (items || []).map(it => ({ id: uid(), ...it })),
      ...entry,
    };
    cache.samples.push(record);
    await persistSamples();

    const challanUrl = challanFileName
      ? await fsEngine.readImageAsUrl(['samples', 'challans'], challanFileName)
      : null;
    const full = { ...record, challanUrl };
    cache.samples = cache.samples.map(s => (s.id === id ? full : s));
    return full;
  },

  async returnSample(id, { returnNotes, returnChallanImage }) {
    const idx = cache.samples.findIndex(s => s.id === id);
    if (idx === -1) throw new Error('Sample not found.');

    let returnChallanFileName = cache.samples[idx].returnChallanFileName || null;
    if (returnChallanImage) {
      returnChallanFileName = `${id}_return.jpg`;
      await fsEngine.writeImageFromDataUrl(['samples', 'challans'], returnChallanFileName, returnChallanImage);
    }

    cache.samples[idx] = {
      ...cache.samples[idx],
      status: 'returned',
      returnNotes,
      returnChallanFileName,
      returnedAt: new Date().toISOString(),
    };
    await persistSamples();

    const returnChallanUrl = returnChallanFileName
      ? await fsEngine.readImageAsUrl(['samples', 'challans'], returnChallanFileName)
      : null;
    cache.samples[idx] = { ...cache.samples[idx], returnChallanUrl };
    return cache.samples[idx];
  },

  async updateSample(id, { challanImage, items, ...updates }) {
    const idx = cache.samples.findIndex(s => s.id === id);
    if (idx === -1) throw new Error('Record not found.');

    let challanFileName = cache.samples[idx].challanFileName;
    let challanUrl = cache.samples[idx].challanUrl;
    if (challanImage) {
      challanFileName = `${id}.jpg`;
      await fsEngine.writeImageFromDataUrl(['samples', 'challans'], challanFileName, challanImage);
      challanUrl = await fsEngine.readImageAsUrl(['samples', 'challans'], challanFileName);
    }

    const nextItems = items ? items.map(it => ({ id: it.id || uid(), ...it })) : cache.samples[idx].items;

    cache.samples[idx] = { ...cache.samples[idx], ...updates, items: nextItems, challanFileName, challanUrl };
    await persistSamples();
    return cache.samples[idx];
  },

  async deleteSample(id) {
    const rec = cache.samples.find(s => s.id === id);
    if (!rec) return;
    cache.samples = cache.samples.filter(s => s.id !== id);
    await persistSamples();
    if (rec.challanFileName) await fsEngine.deleteFile(['samples', 'challans'], rec.challanFileName);
    if (rec.returnChallanFileName) await fsEngine.deleteFile(['samples', 'challans'], rec.returnChallanFileName);
  },
};

// ----------------------------------------------------------------------------
// Seed initial admin/staff users + default departments on first-ever connect.
// Safe to call repeatedly — only seeds whichever pieces are still empty.
// ----------------------------------------------------------------------------
export async function seedDemoDataIfEmpty() {
  if (cache.users.length === 0) {
    cache.users.push(
      { id: uid(), name: 'Admin', username: 'admin', password: 'admin123', role: 'admin' },
      { id: uid(), name: 'Store Staff', username: 'staff', password: 'staff123', role: 'user' },
    );
    await persistUsers();
  }
  if (cache.departments.length === 0) {
    cache.departments.push(...DEFAULT_DEPARTMENTS);
    await persistDepartments();
  }
}

export { todayStr, nowTimeStr, pad3, uid };
