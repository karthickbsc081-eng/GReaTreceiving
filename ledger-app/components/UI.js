import React from 'https://esm.sh/react@18.2.0';
const h = React.createElement;

export function Modal({ title, onClose, children, footer, wide }) {
  return h('div', { className: 'modal-overlay', onClick: (e) => { if (e.target === e.currentTarget) onClose(); } },
    h('div', { className: 'modal-card', style: wide ? { maxWidth: '620px' } : undefined },
      h('div', { className: 'modal-head' },
        h('h3', null, title),
        h('button', { className: 'modal-close', onClick: onClose, 'aria-label': 'Close' }, '\u00d7')
      ),
      h('div', { className: 'modal-body' }, children),
      footer && h('div', { className: 'modal-foot' }, footer)
    )
  );
}

export function useToast() {
  const [msg, setMsg] = React.useState(null);
  const show = React.useCallback((text) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 2600);
  }, []);
  const node = msg ? h('div', { className: 'toast' }, msg) : null;
  return [node, show];
}

export function EmptyState({ icon, title, body }) {
  return h('div', { className: 'empty-state' },
    h('span', { className: 'ic' }, icon),
    h('h3', null, title),
    h('p', null, body)
  );
}

export function Spinner({ dark }) {
  return h('span', { className: `spinner${dark ? ' dark' : ''}` });
}
