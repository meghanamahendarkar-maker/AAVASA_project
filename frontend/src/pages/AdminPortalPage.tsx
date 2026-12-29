import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle,
  ClipboardCheck,
  Download,
  FileText,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { PortalShell } from '../components/PortalShell';
import { VirtualStagingStudio } from '../components/VirtualStagingStudio';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';

export function AdminPortalPage() {
  const { properties, enquiries, auditLogs, usersList, reviewProperty, verifyBuilder, register, backendOnline, refreshData, notify } = useApp();
  const [activeTab, setActiveTab] = useState('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [pendingStagings, setPendingStagings] = useState(0);
  const [totalStagings, setTotalStagings] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const syncLiveStats = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      await refreshData();
      const stList = await apiRequest<Array<{ status: string }>>('/staging/list?include_pending=true').catch(() => []);
      setTotalStagings(stList.length);
      setPendingStagings(stList.filter((s) => s.status === 'pending').length);
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, [refreshData]);

  useEffect(() => {
    void syncLiveStats(false);
    const id = window.setInterval(() => void syncLiveStats(false), 15_000);
    const onFocus = () => void syncLiveStats(false);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncLiveStats]);
  const [userFilter, setUserFilter] = useState<'all' | 'customer' | 'builder'>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'customer' | 'builder'>('customer');
  const [newCompany, setNewCompany] = useState('');
  const [newPass, setNewPass] = useState('');
  const pageSize = 10;

  const pendingBuilders = usersList.filter((u) => u.role === 'builder' && !u.is_verified);
  const totalCustomers = usersList.filter((u) => u.role === 'customer').length;
  const totalBuilders = usersList.filter((u) => u.role === 'builder').length;

  const filteredUsers = usersList.filter((u) => {
    if (userFilter !== 'all' && u.role !== userFilter) return false;
    if (verifiedFilter === 'verified' && !u.is_verified) return false;
    if (verifiedFilter === 'pending' && u.is_verified) return false;
    const q = userSearch.trim().toLowerCase();
    if (q && !`${u.full_name} ${u.email} ${u.company_name || ''} ${u.phone || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const pagedUsers = filteredUsers.slice((userPage - 1) * pageSize, userPage * pageSize);

  const exportCsv = () => {
    const header = 'id,full_name,email,role,company_name,phone,is_verified\n';
    const body = filteredUsers
      .map((u) =>
        [u.id, u.full_name, u.email, u.role, u.company_name || '', u.phone || '', u.is_verified]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aavasa-${userFilter}-accounts.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filteredUsers.length} account(s) to CSV.`, 'info');
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await register({
        full_name: newName,
        email: newEmail,
        password: newPass,
        role: newRole,
        company_name: newRole === 'builder' ? newCompany : undefined,
      });
      setAddModalOpen(false);
      setNewName('');
      setNewEmail('');
      setNewCompany('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add user', 'danger');
    }
  };

  const pendingQueue = properties.filter(
    (p) => p.status === 'under_review' || p.status === 'action_required',
  );
  const verifiedPct = Math.round(
    (properties.filter((p) => p.is_verified).length / Math.max(1, properties.length)) * 100,
  );
  const floorPlanPct = Math.round(
    (properties.filter((p) => Boolean(p.floor_plan_url)).length / Math.max(1, properties.length)) * 100,
  );
  const photosPct = Math.round(
    (properties.filter((p) => p.images.length > 0).length / Math.max(1, properties.length)) * 100,
  );

  const items = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'queue', label: 'Review Queue', icon: ClipboardCheck, badge: pendingQueue.length },
    { id: 'staging', label: 'AI Staging Review', icon: Sparkles, badge: pendingStagings },
    { id: 'users', label: 'Builder Approvals', icon: Users, badge: pendingBuilders.length },
    { id: 'audit', label: 'Audit Log', icon: FileText },
    { id: 'health', label: 'System Status', icon: Activity },
  ];

  return (
    <PortalShell
      portalLabel="ADMIN COMMAND"
      items={items}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ivory md:text-4xl">Platform Governance</h1>
          <p className="mt-1 text-xs text-stone">
            Listing verification, partner oversight, and transparent audit trail
            {lastUpdated && <span className="ml-2 text-gold-light">· Live synced {lastUpdated}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void syncLiveStats(true)}
            disabled={refreshing}
            className="btn-ghost px-3 py-1.5 text-xs"
            title="Refresh live counts from database"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-gold ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing…' : 'Refresh'}
          </button>
          <div className="inline-flex items-center gap-2 rounded-full border border-ivory/15 bg-surface px-3.5 py-1.5 text-xs text-ivory/90">
            <span className={`h-2 w-2 rounded-full ${backendOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {backendOnline ? 'API & SQLite: Healthy' : 'Backend: Offline'}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Total Listings"
              value={String(properties.length)}
              sub={`${properties.filter((p) => p.status === 'approved').length} live · ${pendingQueue.length} pending`}
            />
            <Kpi
              label="Customers Stored"
              value={String(totalCustomers)}
              sub="Registered customer accounts"
            />
            <Kpi
              label="Builders Stored"
              value={String(totalBuilders)}
              sub={`${pendingBuilders.length} pending verification`}
            />
            <Kpi
              label="Pending Reviews"
              value={String(pendingQueue.length + pendingBuilders.length + pendingStagings).padStart(2, '0')}
              sub={`${pendingQueue.length} listings · ${pendingBuilders.length} builders · ${pendingStagings} AI staged (${totalStagings} total)`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
            <QueueCard queue={pendingQueue.length ? pendingQueue : properties.slice(0, 3)} onReview={reviewProperty} />

            {/* Live Real Database Record Counts (Zero Fake Charts!) */}
            <div className="glass-panel rounded-2xl p-5">
              <h2 className="font-serif text-xl text-ivory">Live Database Summary</h2>
              <p className="text-[11px] text-stone">Exact real-time counts from FastAPI SQLite</p>
              <div className="mt-5 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-ivory/[0.06] pb-2">
                  <span className="text-stone">Approved / Published Listings</span>
                  <span className="font-semibold text-emerald-300">{properties.filter((p) => p.status === 'approved').length}</span>
                </div>
                <div className="flex items-center justify-between border-b border-ivory/[0.06] pb-2">
                  <span className="text-stone">Pending Listing Reviews</span>
                  <span className="font-semibold text-gold-light">{pendingQueue.length}</span>
                </div>
                <div className="flex items-center justify-between border-b border-ivory/[0.06] pb-2">
                  <span className="text-stone">Registered Customers</span>
                  <span className="font-semibold text-ivory">{totalCustomers}</span>
                </div>
                <div className="flex items-center justify-between border-b border-ivory/[0.06] pb-2">
                  <span className="text-stone">Registered Builders</span>
                  <span className="font-semibold text-ivory">{totalBuilders}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-stone">Total Enquiries</span>
                  <span className="font-semibold text-gold-light">{enquiries.length}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel rounded-2xl p-5">
              <h2 className="mb-3 font-serif text-xl text-ivory">Recent Administrative Audit Log</h2>
              <div className="space-y-2.5 text-xs">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-start gap-2.5 border-b border-ivory/[0.05] pb-2">
                    <span className="shrink-0 font-mono text-[10px] text-gold">{log.created_at}</span>
                    <div className="text-ivory/85">
                      <strong>{log.action}</strong> — {log.target_id}{' '}
                      <span className="text-stone">({log.actor_name})</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <h2 className="font-serif text-xl text-ivory">Verification &amp; Content Health</h2>
              <Bar label="Listings with Verified Data" pct={verifiedPct} />
              <Bar label="Floor Plans Attached" pct={floorPlanPct} />
              <Bar label="Photos Attached" pct={photosPct} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone">Pending: <strong className="text-gold-light">{pendingQueue.length}</strong></span>
            <span className="text-stone">·</span>
            <span className="text-stone">Approved: <strong className="text-emerald-300">{properties.filter((p) => p.status === 'approved').length}</strong></span>
            <span className="text-stone">·</span>
            <span className="text-stone">Rejected: <strong className="text-red-300">{properties.filter((p) => p.status === 'rejected').length}</strong></span>
          </div>
          <QueueCard queue={properties} onReview={reviewProperty} />
        </div>
      )}

      {activeTab === 'staging' && (
        <div className="space-y-6">
          <p className="text-xs text-stone">
            Review original empty photographs against AI-generated furnished versions. Only approved staged photos appear to customers.
          </p>
          {properties.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-xs text-stone">No listings submitted yet.</div>
          ) : (
            properties.map((p) => (
              <div key={p.id} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-serif text-xl text-ivory">{p.title} <span className="font-sans text-[11px] text-stone">· {p.listing_code}</span></span>
                  <span className="capitalize text-gold-light">{p.status.replace('_', ' ')}</span>
                </div>
                <VirtualStagingStudio property={p} mode="admin" onNotify={notify} />
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="glass-panel overflow-x-auto rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-ivory">Customer &amp; Builder Data Store</h2>
              <p className="text-xs text-stone">
                Unlimited scalable registry · {totalCustomers} Customers · {totalBuilders} Builders ({pendingBuilders.length} pending approval)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={exportCsv} className="btn-ghost px-3 py-1.5 text-xs">
                <Download className="h-3.5 w-3.5 text-gold" /> Export CSV
              </button>
              <button onClick={() => setAddModalOpen(true)} className="btn-gold px-3 py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add Account
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
              <input
                value={userSearch}
                onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }}
                placeholder="Search name, email, company, phone..."
                className="input-luxury py-2 pl-9 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="flex gap-1 rounded-lg border border-ivory/10 bg-obsidian p-1 text-xs">
                {(['all', 'customer', 'builder'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => { setUserFilter(r); setUserPage(1); }}
                    className={`rounded-md px-3 py-1 capitalize transition ${
                      userFilter === r ? 'bg-gold font-medium text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {r === 'all' ? `All (${usersList.length})` : r === 'customer' ? `Customers (${totalCustomers})` : `Builders (${totalBuilders})`}
                  </button>
                ))}
              </div>
              <select
                value={verifiedFilter}
                onChange={(e) => { setVerifiedFilter(e.target.value as 'all' | 'verified' | 'pending'); setUserPage(1); }}
                className="input-luxury w-auto py-1.5 text-xs"
              >
                <option value="all">All Status</option>
                <option value="verified">Approved / Verified</option>
                <option value="pending">Pending Verification</option>
              </select>
            </div>
          </div>

          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-ivory/[0.08] text-stone">
                <th className="py-2.5">Name / Company</th>
                <th className="py-2.5">Email</th>
                <th className="py-2.5">Role</th>
                <th className="py-2.5">Verification</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory/[0.06]">
              {pagedUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-3">
                    <div className="font-medium text-ivory">{u.full_name}</div>
                    {u.company_name && <div className="text-[10px] text-stone">{u.company_name}</div>}
                  </td>
                  <td className="py-3 text-stone">{u.email}</td>
                  <td className="py-3 uppercase text-gold-light">{u.role}</td>
                  <td className="py-3">
                    {u.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle className="h-3.5 w-3.5" /> Approved
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] text-amber-200">
                        Pending Verification
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    {u.role === 'builder' && (
                      u.is_verified ? (
                        <button
                          onClick={() => verifyBuilder(u.id, false)}
                          className="rounded-lg border border-ivory/15 px-2.5 py-1 text-[10px] text-stone hover:text-ivory"
                        >
                          Revoke
                        </button>
                      ) : (
                        <button
                          onClick={() => verifyBuilder(u.id, true)}
                          className="rounded-lg border border-gold/60 bg-gold/15 px-3 py-1 text-[10px] font-medium text-gold-light hover:bg-gold hover:text-obsidian"
                        >
                          Approve Builder
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination Bar */}
          <div className="flex items-center justify-between border-t border-ivory/[0.08] pt-3 text-xs text-stone">
            <span>Showing {pagedUsers.length} of {filteredUsers.length} records</span>
            <div className="flex items-center gap-2">
              <button
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                className="btn-ghost px-3 py-1 text-xs disabled:opacity-40"
              >
                Prev
              </button>
              <span className="text-ivory">Page {userPage} / {totalUserPages}</span>
              <button
                disabled={userPage >= totalUserPages}
                onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                className="btn-ghost px-3 py-1 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {addModalOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel-gold w-full max-w-md rounded-2xl p-6 shadow-glass">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-2xl text-ivory">Add Customer / Builder</h3>
              <button onClick={() => setAddModalOpen(false)} className="text-stone hover:text-ivory">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddUser} className="space-y-3.5">
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Full name" className="input-luxury" />
              <input required type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email address" className="input-luxury" />
              <select value={newRole} onChange={(e) => setNewRole(e.target.value as 'customer' | 'builder')} className="input-luxury">
                <option value="customer">Customer</option>
                <option value="builder">Builder Partner (enters approval queue)</option>
              </select>
              {newRole === 'builder' && (
                <input required value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Company / Studio name" className="input-luxury" />
              )}
              <input required type="password" minLength={6} value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Initial password" className="input-luxury" />
              <button type="submit" className="btn-gold w-full">Save Account to Data Store</button>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="font-serif text-xl text-ivory">Full Audit Trail</h2>
          {auditLogs.map((l) => (
            <div key={l.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-ivory/[0.07] bg-surface px-4 py-3">
              <span><strong className="text-gold-light">{l.action}</strong> · {l.target_id} — {l.details}</span>
              <span className="font-mono text-[10px] text-stone">{l.actor_name} · {l.created_at}</span>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'health' && (
        <div className="glass-panel max-w-2xl rounded-2xl p-6 text-xs space-y-2.5">
          <h2 className="mb-2 font-serif text-2xl text-ivory">Integration Status Checklist</h2>
          {[
            ['React + Vite + TypeScript UI', 'Functional'],
            ['Google Maps & Leaflet Street/Satellite', 'Functional'],
            ['FastAPI + SQLite (RBAC + Audit Log)', backendOnline ? 'Online' : 'Ready (run start script)'],
            ['AI Room Detection (Gemini 3.5 Flash-Lite)', 'Live via FastAPI Backend'],
            ['AI Virtual Interior Staging (24/7 Multi-Provider)', 'fal.ai / Replicate / Gemini Ready'],
            ['Email Notifications (SMTP)', 'Pending configuration'],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-ivory/[0.06] py-2">
              <span className="inline-flex items-center gap-2 text-ivory">
                <ShieldCheck className="h-3.5 w-3.5 text-gold" /> {k}
              </span>
              <span className="text-gold-light">{v}</span>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="glass-panel rounded-2xl p-5">
      <div className="text-xs text-stone">{label}</div>
      <div className="mt-1 font-serif text-3xl text-gold-light">{value}</div>
      {sub && <div className="mt-1 text-[10px] text-stone/85">{sub}</div>}
    </div>
  );
}

function Bar({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="text-xs">
      <div className="mb-1.5 flex justify-between">
        <span className="text-stone">{label}</span>
        <span className="text-gold-light">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function QueueCard({
  queue,
  onReview,
}: {
  queue: ReturnType<typeof useApp>['properties'];
  onReview: ReturnType<typeof useApp>['reviewProperty'];
}) {
  return (
    <div className="glass-panel overflow-x-auto rounded-2xl p-5">
      <h2 className="mb-4 font-serif text-xl text-ivory">Listing Review Queue</h2>
      {queue.length === 0 ? (
        <p className="py-6 text-center text-xs text-stone">No listings submitted yet.</p>
      ) : (
        <div className="space-y-3">
          {queue.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ivory/[0.08] bg-surface p-3 text-xs"
            >
              <div className="flex items-center gap-3">
                {p.images[0] ? (
                  <img src={p.images[0]} alt="" className="h-12 w-16 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-12 w-16 items-center justify-center rounded-lg border border-ivory/10 bg-obsidian text-[9px] text-stone">
                    No Img
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ivory">{p.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
                        p.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p.status === 'under_review'
                          ? 'bg-gold/20 text-gold-light'
                          : p.status === 'action_required'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-red-500/20 text-red-200'
                      }`}
                    >
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-stone">
                    {p.listing_code} · Photos: {p.images.length} · Floor Plan: {p.floor_plan_url ? 'Attached' : 'Missing'} · Video: {p.video_url ? 'Attached' : 'None'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  disabled={p.status === 'approved'}
                  onClick={() => onReview(p.id, 'approved', 'Approved and published for customers.')}
                  className="rounded-lg border border-gold/60 bg-gold/15 px-2.5 py-1 text-[11px] font-medium text-gold-light hover:bg-gold hover:text-obsidian disabled:cursor-default disabled:border-emerald-500/40 disabled:bg-emerald-500/15 disabled:text-emerald-300"
                >
                  {p.status === 'approved' ? 'Approved ✓' : 'Approve'}
                </button>
                {p.status === 'approved' && (
                  <Link
                    to={`/properties/${p.id}`}
                    className="rounded-lg border border-gold/40 px-2.5 py-1 text-[11px] text-gold-light hover:bg-gold hover:text-obsidian"
                  >
                    View Listing ↗
                  </Link>
                )}
                <button
                  onClick={() => onReview(p.id, 'action_required', 'Please attach verified floor plan.')}
                  className="rounded-lg border border-ivory/20 px-2.5 py-1 text-[11px] text-ivory hover:border-ivory/40"
                >
                  Request Changes
                </button>
                <button
                  disabled={p.status === 'rejected'}
                  onClick={() => onReview(p.id, 'rejected', 'Insufficient documentation.')}
                  className="rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                >
                  {p.status === 'rejected' ? 'Rejected' : 'Reject'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
