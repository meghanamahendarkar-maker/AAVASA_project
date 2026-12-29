import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AuditLogEntry,
  Enquiry,
  Property,
  SavedDesign3D,
  User,
  VisitRequest,
} from '../types';
import { apiRequest, checkBackendHealth } from '../lib/api';
import { celebrateGold } from '../lib/celebrate';

interface Toast {
  id: number;
  message: string;
  tone?: 'gold' | 'info' | 'danger';
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  hasAdmin: boolean;
  googleClientId: string | null;
  backendOnline: boolean;
  usersList: User[];
  properties: Property[];
  savedIds: number[];
  compareIds: number[];
  enquiries: Enquiry[];
  visits: VisitRequest[];
  savedDesigns: SavedDesign3D[];
  auditLogs: AuditLogEntry[];
  toasts: Toast[];
  notify: (message: string, tone?: Toast['tone']) => void;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (credential: string, role?: 'customer' | 'builder', companyName?: string) => Promise<User>;
  setupFirstAdmin: (payload: { full_name: string; email: string; password: string }) => Promise<User>;
  register: (payload: { full_name: string; email: string; password: string; role: 'customer' | 'builder'; company_name?: string; phone?: string }) => Promise<User>;
  logout: () => void;
  toggleSave: (id: number) => Promise<void>;
  toggleCompare: (id: number) => void;
  submitEnquiry: (e: Omit<Enquiry, 'id' | 'status'>) => Promise<void>;
  submitVisit: (v: { property_id: number; preferred_date: string; preferred_slot: string; notes?: string }) => Promise<void>;
  submitProperty: (p: Partial<Property>) => Promise<Property>;
  resubmitProperty: (id: number, patch: Partial<Property>) => Promise<void>;
  deleteProperty: (id: number) => Promise<void>;
  uploadMediaFile: (file: File, mediaType?: string, propertyId?: number) => Promise<{ url: string; original_name: string; size_bytes: number }>;
  reviewProperty: (id: number, status: 'approved' | 'action_required' | 'rejected', feedback?: string) => Promise<void>;
  verifyBuilder: (userId: number, approved: boolean) => Promise<void>;
  saveDesign: (d: Omit<SavedDesign3D, 'id' | 'is_demo'>) => Promise<void>;
  refreshData: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [backendOnline, setBackendOnline] = useState(false);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || null,
  );
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [properties, setProperties] = useState<Property[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [savedDesigns, setSavedDesigns] = useState<SavedDesign3D[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, tone: Toast['tone'] = 'gold') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  const persistToken = (token?: string | null) => {
    try {
      if (token) localStorage.setItem('aavasa_token', token);
      else localStorage.removeItem('aavasa_token');
    } catch {
      // ignore
    }
  };

  const loadUserScopedData = useCallback(async (activeUser: User | null) => {
    if (!activeUser) {
      setSavedIds([]);
      setEnquiries([]);
      setVisits([]);
      setSavedDesigns([]);
      setUsersList([]);
      setAuditLogs([]);
      return;
    }
    try {
      const [propsAll, savedList, enqList, visList, designList] = await Promise.all([
        apiRequest<Property[]>(activeUser.role === 'admin' ? '/properties?status=all' : '/properties?status=approved'),
        apiRequest<Property[]>('/saved').catch(() => [] as Property[]),
        apiRequest<Enquiry[]>('/enquiries').catch(() => [] as Enquiry[]),
        apiRequest<VisitRequest[]>('/visits').catch(() => [] as VisitRequest[]),
        apiRequest<SavedDesign3D[]>('/designs').catch(() => [] as SavedDesign3D[]),
      ]);

      if (activeUser.role === 'builder') {
        const mine = await apiRequest<Property[]>('/properties?mine=true').catch(() => [] as Property[]);
        const merged = new Map<number, Property>();
        propsAll.forEach((p) => merged.set(p.id, p));
        mine.forEach((p) => merged.set(p.id, p));
        setProperties(Array.from(merged.values()));
      } else {
        setProperties(propsAll);
      }

      setSavedIds(savedList.map((p) => p.id));
      setEnquiries(enqList);
      setVisits(visList);
      setSavedDesigns(designList);

      if (activeUser.role === 'admin') {
        const overview = await apiRequest<{ users: User[]; audit_logs: AuditLogEntry[] }>('/admin/overview');
        setUsersList(overview.users);
        setAuditLogs(overview.audit_logs);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setAuthLoading(true);
    try {
      const h = await checkBackendHealth();
      setBackendOnline(h.online);
      if (!h.online) {
        setUser(null);
        setProperties([]);
        return;
      }
      try {
        const st = await apiRequest<{ has_admin: boolean; google_client_id?: string | null }>('/auth/status');
        setHasAdmin(st.has_admin);
        if (st.google_client_id) setGoogleClientId(st.google_client_id);
      } catch {
        // ignore
      }
      try {
        const token = localStorage.getItem('aavasa_token');
        if (token) {
          const me = await apiRequest<User>('/auth/me');
          setUser(me);
          await loadUserScopedData(me);
        } else {
          setUser(null);
          setProperties([]);
        }
      } catch {
        persistToken(null);
        setUser(null);
        setProperties([]);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [loadUserScopedData]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    persistToken(res.token);
    setUser(res.user);
    await loadUserScopedData(res.user);
    notify(`Welcome back, ${res.user.full_name}.`);
    return res.user;
  };

  const loginWithGoogle = async (credential: string, role: 'customer' | 'builder' = 'customer', companyName?: string): Promise<User> => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential, role, company_name: companyName }),
    });
    persistToken(res.token);
    setUser(res.user);
    await loadUserScopedData(res.user);
    notify(
      res.user.role === 'builder' && !res.user.is_verified
        ? 'Google account linked — awaiting Admin verification.'
        : `Signed in with Google as ${res.user.full_name}.`,
    );
    return res.user;
  };

  const setupFirstAdmin = async (payload: { full_name: string; email: string; password: string }): Promise<User> => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    persistToken(res.token);
    setHasAdmin(true);
    setUser(res.user);
    await loadUserScopedData(res.user);
    notify('Owner Admin account created securely.');
    celebrateGold();
    return res.user;
  };

  const register = async (payload: { full_name: string; email: string; password: string; role: 'customer' | 'builder'; company_name?: string; phone?: string }): Promise<User> => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!user || user.role !== 'admin') {
      persistToken(res.token);
      setUser(res.user);
      await loadUserScopedData(res.user);
    } else {
      await loadUserScopedData(user);
    }
    notify(
      payload.role === 'builder'
        ? 'Builder account registered — awaiting Admin verification.'
        : 'Account created successfully.',
    );
    return res.user;
  };

  const logout = () => {
    persistToken(null);
    setUser(null);
    setProperties([]);
    setSavedIds([]);
    setCompareIds([]);
    setEnquiries([]);
    setVisits([]);
    setSavedDesigns([]);
    setUsersList([]);
    setAuditLogs([]);
    notify('Signed out.', 'info');
  };

  const toggleSave = async (id: number) => {
    if (!user) return;
    const res = await apiRequest<{ saved: boolean }>(`/saved/${id}`, { method: 'POST' });
    setSavedIds((prev) => (res.saved ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)));
    notify(res.saved ? 'Saved to your residence portfolio.' : 'Removed from saved.', 'info');
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        notify('Compare up to 3 residences side by side.', 'info');
        return prev;
      }
      notify('Added to comparison.', 'info');
      return [...prev, id];
    });
  };

  const submitEnquiry = async (e: Omit<Enquiry, 'id' | 'status'>) => {
    await apiRequest('/enquiries', { method: 'POST', body: JSON.stringify(e) });
    await loadUserScopedData(user);
    notify('Enquiry sent successfully.');
  };

  const submitVisit = async (v: { property_id: number; preferred_date: string; preferred_slot: string; notes?: string }) => {
    await apiRequest('/visits', { method: 'POST', body: JSON.stringify(v) });
    await loadUserScopedData(user);
    notify('Private visit request submitted.');
    celebrateGold();
  };

  const submitProperty = async (p: Partial<Property>): Promise<Property> => {
    const created = await apiRequest<Property>('/properties', {
      method: 'POST',
      body: JSON.stringify(p),
    });
    await loadUserScopedData(user);
    notify(`Listing ${created.listing_code} submitted (${created.status.replace('_', ' ')}).`);
    return created;
  };

  const resubmitProperty = async (id: number, patch: Partial<Property>) => {
    await apiRequest(`/properties/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    await loadUserScopedData(user);
    notify('Listing updated and resubmitted for Admin Review.');
  };

  const deleteProperty = async (id: number) => {
    await apiRequest(`/properties/${id}`, { method: 'DELETE' });
    await loadUserScopedData(user);
    notify('Listing deleted.', 'info');
  };

  const uploadMediaFile = async (file: File, mediaType = 'photo', propertyId?: number) => {
    const form = new FormData();
    form.append('file', file);
    form.append('media_type', mediaType);
    if (propertyId != null) form.append('property_id', String(propertyId));
    return apiRequest<{ url: string; original_name: string; size_bytes: number }>('/uploads', {
      method: 'POST',
      body: form,
    });
  };

  const reviewProperty = async (id: number, status: 'approved' | 'action_required' | 'rejected', feedback = '') => {
    await apiRequest(`/admin/properties/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ status, feedback }),
    });
    await loadUserScopedData(user);
    notify(`Listing marked ${status.replace('_', ' ')}.`);
  };

  const verifyBuilder = async (userId: number, approved: boolean) => {
    await apiRequest(`/admin/users/${userId}/verify?approved=${approved}`, { method: 'POST' });
    await loadUserScopedData(user);
    notify(approved ? 'Builder approved.' : 'Builder verification revoked.');
  };

  const saveDesign = async (d: Omit<SavedDesign3D, 'id' | 'is_demo'>) => {
    await apiRequest('/designs', { method: 'POST', body: JSON.stringify(d) });
    await loadUserScopedData(user);
    notify(`Saved 3D design "${d.title}".`);
    celebrateGold();
  };

  const refreshData = useCallback(async () => {
    if (user) await loadUserScopedData(user);
  }, [user, loadUserScopedData]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        hasAdmin,
        googleClientId,
        backendOnline,
        usersList,
        properties,
        savedIds,
        compareIds,
        enquiries,
        visits,
        savedDesigns,
        auditLogs,
        toasts,
        notify,
        login,
        loginWithGoogle,
        setupFirstAdmin,
        register,
        logout,
        toggleSave,
        toggleCompare,
        submitEnquiry,
        submitVisit,
        submitProperty,
        resubmitProperty,
        deleteProperty,
        uploadMediaFile,
        reviewProperty,
        verifyBuilder,
        saveDesign,
        refreshData,
        refreshAll,
      }}
    >
      {children}
      <div className="fixed bottom-5 right-5 z-[120] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto glass-panel rounded-lg px-4 py-2.5 text-xs tracking-wide shadow-glass ${
              t.tone === 'danger'
                ? 'border-red-500/40 text-red-200'
                : t.tone === 'info'
                ? 'border-ivory/20 text-ivory'
                : 'border-gold/45 text-gold-light'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
