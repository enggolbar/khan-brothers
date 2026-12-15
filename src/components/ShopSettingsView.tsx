import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  SAAS_PLANS,
  type Branch,
  type Shop,
} from '../types/pos';
import {
  deleteBranch,
  updateShopProfile,
  upsertBranch,
  type BranchInput,
  type ShopProfileInput,
} from '../services/posService';
import { UserAccessManager } from './UserAccessManager';
import { changePassword } from '../authClient';

interface ShopSettingsViewProps {
  shop: Shop;
  branches: Branch[];
  activeBranchId: string;
  isDemo?: boolean;
  onSelectBranch: (branchId: string) => void;
}

export const ShopSettingsView: React.FC<ShopSettingsViewProps> = ({
  shop,
  branches,
  activeBranchId,
  isDemo = false,
  onSelectBranch,
}) => {
  const [profile, setProfile] = useState<ShopProfileInput>({
    name: shop.name,
    branchName: shop.branchName,
    address: shop.address,
    phone: shop.phone,
    receiptFooter: shop.receiptFooter,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchForm, setBranchForm] = useState<BranchInput>({
    name: '',
    code: '',
    address: '',
    phone: '',
    managerName: '',
    isActive: true,
  });
  const [savingBranch, setSavingBranch] = useState(false);

  useEffect(() => {
    setProfile({
      name: shop.name,
      branchName: shop.branchName,
      address: shop.address,
      phone: shop.phone,
          receiptFooter: shop.receiptFooter,
    });
  }, [shop]);

  const activePlan = SAAS_PLANS.find((p) => p.id === shop.plan) || SAAS_PLANS[1];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateShopProfile(shop.id, profile);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('নতুন পাসওয়ার্ড দুটি মিলছে না।');
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordMessage('পাসওয়ার্ড পরিবর্তন হয়েছে।');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchForm.name.trim() || !branchForm.code.trim() || savingBranch) return;
    setSavingBranch(true);
    try {
      const createdId = await upsertBranch(shop.id, shop.ownerId, branchForm);
      onSelectBranch(createdId);
      setBranchModalOpen(false);
      setBranchForm({
        name: '',
        code: '',
        address: '',
        phone: '',
        managerName: '',
        isActive: true,
      });
    } finally {
      setSavingBranch(false);
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (branches.length <= 1) return;
    await deleteBranch(shop.id, branch.id);
    if (branch.id === activeBranchId) {
      const next = branches.find((b) => b.id !== branch.id);
      if (next) onSelectBranch(next.id);
    }
  };

  const branchLimitReached = branches.length >= activePlan.maxBranches;

  return (
    <div className="space-y-8 pb-20 lg:pb-8">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Settings
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage store profile, receipt details, and branches.
        </p>
      </div>

      {/* Store Identity */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Store Identity &amp; Receipt Settings
            </h2>
            <p className="text-xs text-slate-500">
              Printed on receipts &amp; SR Delivery Challans
            </p>
          </div>
          <div className="flex items-center gap-3">
            {profile.name !== 'M/S Khan Brothers' && (
              <button
                type="button"
                onClick={() =>
                  setProfile((prev) => ({
                    ...prev,
                    name: 'M/S Khan Brothers',
                    branchName: 'Mainimukh Bazar — Supermarket & Distribution',
                    address: 'Mainimukh Bazar, Dongudu, Rangamati',
                    receiptFooter:
                      'M/S Khan Brothers — Supermarket & Distributorship, Mainimukh Bazar, Rangamati.',
                  }))
                }
                className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
              >
                Fill M/S Khan Brothers Details
              </button>
            )}
            {savedNotice && (
              <span className="text-xs font-semibold text-emerald-700">Changes saved</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Super Shop Name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Primary Branch Label
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={profile.branchName}
              onChange={(e) => setProfile({ ...profile, branchName: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

            <div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Phone
              </label>
              <input
                type="tel"
                maxLength={25}
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Store Street Address
            </label>
            <input
              type="text"
              maxLength={240}
              value={profile.address}
              onChange={(e) => setProfile({ ...profile, address: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Receipt Footer Note
            </label>
            <input
              type="text"
              maxLength={200}
              value={profile.receiptFooter}
              onChange={(e) => setProfile({ ...profile, receiptFooter: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Store Profile'}
          </button>
        </div>
      </form>

      {!isDemo && <form onSubmit={handleChangePassword} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">অ্যাডমিন পাসওয়ার্ড পরিবর্তন</h2>
          <p className="text-xs text-slate-500 mt-1">পরিবর্তন নিশ্চিত করতে বর্তমান পাসওয়ার্ড দিন।</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block text-xs font-semibold text-slate-700">বর্তমান পাসওয়ার্ড<input type="password" autoComplete="current-password" required value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} className="mt-1 w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700" /></label>
          <label className="block text-xs font-semibold text-slate-700">নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} className="mt-1 w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700" /></label>
          <label className="block text-xs font-semibold text-slate-700">নতুন পাসওয়ার্ড আবার লিখুন<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} className="mt-1 w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700" /></label>
        </div>
        {passwordError && <p role="alert" className="text-xs font-medium text-red-600">{passwordError}</p>}
        {passwordMessage && <p role="status" className="text-xs font-medium text-emerald-700">{passwordMessage}</p>}
        <div className="flex justify-end"><button type="submit" disabled={passwordBusy} className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer">{passwordBusy ? 'পরিবর্তন হচ্ছে…' : 'পাসওয়ার্ড পরিবর্তন করুন'}</button></div>
      </form>}

      {/* Multi-Branch Outlets */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Branches &amp; Counter Terminals
            </h2>
            <p className="text-xs text-slate-500">
              {branches.length} of {activePlan.maxBranches} branch slots used
            </p>
          </div>
          <button
            type="button"
            disabled={branchLimitReached}
            onClick={() => setBranchModalOpen(true)}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{branchLimitReached ? 'Branch Limit Reached' : 'Add Branch'}</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {branches.map((branch) => {
            const isSelected = branch.id === activeBranchId;
            return (
              <div
                key={branch.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {branch.name}{' '}
                    <span className="font-mono text-xs text-slate-500">· {branch.code}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {branch.address || 'No address'} · Manager: {branch.managerName || 'Unassigned'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBranch(branch.id)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {isSelected ? 'Active Register' : 'Switch Register'}
                  </button>
                  {branches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteBranch(branch)}
                      aria-label={`Delete ${branch.name}`}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-700 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <UserAccessManager shop={shop} isDemo={isDemo} />

      {/* Add Branch Modal */}
      {branchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateBranch}
            className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">Add Retail Branch</h3>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Branch Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={branchForm.name}
                  onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                  placeholder="e.g. Uttara Sector 11 Outlet"
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={branchForm.code}
                    onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                    placeholder="DHK-02"
                    className="w-full min-h-[42px] px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Manager Name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={branchForm.managerName}
                    onChange={(e) => setBranchForm({ ...branchForm, managerName: e.target.value })}
                    placeholder="e.g. Mahmudul Hasan"
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  maxLength={25}
                  value={branchForm.phone}
                  onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
                  placeholder="01811-000000"
                  className="w-full min-h-[42px] px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  maxLength={200}
                  value={branchForm.address}
                  onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                  placeholder="Sonargaon Janapath, Uttara, Dhaka"
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 pb-safe">
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBranch}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {savingBranch ? 'Creating...' : 'Add Branch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
