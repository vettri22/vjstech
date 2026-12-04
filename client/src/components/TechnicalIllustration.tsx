import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Globe,
  ShoppingBag,
  Smartphone,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Star,
} from 'lucide-react';

interface SolutionOption {
  id: string;
  tabLabel: string;
  title: string;
  serviceQuery: string;
  summary: string;
  benefits: string[];
  idealFor: string;
  icon: React.ReactNode;
}

const SOLUTIONS: SolutionOption[] = [
  {
    id: 'website',
    tabLabel: 'Website',
    title: 'Professional Business Website',
    serviceQuery: 'Web Development',
    summary: 'Make a strong first impression online so customers can trust your brand and contact you easily.',
    benefits: [
      'Works smoothly on mobile phones, tablets & laptops',
      'Easy for customers to find you on Google Search',
      'WhatsApp, phone & enquiry form connected directly',
    ],
    idealFor: 'Shops, Agencies, Clinics, Consultants & Startups',
    icon: <Globe className="w-5 h-5" />,
  },
  {
    id: 'store',
    tabLabel: 'Online Store',
    title: 'Online Shop (E-Commerce)',
    serviceQuery: 'E-Commerce Development',
    summary: 'Sell your products 24/7 with product galleries, cart, and safe online payments.',
    benefits: [
      'Clean product catalog with categories & search',
      'Shopping cart, wishlist & Razorpay / UPI checkout',
      'Simple Admin Panel to add products & track orders',
    ],
    idealFor: 'Boutiques, Retail Brands, Food & Product Sellers',
    icon: <ShoppingBag className="w-5 h-5" />,
  },
  {
    id: 'app',
    tabLabel: 'Custom App',
    title: 'Web & Mobile Applications',
    serviceQuery: 'Full-Stack Web Applications',
    summary: 'Manage your customers, bookings, staff, or students from one secure dashboard.',
    benefits: [
      'Private login portals for your clients & team',
      'Live progress tracking, billing & file sharing',
      'Built around your exact daily business workflow',
    ],
    idealFor: 'Growing Businesses, Service Teams & Institutions',
    icon: <Smartphone className="w-5 h-5" />,
  },
  {
    id: 'ai',
    tabLabel: 'Smart AI',
    title: 'AI & Time-Saving Automation',
    serviceQuery: 'AI-Assisted Solutions',
    summary: 'Save hours every week with smart tools that answer questions, analyze data, and create reports.',
    benefits: [
      'Smart dashboards that turn raw numbers into clear charts',
      'Automated PDF reports, certificates & notifications',
      'Custom AI assistants trained for your business needs',
    ],
    idealFor: 'Education, Energy, Security & Modern Teams',
    icon: <Sparkles className="w-5 h-5" />,
  },
];

export const TechnicalIllustration: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('website');
  const active = SOLUTIONS.find(s => s.id === activeId) || SOLUTIONS[0];

  return (
    <div className="relative rounded-2xl border border-vjs-strong bg-vjs-surface p-5 sm:p-6 shadow-xl overflow-hidden space-y-5">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-vjs-subtle">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
            Interactive Guide
          </span>
          <h2 className="text-base sm:text-lg font-bold text-vjs-primary">
            What We Can Build For You
          </h2>
        </div>
        <span className="text-[11px] px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-medium">
          100% Custom Built
        </span>
      </div>

      {/* Interactive Category Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="tablist" aria-label="Solution types">
        {SOLUTIONS.map(item => {
          const isSelected = item.id === active.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(item.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                isSelected
                  ? 'bg-[#6250A0] text-white dark:bg-[#FFC928] dark:text-[#1C1D20] shadow-md'
                  : 'bg-vjs-surface-elevated border border-vjs-subtle text-vjs-secondary hover:text-vjs-primary hover:border-[#6250A0]/40 dark:hover:border-[#FFC928]/40'
              }`}
            >
              {item.icon}
              <span>{item.tabLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Solution Plain-English Card */}
      <div className="p-5 rounded-xl border border-vjs-subtle bg-vjs-surface-elevated space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#6250A0]/10 dark:bg-[#FFC928]/15 text-[#6250A0] dark:text-[#FFC928] border border-[#6250A0]/35 dark:border-[#FFC928]/40 shrink-0">
            {active.icon}
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-vjs-primary">{active.title}</h3>
            <p className="text-xs sm:text-sm text-vjs-secondary leading-relaxed">
              {active.summary}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-vjs-subtle">
          {active.benefits.map((benefit, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-vjs-primary">
              <CheckCircle2 className="w-4 h-4 text-[#6250A0] dark:text-[#FFC928] shrink-0 mt-0.5" />
              <span>{benefit}</span>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-vjs-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-vjs-muted">
            <span className="font-semibold text-vjs-secondary">Best for:</span> {active.idealFor}
          </div>
          <Link
            to={`/contact?service=${encodeURIComponent(active.serviceQuery)}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6250A0] dark:text-[#FFC928] hover:underline"
          >
            <span>Get a Free Quote</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Trust Strip */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex -space-x-2">
            {['VU', 'JP', 'VV', 'KY', 'SK'].map((init, i) => (
              <div
                key={init}
                className={`w-7 h-7 rounded-lg border-2 border-[var(--bg-surface)] flex items-center justify-center text-[10px] font-bold ${
                  i === 0
                    ? 'bg-[#6250A0] text-white dark:bg-[#FFC928] dark:text-[#1C1D20]'
                    : 'bg-vjs-surface-elevated text-vjs-primary'
                }`}
              >
                {init}
              </div>
            ))}
          </div>
          <span className="text-vjs-secondary text-xs font-medium">
            Direct 5-member founder team
          </span>
        </div>

        <div className="flex items-center gap-1 text-amber-500 font-semibold text-xs">
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span className="text-vjs-primary">100% Custom Code</span>
        </div>
      </div>
    </div>
  );
};
