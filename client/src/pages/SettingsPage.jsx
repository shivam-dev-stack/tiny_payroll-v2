import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useAuth } from '../hooks/useAuth';

export default function SettingsPage() {
  const { workspaceId } = useParams();
  const { currentWorkspace } = useAuth();
  const canRemoveMembers =
    currentWorkspace?.role === 'owner' || currentWorkspace?.role === 'admin';
  const currentUserId = useAuthStore((state) => state.user?.id);
  const [activeTab, setActiveTab] = useState('payroll');
  const [settings, setSettings] = useState(null);
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('employee');
  const [isInviting, setIsInviting] = useState(false);

  // Fetch settings and members when workspace changes
  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [settingsResponse, membersResponse] = await Promise.all([
          apiClient.get('/api/payroll-settings'),
          apiClient.get('/api/auth/workspace/members'),
        ]);
        if (active) {
          setSettings(settingsResponse.data.settings);
          setMembers(membersResponse.data.members);
        }
      } catch (error) {
        if (active) {
          console.error('Failed to load settings and workspace members:', error);
          toast.error('Failed to load settings');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleSaveSettings = async () => {
    if (!settings) return;

    const pfPercentage = Number(settings.pf_percentage);
    const esicPercentage = Number(settings.esic_percentage);
    const workingDaysPerMonth = Number(settings.working_days_per_month);

    if (!Number.isFinite(pfPercentage) || pfPercentage < 0 || pfPercentage > 100) {
      toast.error('PF percentage must be between 0 and 100');
      return;
    }
    if (!Number.isFinite(esicPercentage) || esicPercentage < 0 || esicPercentage > 100) {
      toast.error('ESIC percentage must be between 0 and 100');
      return;
    }
    if (!Number.isFinite(workingDaysPerMonth) || workingDaysPerMonth < 1 || workingDaysPerMonth > 31) {
      toast.error('Working days per month must be between 1 and 31');
      return;
    }

    setIsSaving(true);
    try {
      await apiClient.patch('/api/payroll-settings', {
        pfPercentage,
        esicPercentage,
        taxRegime: settings.tax_regime,
        workingDaysPerMonth,
      });
      toast.success('Payroll settings updated successfully');
    } catch (error) {
      console.error('Failed to save payroll settings:', error);
      toast.error(error.response?.data?.message || 'Failed to save payroll settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();

    if (!inviteEmail) {
      toast.error('Please enter an email');
      return;
    }

    setIsInviting(true);
    try {
      await apiClient.post('/api/auth/workspace/members', {
        email: inviteEmail,
        role: inviteRole,
      });
      toast.success('Member added to workspace');
      setInviteEmail('');
      setInviteRole('employee');

      // Refresh members list
      const response = await apiClient.get('/api/auth/workspace/members');
      setMembers(response.data.members);
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to send invitation';
      toast.error(message);
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!window.confirm('Are you sure you want to remove this member?')) {
      return;
    }

    try {
      await apiClient.delete(`/api/auth/workspace/members/${memberId}`);
      setMembers((currentMembers) =>
        currentMembers.filter((member) => member.id !== memberId)
      );
      toast.success('Member removed successfully');
    } catch (error) {
      console.error('Failed to remove workspace member:', error);
      toast.error(error.response?.data?.message || 'Failed to remove member');
    }
  };

  const tabs = [
    { id: 'payroll', label: 'Payroll Rules' },
    { id: 'team', label: 'Team Members' },
  ];

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-600">Loading settings...</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Workspace Settings</h1>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-8">
        <div className="flex gap-4">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Payroll Rules Tab */}
      {activeTab === 'payroll' && settings && (
        <div className="bg-white rounded-lg shadow p-6 max-w-2xl">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Payroll Configuration</h2>

          <div className="space-y-6">
            {/* PF Percentage */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Provident Fund (PF) Percentage (%)
              </label>
              <input
                type="number"
                value={settings.pf_percentage}
                onChange={(e) => setSettings({ ...settings, pf_percentage: e.target.value })}
                step="0.1"
                min="0"
                max="100"
                className="input-base"
              />
              <p className="text-xs text-gray-500 mt-1">
                Default: 12% of base salary, capped at ₹1,800/month, not applicable if salary ≥ ₹15,000
              </p>
            </div>

            {/* ESIC Percentage */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                ESIC Percentage (%)
              </label>
              <input
                type="number"
                value={settings.esic_percentage}
                onChange={(e) => setSettings({ ...settings, esic_percentage: e.target.value })}
                step="0.01"
                min="0"
                max="100"
                className="input-base"
              />
              <p className="text-xs text-gray-500 mt-1">
                Default: 0.75% of gross salary, not applicable if salary ≥ ₹21,000
              </p>
            </div>

            {/* Tax Regime */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Income Tax Regime
              </label>
              <select
                value={settings.tax_regime}
                onChange={(e) => setSettings({ ...settings, tax_regime: e.target.value })}
                className="input-base"
              >
                <option value="new">New Regime (Standard Deduction: ₹75,000)</option>
                <option value="old">Old Regime (Standard Deduction: ₹50,000)</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Applies to all employees for this financial year. Monthly TDS = Annual Tax / 12
              </p>
            </div>

            {/* Working Days */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Working Days Per Month
              </label>
              <input
                type="number"
                value={settings.working_days_per_month}
                onChange={(e) => setSettings({ ...settings, working_days_per_month: e.target.value })}
                min="1"
                max="31"
                className="input-base"
              />
              <p className="text-xs text-gray-500 mt-1">
                Used for calculating daily rates for leave adjustments
              </p>
            </div>

            {/* Info Box */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-6">
              <p className="text-sm text-blue-900">
                <strong>Note:</strong> These settings apply to all future payroll runs in this workspace.
                Existing payroll runs will not be affected by changes here.
              </p>
            </div>

            {/* Save Button */}
            <div className="flex justify-end pt-6 border-t">
              <button
                onClick={handleSaveSettings}
                disabled={isSaving}
                className="px-6 py-2 bg-brand-600 text-white rounded-lg font-medium hover:bg-brand-700 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Team Members Tab */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          {/* Invite Form */}
          <div className="bg-white rounded-lg shadow p-6 max-w-2xl">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">Invite Team Member</h2>

            <form onSubmit={handleInviteMember} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="input-base"
                    placeholder="colleague@example.com"
                    disabled={isInviting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="input-base"
                    disabled={isInviting}
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isInviting}
                  className="flex items-center gap-2 bg-brand-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-brand-700 disabled:opacity-50"
                >
                  <Plus size={18} />
                  {isInviting ? 'Sending...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>

          {/* Members List */}
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Team Members</h2>
            </div>

            {members.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-gray-600">No team members yet</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                        Name
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                        Email
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                        Role
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                        Status
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((member) => (
                      <tr key={member.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">
                          {member.full_name || 'N/A'}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          {member.email || 'N/A'}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 capitalize">
                            {member.role}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              member.user_id
                                ? 'bg-green-100 text-green-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}
                          >
                            {member.user_id ? 'Active' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          {canRemoveMembers &&
                            member.role !== 'owner' &&
                            member.user_id !== currentUserId && (
                              <button
                                onClick={() => handleRemoveMember(member.id)}
                                className="text-red-600 hover:text-red-700 p-1 rounded hover:bg-red-50"
                                title="Remove member"
                              >
                                <Trash2 size={18} />
                              </button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
