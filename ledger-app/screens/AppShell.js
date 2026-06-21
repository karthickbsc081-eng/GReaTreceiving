import React from 'https://esm.sh/react@18.2.0';
import { storage } from '../db.js';
import { InvoicesScreen } from './Invoices.js';
import { RejectionScreen } from './Rejection.js';
import { SamplesScreen } from './Samples.js';
import { ReportsScreen } from './Reports.js';
import { UsersScreen } from './Users.js';
const h = React.createElement;

const NAV_ITEMS = [
  { key: 'invoices', label: 'Invoices', icon: '\uD83E\uDDFE' },
  { key: 'rejection', label: 'Rejection Register', icon: '\u26A0\uFE0F' },
  { key: 'samples', label: 'Sample Register', icon: '\uD83E\uDDEA' },
  { key: 'reports', label: 'Reports', icon: '\uD83D\uDCCA' },
];

export function AppShell({ session, onLogout }) {
  const [tab, setTab] = React.useState('invoices');
  const isAdmin = session.role === 'admin';

  const items = isAdmin ? [...NAV_ITEMS, { key: 'users', label: 'Users', icon: '\uD83D\uDC65' }] : NAV_ITEMS;

  function renderScreen() {
    switch (tab) {
      case 'invoices': return h(InvoicesScreen, { session });
      case 'rejection': return h(RejectionScreen, { session });
      case 'samples': return h(SamplesScreen, { session });
      case 'reports': return h(ReportsScreen, { session });
      case 'users': return isAdmin ? h(UsersScreen, { session }) : null;
      default: return null;
    }
  }

  const currentLabel = items.find(i => i.key === tab)?.label || '';

  return h('div', { className: 'app-shell' },
    // Desktop sidebar
    h('aside', { className: 'sidebar' },
      h('div', { className: 'sidebar-brand' },
        h('div', { className: 'stamp-mark' }, 'LEDGER'),
        h('h1', null, 'Ledger'),
        h('p', null, 'Invoices & materials register')
      ),
      h('nav', null,
        items.map(item =>
          h('a', {
            key: item.key, href: '#', className: `nav-item${tab === item.key ? ' active' : ''}`,
            onClick: (e) => { e.preventDefault(); setTab(item.key); },
          },
            h('span', { className: 'ic' }, item.icon),
            item.label
          )
        )
      ),
      h('div', { className: 'sidebar-footer' },
        h('div', { style: { fontSize: '11.5px', color: '#8FA092', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' } },
          h('span', null, '\uD83D\uDCC1'), h('span', null, storage.folderName() || 'Not connected')
        ),
        h('div', { className: 'user-chip' },
          h('span', null, session.name),
          h('span', { className: 'role-tag' }, session.role)
        ),
        h('button', { className: 'logout-btn', onClick: onLogout }, 'Sign out')
      )
    ),

    // Mobile top bar
    h('div', { className: 'mobile-topbar' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
        h('span', { className: 'stamp-mark' }, 'L'),
        h('strong', { style: { fontSize: '15px' } }, currentLabel)
      ),
      h('button', {
        onClick: onLogout, style: { background: 'none', border: 'none', color: 'var(--paper)', fontSize: '13px' },
      }, 'Sign out')
    ),

    h('main', { className: 'main' },
      h('div', { className: 'page' }, renderScreen())
    ),

    // Mobile bottom nav
    h('div', { className: 'bottom-nav' },
      items.map(item =>
        h('button', {
          key: item.key, className: tab === item.key ? 'active' : '', onClick: () => setTab(item.key),
        },
          h('span', { className: 'ic' }, item.icon),
          h('span', null, item.label.split(' ')[0])
        )
      )
    )
  );
}
