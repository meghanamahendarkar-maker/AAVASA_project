import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-gold">
        Our Vision
      </span>
      <h1 className="mt-3 font-serif text-5xl text-ivory">About AAVASA</h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-ivory/80">
        AAVASA was conceived around one belief: finding a home should combine architectural
        serenity with radical transparency. We pair verified builder listings, real room
        photographs, videos, and floor plans with clear rental and sale cost breakdowns.
      </p>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {[
          {
            title: 'Trust First',
            text: 'Every listing clearly separates verified details and builder-provided data. Missing fees are labelled Unavailable.',
          },
          {
            title: 'Verified Media',
            text: 'Inspect real property photographs, walkthrough videos, floor plans, and exact map locations submitted by verified builders.',
          },
          {
            title: 'Three Unified Portals',
            text: 'Purpose-built workflows for customers discovering homes, builders submitting listings, and admins approving every property.',
          },
        ].map((c) => (
          <div key={c.title} className="glass-panel rounded-2xl p-6">
            <h2 className="font-serif text-2xl text-gold-light">{c.title}</h2>
            <p className="mt-2 text-xs leading-relaxed text-stone">{c.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { submitEnquiry } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEnquiry({ name, email, phone, message, property_title: 'General Advisory' });
    setSent(true);
    setName('');
    setEmail('');
    setPhone('');
    setMessage('');
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-2">
      <div>
        <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-gold">
          Private Advisory
        </span>
        <h1 className="mt-3 font-serif text-5xl text-ivory">Contact AAVASA</h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-stone">
          Submit a real enquiry below and it will be saved directly to the AAVASA database for our team to review.
        </p>
        <div className="mt-8 space-y-4 text-xs text-ivory/85">
          <div className="flex items-center gap-3">
            <Mail className="h-4 w-4 text-gold" /> Configure business email in site settings
          </div>
          <div className="flex items-center gap-3">
            <Phone className="h-4 w-4 text-gold" /> Configure business phone in site settings
          </div>
          <div className="flex items-center gap-3">
            <MapPin className="h-4 w-4 text-gold" /> Configure office address in site settings
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel-gold rounded-2xl p-7 space-y-4">
        <h2 className="font-serif text-2xl text-ivory">Send a Message</h2>
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="input-luxury" />
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="input-luxury" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional)" className="input-luxury" />
        <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How can we assist you?" className="input-luxury" />
        <button type="submit" className="btn-gold w-full">Submit Message</button>
        {sent && (
          <p className="text-center text-xs text-gold-light">
            Thank you — your enquiry has been recorded.
          </p>
        )}
      </form>
    </div>
  );
}

export function SupportPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'faq';

  return (
    <div className="mx-auto max-w-4xl px-6 py-14">
      <h1 className="font-serif text-4xl text-ivory">Help &amp; Documentation</h1>
      <div className="mt-6 flex flex-wrap gap-2 border-b border-ivory/[0.08] pb-4">
        {[
          { id: 'faq', label: 'FAQs' },
          { id: 'privacy', label: 'Privacy Policy' },
          { id: 'terms', label: 'Terms & Conditions' },
          { id: 'guidelines', label: 'Listing Guidelines' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setParams({ tab: t.id })}
            className={`rounded-full px-4 py-1.5 text-xs transition ${
              tab === t.id ? 'bg-gold font-medium text-obsidian' : 'border border-ivory/15 text-stone hover:text-ivory'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="glass-panel mt-7 rounded-2xl p-6 text-sm leading-relaxed text-ivory/80 space-y-4">
        {tab === 'faq' && (
          <>
            <div>
              <h3 className="font-serif text-xl text-gold-light">How do listings appear on AAVASA?</h3>
              <p className="mt-1 text-xs text-stone">
                No fake listings are pre-loaded. Only real properties submitted by Admin-verified builders and approved in the Admin Review Queue are published.
              </p>
            </div>
            <div>
              <h3 className="font-serif text-xl text-gold-light">How do I inspect a property&apos;s location and pricing?</h3>
              <p className="mt-1 text-xs text-stone">
                Open any approved property to view its full photo gallery, video, floor plan, transparent rent/sale cost breakdown, map pin, and verified builder contact details.
              </p>
            </div>
          </>
        )}
        {tab === 'privacy' && (
          <p className="text-xs text-stone">
            AAVASA stores demo authentication tokens locally in your browser and user data strictly in your local SQLite database. Personal contact information is never exposed across other customer accounts.
          </p>
        )}
        {tab === 'terms' && (
          <p className="text-xs text-stone">
            This repository is a functional development showcase. Do not enter sensitive production credentials or real financial payment data.
          </p>
        )}
        {tab === 'guidelines' && (
          <p className="text-xs text-stone">
            Builders must accurately declare carpet area, rental deposits, maintenance, brokerage, and media provenance. Unverified listings remain queued until approved by an administrator.
          </p>
        )}
      </div>
    </div>
  );
}
