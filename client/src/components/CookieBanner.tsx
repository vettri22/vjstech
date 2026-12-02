import React, { useState } from 'react';
import { Cookie, ShieldCheck, ChevronDown, ChevronUp, Lock } from 'lucide-react';

interface CookieBannerProps {
  hasAccepted: boolean;
  onAccept: () => void;
}

export const CookieBanner: React.FC<CookieBannerProps> = ({ hasAccepted, onAccept }) => {
  const [showDetails, setShowDetails] = useState(false);

  if (hasAccepted) return null;

  const handleAccept = () => {
    localStorage.setItem('vjs_cookie_consent', 'accepted');
    onAccept();
    // Dynamically inject GA4 if configured
    if (!document.querySelector('script[src*="googletagmanager"]')) {
      const gaScript = document.createElement('script');
      gaScript.async = true;
      gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-VJSTECH001';
      document.head.appendChild(gaScript);
      if (typeof (window as any).gtag === 'function') {
        (window as any).gtag('config', 'G-VJSTECH001', { anonymize_ip: true });
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-gate-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#050505]/95 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#27273A] bg-[#0B0B0E] text-[#F1F5F9] shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-[#3B0A6B]/40 border border-[#3B0A6B] text-[#00E5FF] shrink-0">
            <Cookie className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
              <Lock className="w-3 h-3" />
              <span>VJS TECH • Cookie &amp; Privacy Gate</span>
            </div>
            <h2 id="cookie-gate-title" className="text-xl font-bold tracking-tight text-white">
              Accept Cookies to View Website
            </h2>
          </div>
        </div>

        <p className="text-sm text-[#94A3B8] leading-relaxed">
          To protect your session security and ensure proper functionality of the VJS TECH platform,
          client portal authentication, and performance analytics, please accept our cookie policy
          before entering the website.
        </p>

        {/* Expandable Cookie & Privacy Summary */}
        <div className="rounded-xl border border-[#1F1F2B] bg-[#111116] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDetails(prev => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-mono text-[#CBD5E1] hover:bg-[#181822] transition-colors"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00E5FF]" />
              View Cookie &amp; Privacy Details
            </span>
            {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showDetails && (
            <div className="px-4 pb-4 pt-1 space-y-2.5 text-xs text-[#94A3B8] border-t border-[#1F1F2B]">
              <div>
                <strong className="text-white">1. Essential Security Cookies:</strong> Required for
                JWT authentication, admin/client portal access, CSRF protection, and theme/language preferences.
              </div>
              <div>
                <strong className="text-white">2. Performance Analytics:</strong> Anonymized traffic
                metrics to evaluate platform speed and reliability. Zero third-party ad trackers or data selling.
              </div>
              <div>
                <strong className="text-white">3. Data Protection:</strong> All enquiries and client
                records are stored securely with strict access isolation.
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#1F1F2B]">
          <span className="text-[11px] font-mono text-[#64748B]">
            Consent is required to access VJS TECH
          </span>
          <button
            type="button"
            onClick={handleAccept}
            className="px-6 py-2.5 text-sm font-bold text-[#050505] bg-[#00E5FF] hover:bg-[#33EBFF] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] shadow-lg"
          >
            Accept Cookies &amp; Enter Website
          </button>
        </div>
      </div>
    </div>
  );
};
