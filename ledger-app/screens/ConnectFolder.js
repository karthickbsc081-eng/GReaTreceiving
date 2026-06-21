import React from 'https://esm.sh/react@18.2.0';
import { storage } from '../db.js';
const h = React.createElement;

// Shown once per browser session before login. Lets the person pick (or
// resume) the folder on their PC where all records will be stored as files.
export function ConnectFolderScreen({ onConnected }) {
  const [status, setStatus] = React.useState('checking'); // checking | needsPick | unsupported | error
  const [error, setError] = React.useState('');
  const [resuming, setResuming] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      if (!storage.isSupported()) {
        setStatus('unsupported');
        return;
      }
      const remembered = await storage.hasRememberedFolder();
      if (remembered) {
        setResuming(true);
        const ok = await storage.tryResume();
        setResuming(false);
        if (ok) {
          onConnected();
          return;
        }
      }
      setStatus('needsPick');
    })();
  }, []);

  async function pickFolder() {
    setError('');
    try {
      await storage.chooseFolder();
      onConnected();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError('Could not access that folder. Please try again.');
      }
    }
  }

  if (status === 'checking' || resuming) {
    return h('div', { className: 'login-wrap' },
      h('div', { className: 'login-card' },
        h('div', { className: 'login-stamp' }, 'L'),
        h('h1', null, 'Ledger'),
        h('p', { className: 'sub' }, resuming ? 'Reconnecting to your records folder…' : 'Starting up…')
      )
    );
  }

  if (status === 'unsupported') {
    return h('div', { className: 'login-wrap' },
      h('div', { className: 'login-card' },
        h('div', { className: 'login-stamp' }, '!'),
        h('h1', null, 'Browser not supported'),
        h('p', { className: 'sub' }, 'Saving directly to a folder on your PC needs Chrome or Edge on desktop.'),
        h('p', { style: { fontSize: '13px', color: 'var(--muted)', textAlign: 'center' } },
          'Please reopen this app in Chrome or Edge to continue.')
      )
    );
  }

  return h('div', { className: 'login-wrap' },
    h('div', { className: 'login-card' },
      h('div', { className: 'login-stamp' }, '\uD83D\uDCC1' ),
      h('h1', null, 'Choose your records folder'),
      h('p', { className: 'sub' }, 'Pick (or create) a folder on your PC. All invoices, registers, and photos will be saved there as real files.'),
      error && h('div', { className: 'login-error' }, error),
      h('button', { className: 'btn btn-primary btn-block', onClick: pickFolder }, 'Choose folder'),
      h('p', { style: { fontSize: '12px', color: 'var(--muted)', textAlign: 'center', marginTop: '16px' } },
        "Next time you open Ledger in this browser, it'll reconnect automatically.")
    )
  );
}
