import React from 'https://esm.sh/react@18.2.0';
import { db } from '../db.js';
const h = React.createElement;

export function LoginScreen({ onLogin }) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await db.login(username, password);
      onLogin(user);
    } catch (err) {
      setError(err.message || 'Could not sign in.');
    } finally {
      setLoading(false);
    }
  }

  return h('div', { className: 'login-wrap' },
    h('div', { className: 'login-card' },
      h('div', { className: 'login-stamp' }, 'L'),
      h('h1', null, 'Ledger'),
      h('p', { className: 'sub' }, 'Sign in to access the records'),
      error && h('div', { className: 'login-error' }, error),
      h('form', { onSubmit: submit },
        h('div', { className: 'field' },
          h('label', { htmlFor: 'username' }, 'Username'),
          h('input', {
            id: 'username', type: 'text', autoFocus: true, autoComplete: 'username',
            value: username, onChange: e => setUsername(e.target.value), required: true,
          })
        ),
        h('div', { className: 'field' },
          h('label', { htmlFor: 'password' }, 'Password'),
          h('input', {
            id: 'password', type: 'password', autoComplete: 'current-password',
            value: password, onChange: e => setPassword(e.target.value), required: true,
          })
        ),
        h('button', { type: 'submit', className: 'btn btn-primary btn-block', disabled: loading },
          loading ? 'Signing in…' : 'Sign in')
      ),
      h('p', { style: { fontSize: '12px', color: 'var(--muted)', textAlign: 'center', marginTop: '18px' } },
        'Demo accounts — admin / admin123 · staff / staff123')
    )
  );
}
