# Ledger — Invoice & Materials Register

A single-page app for scanning/uploading invoices, tracking sample deliveries,
and logging rejections. Saves everything as real files in a folder on your
PC — no localStorage, no cloud, nothing lost if you clear browser data.

There is no Received Materials register — that was removed by request.

## Important: browser requirement

Saving to a real folder uses the File System Access API, which currently
only works in Chrome or Edge on desktop (Windows/Mac/Linux). It does not
work in Safari, Firefox, or any mobile browser. If you open the app in an
unsupported browser, it will tell you so on the first screen instead of
silently failing.

## Running it

No build step needed — serve the folder statically:

```bash
python3 -m http.server 8080
# then open http://localhost:8080 in Chrome or Edge
```

Camera features (Scan, challan capture) require HTTPS in real deployments —
localhost is exempt, so testing locally works fine.

## First run

1. Open the app in Chrome or Edge.
2. Choose (or create) a folder on your PC — e.g. Documents/LedgerData.
3. The app remembers that folder for next time in the same browser.
4. Sign in with a demo account, or have an admin add real users.

## Demo logins

- Admin: admin / admin123
- Regular user: staff / staff123

## What's in each section

### Invoices
- Scan opens your camera and auto-extracts supplier, invoice number, and
  total amount. Date and time always default to today/now and stay
  editable — they are never overwritten by what the AI reads off the invoice.
- Upload shows the same details form, pre-filled the same way.
- If the camera can't be reached, the scan screen explains why (no camera
  found / permission blocked / camera in use) and offers an inline Upload
  instead button — no dead end.
- Each saved invoice has a View action to open the actual stored image (or,
  for PDFs, a link to open it in a new tab).
- A date range filter sits at the top, next to the search box.
- Files are named Inv_YYYY_MM_DD_SrNo (e.g. Inv_2026_06_20_001); the
  number resets to 1 each new day.

#### Using a flatbed/sheet-fed document scanner (Canon/Epson/Fujitsu, etc.)

Browsers cannot talk to scanner drivers (TWAIN/WIA) directly — there is no
web API for that, so the in-app "Scan" button only ever uses a camera/webcam,
never a flatbed scanner. To use a real document scanner instead:

1. Scan as usual using your scanner's own software (the one that came with
   it), saving the output as JPG/PNG/PDF into one folder — e.g. a
   "Scans" folder on your desktop.
2. In the Invoices page, click **Connect scanner folder** and pick that same
   folder.
3. Every few seconds, the app checks that folder for new files. Anything it
   finds shows up in a small "Scanner inbox" list with a **+ Add to
   invoices** button.
4. Clicking it runs the same auto-extraction and details form as Scan/Upload,
   then removes the file from the inbox once saved (so it isn't suggested
   twice) and stores it properly under invoices/YYYY-MM-DD/.

This only works while the Ledger tab is open in the browser — it can't
import scans in the background while the browser is closed.

### Sample Register
- One entry per delivery: date, time, delivery challan no., supplier,
  department, plus a photo of the challan (scan or upload).
- Multiple items per entry — each with its own item name, quantity, and
  UOM — with a + Add item button for more rows.
- Departments are admin-managed (see Users page) and selectable from a
  dropdown, with a quick "+ New" shortcut right in the form.
- The Return button captures return notes and an optional return-challan
  photo. Returned entries show the return date, days held, and a
  view action for both the original and return challan photos.

### Rejection Register
- Date, time, supplier, item, quantity, UOM, remarks, and an optional
  challan photo via scan or upload.

### Reports
- Invoice report only (supplier-deliveries report removed, since the
  underlying Received Materials register is gone).
- Pick a from/to date range and press Submit — nothing is shown until
  you do. Once submitted, you can also search within the results and
  download as CSV.

### Users (admin only)
- Add/remove user accounts (admin or regular).
- Departments are managed here too — add or remove the department list
  used throughout the Sample Register.

## What gets saved where

```
users.json
departments.json
invoices/
  2026-06-20/
    index.json
    Inv_2026_06_20_001.jpg
rejections.json
rejections/
  challans/
    <rejectionId>.jpg
samples/
  samples.json
  challans/
    <sampleId>.jpg
    <sampleId>_return.jpg
```

## File structure (app code)

```
index.html
app.js                  - entry point: connect folder -> login -> app
fsEngine.js              - low-level File System Access API wrapper
db.js                    - all data reads/writes go through here
extract.js               - calls Claude's vision API to read invoice fields
components/
  CameraCapture.js        - camera widget with fallback error handling
  UI.js
screens/
  ConnectFolder.js
  Login.js
  AppShell.js
  Invoices.js
  Rejection.js
  Samples.js
  Reports.js
  Users.js                - also manages departments
```

## Connecting a server backend instead, later

Everything funnels through db.js. Swap the body of each method for a
fetch() call to your API, keeping the same name/args/return shape — nothing
in the screens needs to change. You'd also remove the ConnectFolderScreen
step in app.js since a server doesn't need a local folder picked first.

## Notes on specific behaviors

- Daily Sr.No reset: invoice serial numbers are "count of invoices
  already saved today + 1" — naturally restarts at 1 each day.
- Camera auto-connect: Scan requests the rear-facing camera directly,
  skipping any in-app device list. The browser's own permission prompt
  (allow/block camera) can't be bypassed by any website.
- Roles: delete/edit controls and the Users tab only render when
  session.role === 'admin'. This is UI-only — enforce roles server-side too
  if you move to a shared backend.
