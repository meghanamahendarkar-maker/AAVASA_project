import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  LayoutDashboard,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { PortalShell } from '../components/PortalShell';
import { useApp } from '../context/AppContext';
import { computeRentalBreakdown, formatCompactPrice, formatINR } from '../lib/format';
import { PropertyCard } from '../components/PropertyCard';

const TABS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'saved', label: 'Saved Properties', icon: Bookmark },
  { id: 'compare', label: 'Compare Homes', icon: ArrowLeftRight },
  { id: 'visits', label: 'Visit Requests', icon: Calendar },
  { id: 'enquiries', label: 'Enquiries', icon: MessageSquare },
  { id: 'settings', label: 'Account Settings', icon: Settings },
];

export function CustomerPortalPage() {
  const { user, properties, savedIds, compareIds, visits, enquiries, toggleCompare } =
    useApp();
  const [params] = useSearchParams();
  const [activeTab, setActiveTab] = useState(params.get('tab') || 'overview');

  const savedProps = properties.filter((p) => savedIds.includes(p.id));
  const compareProps = properties.filter((p) => compareIds.includes(p.id));
  // Strict per-customer isolation: customers only see their OWN enquiries & visits
  const myEnquiries = user?.role === 'admin'
    ? enquiries
    : enquiries.filter((e) => user?.email && e.email.toLowerCase() === user.email.toLowerCase());
  const myVisits = user?.role === 'admin'
    ? visits
    : visits.filter((v) => !v.customer_name || v.customer_name === user?.full_name);

  return (
    <PortalShell
      portalLabel="CUSTOMER PORTAL"
      items={TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ivory md:text-4xl">
            Good evening, {user?.full_name.split(' ')[0] || 'Guest'}
          </h1>
          <p className="mt-1 text-xs text-stone">
            Welcome back to your saved residence portfolio
          </p>
        </div>
        <Link to="/properties" className="btn-gold text-xs">
          Explore Residences
        </Link>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard label="Saved Homes" value={String(savedProps.length).padStart(2, '0')} icon={Bookmark} />
            <KpiCard label="Upcoming Visits" value={String(myVisits.length).padStart(2, '0')} icon={Calendar} />
            <KpiCard label="Active Enquiries" value={String(myEnquiries.length).padStart(2, '0')} icon={MessageSquare} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-2xl text-ivory">Saved Residences</h2>
                <button onClick={() => setActiveTab('saved')} className="text-xs text-gold-light">
                  View All ({savedProps.length}) →
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {savedProps.slice(0, 2).map((p) => (
                  <PropertyCard key={p.id} property={p} />
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h2 className="mb-4 font-serif text-2xl text-ivory">Upcoming Visit Requests</h2>
              <div className="space-y-4">
                {myVisits.slice(0, 3).map((v) => (
                  <div key={v.id} className="flex gap-3 border-l border-gold/40 pl-3.5">
                    <div className="flex-1">
                      <div className="text-[11px] text-stone">
                        {v.preferred_date} · {v.preferred_slot}
                      </div>
                      <div className="mt-0.5 text-sm font-medium text-ivory">
                        {v.property_title}
                      </div>
                      <Link
                        to={`/properties/${v.property_id}`}
                        className="mt-1 inline-block text-[11px] text-gold-light hover:underline"
                      >
                        View Residence
                      </Link>
                    </div>
                    <span
                      className={`h-fit rounded-full px-2.5 py-0.5 text-[10px] font-medium capitalize ${
                        v.status === 'confirmed'
                          ? 'bg-gold/20 text-gold-light'
                          : 'bg-white/10 text-stone'
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'saved' && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedProps.length ? (
            savedProps.map((p) => <PropertyCard key={p.id} property={p} />)
          ) : (
            <p className="text-sm text-stone">No saved properties yet.</p>
          )}
        </div>
      )}

      {activeTab === 'compare' && (
        <div className="glass-panel overflow-x-auto rounded-2xl p-5">
          <h2 className="mb-4 font-serif text-2xl text-ivory">Budget &amp; Specification Comparison</h2>
          {compareProps.length === 0 ? (
            <p className="text-xs text-stone">
              Select up to 3 residences from the Properties page using the compare icon.
            </p>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-ivory/10 text-stone">
                  <th className="py-3 pr-4 font-medium">Attribute</th>
                  {compareProps.map((p) => (
                    <th key={p.id} className="px-4 py-3 font-serif text-lg text-ivory">
                      <div className="flex items-center justify-between gap-2">
                        <span>{p.title}</span>
                        <button onClick={() => toggleCompare(p.id)} className="text-[10px] font-sans text-stone hover:text-red-300">
                          Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory/[0.06]">
                <tr>
                  <td className="py-3 text-stone">Listing Type</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 uppercase text-gold-light">{p.listing_type}</td>)}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Price / Rent</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 font-semibold text-ivory">{formatCompactPrice(p)}</td>)}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Security Deposit</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 text-ivory">{formatINR(p.security_deposit)}</td>)}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Est. Initial Cost</td>
                  {compareProps.map((p) => (
                    <td key={p.id} className="px-4 py-3 text-gold-light">
                      {formatINR(computeRentalBreakdown(p).estimatedInitialCost)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Carpet Area</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 text-ivory">{p.carpet_area_sqft.toLocaleString('en-IN')} sq ft</td>)}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Configuration</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 text-ivory">{p.bedrooms} BHK · {p.bathrooms} Bath</td>)}
                </tr>
                <tr>
                  <td className="py-3 text-stone">Floor Plan</td>
                  {compareProps.map((p) => <td key={p.id} className="px-4 py-3 text-ivory">{p.floor_plan_url ? 'Attached' : 'Not attached'}</td>)}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'visits' && (
        <div className="space-y-3">
          {myVisits.length === 0 ? (
            <p className="text-xs text-stone">You have no visit requests yet.</p>
          ) : myVisits.map((v) => (
            <div key={v.id} className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 text-xs">
              <div>
                <div className="font-serif text-xl text-ivory">{v.property_title}</div>
                <div className="text-stone">{v.preferred_date} · {v.preferred_slot} {v.notes ? `— ${v.notes}` : ''}</div>
              </div>
              <span className="rounded-full bg-gold/20 px-3 py-1 text-[11px] capitalize text-gold-light">
                {v.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'enquiries' && (
        <div className="space-y-3">
          {myEnquiries.length === 0 ? (
            <p className="text-xs text-stone">You have no enquiries yet.</p>
          ) : myEnquiries.map((e) => (
            <div key={e.id} className="glass-panel rounded-xl p-4 text-xs">
              <div className="flex justify-between gap-3">
                <span className="font-serif text-lg text-ivory">{e.property_title || 'General Advisory'}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 capitalize text-stone">{e.status}</span>
              </div>
              <p className="mt-2 text-ivory/80">{e.message}</p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="glass-panel max-w-lg rounded-2xl p-6 text-xs space-y-3">
          <h2 className="font-serif text-2xl text-ivory">Account Profile</h2>
          <div><span className="text-stone">Name:</span> <span className="ml-2 text-ivory">{user?.full_name || 'Guest'}</span></div>
          <div><span className="text-stone">Email:</span> <span className="ml-2 text-ivory">{user?.email || 'Not signed in'}</span></div>
          <div><span className="text-stone">Role:</span> <span className="ml-2 uppercase text-gold-light">{user?.role || 'customer'}</span></div>
          <p className="pt-2 text-stone">Personal data is never exposed to other users.</p>
        </div>
      )}
    </PortalShell>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="glass-panel rounded-2xl p-5">
      <Icon className="h-4 w-4 text-gold" />
      <div className="mt-3 text-xs text-stone">{label}</div>
      <div className="mt-1 font-serif text-3xl text-gold-light">{value}</div>
    </div>
  );
}
