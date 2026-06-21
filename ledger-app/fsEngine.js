// ============================================================================
// FILESYSTEM ENGINE
// ----------------------------------------------------------------------------
// Wraps the browser's File System Access API (Chrome/Edge on desktop) so the
// app can read and write real files inside a folder the user picks once,
// instead of using localStorage or auto-downloading files.
//
// The folder handle itself can't be persisted across browser restarts as a
// plain value, but the BROWSER can remember the permission grant for a handle
// we store in IndexedDB — so once the person picks the folder and allows
// access, reopening the app only asks them to click "Resume" (one click,
// no re-picking), as long as they're on the same browser profile/device.
// ============================================================================

const IDB_NAME = 'ledger-fs';
const IDB_STORE = 'handles';
const HANDLE_KEY = 'rootFolder';
const INBOX_HANDLE_KEY = 'scannerInboxFolder';

function isSupported() {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const dbConn = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = dbConn.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const dbConn = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = dbConn.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

let rootHandle = null;
let inboxHandle = null;

export const fsEngine = {
  isSupported,

  // Has a folder ever been chosen and remembered?
  async hasRememberedFolder() {
    const handle = await idbGet(HANDLE_KEY);
    return !!handle;
  },

  // Try to resume access to the previously chosen folder without a picker.
  // Returns true if successful (permission still granted), false otherwise.
  async tryResume() {
    const handle = await idbGet(HANDLE_KEY);
    if (!handle) return false;
    try {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        rootHandle = handle;
        return true;
      }
      if (perm === 'prompt') {
        const req = await handle.requestPermission({ mode: 'readwrite' });
        if (req === 'granted') {
          rootHandle = handle;
          return true;
        }
      }
    } catch {
      // handle may be stale (folder moved/deleted) — fall through
    }
    return false;
  },

  // Open the native folder picker, remember the choice for next time.
  async chooseFolder() {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    rootHandle = handle;
    await idbSet(HANDLE_KEY, handle);
    return handle;
  },

  isConnected() {
    return !!rootHandle;
  },

  getFolderName() {
    return rootHandle?.name || null;
  },

  // --------------------------------------------------------------------------
  // Scanner inbox: a SEPARATE folder (wherever the scanner software saves
  // scans) that the app watches for new files. Independent from the main
  // records root, since most scanner software defaults to a fixed location
  // (e.g. Documents/Scans) rather than wherever Ledger's own data lives.
  // --------------------------------------------------------------------------

  async hasRememberedInbox() {
    const handle = await idbGet(INBOX_HANDLE_KEY);
    return !!handle;
  },

  async tryResumeInbox() {
    const handle = await idbGet(INBOX_HANDLE_KEY);
    if (!handle) return false;
    try {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') { inboxHandle = handle; return true; }
      if (perm === 'prompt') {
        const req = await handle.requestPermission({ mode: 'readwrite' });
        if (req === 'granted') { inboxHandle = handle; return true; }
      }
    } catch {}
    return false;
  },

  async chooseInboxFolder() {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    inboxHandle = handle;
    await idbSet(INBOX_HANDLE_KEY, handle);
    return handle;
  },

  isInboxConnected() {
    return !!inboxHandle;
  },

  getInboxFolderName() {
    return inboxHandle?.name || null;
  },

  async disconnectInbox() {
    inboxHandle = null;
    await idbSet(INBOX_HANDLE_KEY, null);
  },

  // Lists scannable files (images + PDFs) currently sitting in the inbox,
  // along with their lastModified time so the UI can show newest first.
  async listInboxFiles() {
    if (!inboxHandle) return [];
    const out = [];
    try {
      for await (const [name, handle] of inboxHandle.entries()) {
        if (handle.kind !== 'file') continue;
        if (!/\.(jpe?g|png|pdf|webp)$/i.test(name)) continue;
        const file = await handle.getFile();
        out.push({ name, lastModified: file.lastModified, size: file.size });
      }
    } catch {}
    return out.sort((a, b) => b.lastModified - a.lastModified);
  },

  // Reads one inbox file as a real File object (so callers can branch on
  // .type for image vs PDF handling).
  async readInboxFile(name) {
    if (!inboxHandle) return null;
    try {
      const handle = await inboxHandle.getFileHandle(name, { create: false });
      return await handle.getFile();
    } catch {
      return null;
    }
  },

  // Removes a file from the inbox once it's been imported into Ledger, so
  // it doesn't get re-suggested next time the folder is checked.
  async deleteInboxFile(name) {
    if (!inboxHandle) return;
    try {
      await inboxHandle.removeEntry(name);
    } catch {}
  },

  // --------------------------------------------------------------------------
  // Low-level helpers: get-or-create nested directory, read/write text + blobs
  // --------------------------------------------------------------------------

  async getDir(pathParts, { create = true } = {}) {
    let dir = rootHandle;
    for (const part of pathParts) {
      dir = await dir.getDirectoryHandle(part, { create });
    }
    return dir;
  },

  async writeJson(pathParts, fileName, data) {
    const dir = await this.getDir(pathParts, { create: true });
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(data, null, 2));
    await writable.close();
  },

  async readJson(pathParts, fileName, fallback) {
    try {
      const dir = await this.getDir(pathParts, { create: false });
      const fileHandle = await dir.getFileHandle(fileName, { create: false });
      const file = await fileHandle.getFile();
      const text = await file.text();
      return JSON.parse(text);
    } catch {
      return fallback;
    }
  },

  // Writes a data URL (e.g. "data:image/jpeg;base64,...") as a real binary file
  async writeImageFromDataUrl(pathParts, fileName, dataUrl) {
    const dir = await this.getDir(pathParts, { create: true });
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    const blob = await (await fetch(dataUrl)).blob();
    await writable.write(blob);
    await writable.close();
  },

  // Reads an image file back out as an object URL for <img src="...">
  async readImageAsUrl(pathParts, fileName) {
    try {
      const dir = await this.getDir(pathParts, { create: false });
      const fileHandle = await dir.getFileHandle(fileName, { create: false });
      const file = await fileHandle.getFile();
      return URL.createObjectURL(file);
    } catch {
      return null;
    }
  },

  async deleteFile(pathParts, fileName) {
    try {
      const dir = await this.getDir(pathParts, { create: false });
      await dir.removeEntry(fileName);
    } catch {}
  },

  async listSubdirs(pathParts) {
    try {
      const dir = await this.getDir(pathParts, { create: false });
      const names = [];
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'directory') names.push(name);
      }
      return names;
    } catch {
      return [];
    }
  },
};
