import React from 'https://esm.sh/react@18.2.0';
import { db } from '../db.js';
import { Modal, useToast, EmptyState, Spinner } from '../components/UI.js';
const h = React.createElement;

export function UsersScreen({ session }) {
  const [users, setUsers] = React.useState([]);
  const [departments, setDepartments] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [formOpen, setFormOpen] = React.useState(false);
  const [newDeptName, setNewDeptName] = React.useState('');
  const [deptError, setDeptError] = React.useState('');
  const [toast, showToast] = useToast();

  async function refresh() {
    setLoading(true);
    const [u, d] = await Promise.all([db.listUsers(), db.listDepartments()]);
    setUsers(u);
    setDepartments(d);
    setLoading(false);
  }
  React.useEffect(() => { refresh(); }, []);

  async function remove(id) {
    if (id === session.id) { showToast("You can't remove your own account."); return; }
    if (!confirm('Remove this user?')) return;
    await db.deleteUser(id);
    showToast('User removed.');
    refresh();
  }

  async function addDepartment(e) {
    e.preventDefault();
    setDeptError('');
    try {
      const updated = await db.addDepartment(newDeptName);
      setDepartments(updated);
      setNewDeptName('');
      showToast('Department added.');
    } catch (err) {
      setDeptError(err.message);
    }
  }

  async function removeDepartment(name) {
    if (!confirm(`Remove the "${name}" department?`)) return;
    const updated = await db.deleteDepartment(name);
    setDepartments(updated);
    showToast('Department removed.');
  }

  return h('div', null,
    toast,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' } },
      h('div', null,
        h('h2', { className: 'page-title' }, 'Users'),
        h('p', { className: 'page-sub' }, 'Admins see delete/edit controls everywhere — regular users only add records.')
      ),
      h('button', { className: 'btn btn-primary', onClick: () => setFormOpen(true) }, '+ Add user')
    ),
    loading
      ? h('div', { style: { padding: '40px', textAlign: 'center' } }, h(Spinner, { dark: true }))
      : users.length === 0
        ? h(EmptyState, { icon: '\uD83D\uDC65', title: 'No users yet', body: 'Add the people who should have access to the records.' })
        : h('div', { className: 'panel table-scroll' },
            h('table', { className: 'reg' },
              h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'Username'), h('th', null, 'Role'), h('th', null, 'Actions'))),
              h('tbody', null,
                users.map(u =>
                  h('tr', { key: u.id },
                    h('td', null, u.name),
                    h('td', { className: 'mono' }, u.username),
                    h('td', null, h('span', { className: 'role-tag', style: { background: u.role === 'admin' ? 'var(--stamp)' : 'var(--muted)' } }, u.role)),
                    h('td', null,
                      h('button', { className: 'icon-btn danger', onClick: () => remove(u.id) }, '\uD83D\uDDD1')
                    )
                  )
                )
              )
            )
          ),

    h('div', { style: { marginTop: '36px' } },
      h('h2', { className: 'page-title', style: { fontSize: '20px' } }, 'Departments'),
      h('p', { className: 'page-sub' }, 'Used when recording samples — add or remove the departments your team logs against.'),
      h('form', { onSubmit: addDepartment, style: { display: 'flex', gap: '8px', marginBottom: '14px', maxWidth: '420px' } },
        h('input', { value: newDeptName, onChange: e => setNewDeptName(e.target.value), placeholder: 'New department name' }),
        h('button', { type: 'submit', className: 'btn btn-secondary' }, '+ Add')
      ),
      deptError && h('div', { className: 'login-error', style: { maxWidth: '420px' } }, deptError),
      departments.length === 0
        ? h('p', { style: { fontSize: '13.5px', color: 'var(--muted)' } }, 'No departments yet.')
        : h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
            departments.map(d =>
              h('span', { key: d, className: 'stamp-badge', style: { display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 6px 5px 10px' } },
                d,
                h('button', {
                  onClick: () => removeDepartment(d), title: `Remove ${d}`,
                  style: { background: 'none', border: 'none', color: 'var(--alert)', cursor: 'pointer', fontSize: '13px', lineHeight: 1, padding: '0 2px' },
                }, '\u00d7')
              )
            )
          )
    ),

    formOpen && h(UserForm, {
      onClose: () => setFormOpen(false),
      onSaved: () => { setFormOpen(false); showToast('User added.'); refresh(); },
    })
  );
}

function UserForm({ onClose, onSaved }) {
  const [name, setName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [role, setRole] = React.useState('user');
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await db.createUser({ name, username, password, role });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return h(Modal, {
    title: 'Add user', onClose,
    footer: h(React.Fragment, null,
      h('button', { className: 'btn btn-secondary', onClick: onClose }, 'Cancel'),
      h('button', { className: 'btn btn-primary', type: 'submit', form: 'user-form', disabled: saving },
        saving ? h(Spinner, null) : 'Add user')
    ),
  },
    error && h('div', { className: 'login-error' }, error),
    h('form', { onSubmit: submit, id: 'user-form' },
      h('div', { className: 'field' }, h('label', null, 'Full name'), h('input', { value: name, onChange: e => setName(e.target.value), required: true })),
      h('div', { className: 'field' }, h('label', null, 'Username'), h('input', { value: username, onChange: e => setUsername(e.target.value), required: true })),
      h('div', { className: 'field' }, h('label', null, 'Password'), h('input', { type: 'password', value: password, onChange: e => setPassword(e.target.value), required: true })),
      h('div', { className: 'field' },
        h('label', null, 'Role'),
        h('select', { value: role, onChange: e => setRole(e.target.value) },
          h('option', { value: 'user' }, 'Regular user'),
          h('option', { value: 'admin' }, 'Admin')
        )
      )
    )
  );
}
