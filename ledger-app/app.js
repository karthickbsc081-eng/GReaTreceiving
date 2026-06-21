// ============================================================================
// LEDGER — Invoice & Materials Register
// Single-file React app (no build step). Uses React + ReactDOM from esm.sh CDN.
// ============================================================================
import React from 'https://esm.sh/react@18.2.0';
import { createRoot } from 'https://esm.sh/react-dom@18.2.0/client';
import { seedDemoDataIfEmpty } from './db.js';
import { ConnectFolderScreen } from './screens/ConnectFolder.js';
import { LoginScreen } from './screens/Login.js';
import { AppShell } from './screens/AppShell.js';

const h = React.createElement;

// Load fonts
const link1 = document.createElement('link');
link1.rel = 'stylesheet';
link1.href = 'https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap';
document.head.appendChild(link1);

function Root() {
  const [folderConnected, setFolderConnected] = React.useState(false);
  const [session, setSession] = React.useState(() => {
    try {
      const raw = sessionStorage.getItem('ledger_session');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });

  async function handleConnected() {
    await seedDemoDataIfEmpty();
    setFolderConnected(true);
  }

  function handleLogin(user) {
    setSession(user);
    sessionStorage.setItem('ledger_session', JSON.stringify(user));
  }
  function handleLogout() {
    setSession(null);
    sessionStorage.removeItem('ledger_session');
  }

  if (!folderConnected) {
    return h(ConnectFolderScreen, { onConnected: handleConnected });
  }
  if (!session) {
    return h(LoginScreen, { onLogin: handleLogin });
  }
  return h(AppShell, { session, onLogout: handleLogout });
}

const root = createRoot(document.getElementById('root'));
root.render(h(Root));
