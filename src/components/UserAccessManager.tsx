import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldCheck, UserRound, X } from 'lucide-react';
import type { Shop, WorkspaceTab } from '../types/pos';

interface ShopAccount {
  id: string;
  username: string;
  displayName: string;
  role: AccountRole;
  allowedTabs: WorkspaceTab[];
  status: 'active' | 'disabled';
}
type AccountRole = 'manager' | 'cashier' | 'inventory' | 'accountant';

const MENU_OPTIONS: { id: WorkspaceTab; label: string }[] = [
  { id: 'dashboard', label: 'Smart Dashboard' },
  { id: 'pos', label: 'POS Terminal' },
  { id: 'sr-orders', label: 'SR Field Orders' },
  { id: 'ledger', label: 'Due / Baki Ledger' },
  { id: 'inventory', label: 'Products & Stock' },
  { id: 'sales', label: 'Sales & Receipts' },
  { id: 'shifts', label: 'Cash Register Shifts' },
  { id: 'customers', label: 'Customers & Retailers' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'purchases', label: 'Purchase Orders' },
  { id: 'barcodes', label: 'Barcode & Shelf Stickers' },
  { id: 'expenses', label: 'Expenses & Cashbook' },
  { id: 'loans', label: 'Loans' },
  { id: 'staff', label: 'Staff & Field SRs' },
  { id: 'analytics', label: 'Reports' },
];
const ROLE_LABELS: Record<AccountRole, string> = {
  manager: 'Manager', cashier: 'Cashier', inventory: 'Inventory', accountant: 'Accountant',
};
const ROLE_DEFAULTS: Record<AccountRole, WorkspaceTab[]> = {
  manager: MENU_OPTIONS.map((option) => option.id),
  cashier: ['dashboard', 'pos', 'sales', 'customers', 'shifts'],
  inventory: ['dashboard', 'inventory', 'barcodes', 'purchases', 'suppliers'],
  accountant: ['dashboard', 'sales', 'analytics', 'expenses', 'loans', 'ledger', 'customers', 'shifts'],
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result as T;
}

interface UserAccessManagerProps { shop: Shop; isDemo?: boolean; }

export const UserAccessManager: React.FC<UserAccessManagerProps> = ({ shop, isDemo = false }) => {
  const [accounts, setAccounts] = useState<ShopAccount[]>([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('cashier');
  const [allowedTabs, setAllowedTabs] = useState<WorkspaceTab[]>(ROLE_DEFAULTS.cashier);
  const [editingId, setEditingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAccounts = useCallback(async () => {
    if (isDemo) return;
    setLoading(true);
    try {
      const rows = await api<ShopAccount[]>(`/api/shop-users?shopId=${encodeURIComponent(shop.id)}`);
      setAccounts(rows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load user accounts.');
    } finally { setLoading(false); }
  }, [isDemo, shop.id]);

  useEffect(() => { void loadAccounts(); }, [loadAccounts]);

  const resetForm = () => {
    setName(''); setUsername(''); setPassword(''); setRole('cashier');
    setAllowedTabs(ROLE_DEFAULTS.cashier); setEditingId('');
  };

  const editAccount = (account: ShopAccount) => {
    setEditingId(account.id); setName(account.displayName); setUsername(account.username);
    setRole(account.role); setAllowedTabs(account.allowedTabs); setPassword(''); setError(''); setNotice('');
    document.getElementById('shop-user-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || isDemo) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = { shopId: shop.id, displayName: name.trim(), username: username.trim().toLowerCase(), password, role, allowedTabs, status: 'active' };
      if (editingId) {
        await api(`/api/shop-users/${encodeURIComponent(editingId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setNotice('User access updated.');
      } else {
        await api('/api/shop-users', { method: 'POST', body: JSON.stringify(payload) });
        setNotice('User account created. Share the user ID and password securely.');
      }
      resetForm(); await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the account.');
    } finally { setBusy(false); }
  };

  const toggleStatus = async (account: ShopAccount) => {
    setBusy(true); setError('');
    try {
      await api(`/api/shop-users/${encodeURIComponent(account.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ shopId: shop.id, displayName: account.displayName, role: account.role, allowedTabs: account.allowedTabs, status: account.status === 'active' ? 'disabled' : 'active' }),
      });
      await loadAccounts();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update account status.'); }
    finally { setBusy(false); }
  };

  const setRoleAndDefaults = (nextRole: AccountRole) => { setRole(nextRole); setAllowedTabs(ROLE_DEFAULTS[nextRole]); };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5" /></div>
        <div><h2 className="font-display text-base font-bold text-slate-900">User IDs &amp; Menu Access</h2><p className="text-xs text-slate-500 mt-1">Create staff sign-in accounts and choose which workspace menus each account can open.</p></div>
      </div>
      {isDemo ? <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">User accounts need a signed-in cloud shop owner. Local demo data is not connected to the server account database.</p> : <>
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Shop users {loading && <span className="text-xs font-normal text-slate-400">Loading…</span>}</h3>
          {accounts.length === 0 && !loading ? <p className="text-xs text-slate-500">No user accounts have been added yet.</p> : accounts.map((account) => (
            <div key={account.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3"><div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center"><UserRound className="w-4 h-4" /></div><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{account.displayName} <span className="font-normal text-slate-500">· {ROLE_LABELS[account.role]}</span></p><p className="truncate font-mono text-xs text-slate-500">ID: {account.username} · {account.allowedTabs.length} menus · {account.status}</p></div></div>
              <div className="flex gap-2"><button type="button" onClick={() => editAccount(account)} className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"><Pencil className="h-3.5 w-3.5" />Access</button><button type="button" disabled={busy} onClick={() => void toggleStatus(account)} className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 disabled:opacity-50">{account.status === 'active' ? 'Disable' : 'Enable'}</button></div>
            </div>
          ))}
        </div>
        <form id="shop-user-form" onSubmit={(event) => void submit(event)} className="space-y-4 rounded-xl border border-blue-100 bg-blue-50/40 p-4">
          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-slate-900">{editingId ? 'Edit user access' : 'Add a new user'}</h3>{editingId && <button type="button" onClick={resetForm} aria-label="Cancel edit" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white"><X className="h-4 w-4" /></button>}</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-700">Full name<input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Staff member name" className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" /></label>
            <label className="text-xs font-semibold text-slate-700">User ID<input required minLength={3} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,63}" disabled={Boolean(editingId)} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. cashier01" autoComplete="username" className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal disabled:bg-slate-100" /></label>
            <label className="text-xs font-semibold text-slate-700">{editingId ? 'New password (optional)' : 'Password'}<span className="relative mt-1.5 block"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input required={!editingId} minLength={8} maxLength={72} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={editingId ? 'Leave blank to keep current password' : 'At least 8 characters'} className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm font-normal" /></span></label>
            <label className="text-xs font-semibold text-slate-700">Role<select value={role} onChange={(e) => setRoleAndDefaults(e.target.value as AccountRole)} className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{Object.entries(ROLE_LABELS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          </div>
          <div><p className="mb-2 text-xs font-semibold text-slate-700">Allowed menus</p><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{MENU_OPTIONS.map((item) => <label key={item.id} className="flex min-h-[36px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"><input type="checkbox" checked={allowedTabs.includes(item.id)} onChange={(e) => setAllowedTabs((current) => e.target.checked ? [...current, item.id] : current.filter((tab) => tab !== item.id))} />{item.label}</label>)}</div></div>
          {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}{notice && <p role="status" className="text-xs font-medium text-emerald-700">{notice}</p>}
          <button type="submit" disabled={busy || allowedTabs.length === 0} className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Plus className="h-4 w-4" />{busy ? 'Saving…' : editingId ? 'Save access' : 'Create user account'}</button>
        </form>
      </>}
    </section>
  );
};
