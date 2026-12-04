import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  Cpu,
  Database,
  Globe,
  Layers,
  Lock,
  Smartphone,
  Workflow,
  CheckCircle2,
  ShieldCheck,
  ExternalLink,
  Maximize2,
  Images,
  Star,
  Quote,
} from 'lucide-react';
import { TechnicalIllustration } from '../components/TechnicalIllustration';
import { servicesData } from '../data/servicesData';
import { portfolioData } from '../data/portfolioData';
import { useLanguage } from '../context/LanguageContext';
import { ImageLightboxModal } from '../components/ImageLightboxModal';

export const Home: React.FC = () => {
  const { t } = useLanguage();
  const [projectsList, setProjectsList] = React.useState<any[]>(portfolioData);
  const [reviews, setReviews] = React.useState<any[]>([]);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxImages, setLightboxImages] = React.useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = React.useState(0);
  const [lightboxTitle, setLightboxTitle] = React.useState('');

  const openLightbox = (images: string[], index = 0, title = '') => {
    if (!images || images.length === 0) return;
    setLightboxImages(images);
    setLightboxIndex(index);
    setLightboxTitle(title);
    setLightboxOpen(true);
  };

  React.useEffect(() => {
    fetch('/api/portfolio')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && data.projects && data.projects.length > 0) {
          const merged = portfolioData.map(staticP => {
            const dynamicMatch = data.projects.find(
              (dp: any) => dp.slug === staticP.slug || dp.title?.toLowerCase() === staticP.name?.toLowerCase()
            );
            if (dynamicMatch) {
              return {
                ...staticP,
                ...dynamicMatch,
                role: dynamicMatch.role || staticP.role || 'Full Stack Developer',
                results: dynamicMatch.results || staticP.results,
                shortDesc: dynamicMatch.short_desc || staticP.shortDesc,
                completionDate: dynamicMatch.completion_date || dynamicMatch.completionDate || staticP.completionDate || 'Delivered',
                previewUrl: dynamicMatch.project_url || dynamicMatch.projectUrl || staticP.previewUrl,
                previewImage: dynamicMatch.cover_image || dynamicMatch.coverImage || staticP.previewImage,
                gallery_images: dynamicMatch.gallery_images || staticP.gallery_images || [],
              };
            }
            return staticP;
          });
          setProjectsList(merged);
        }
      })
      .catch(err => {
        console.warn('Home live portfolio fallback:', err);
      });

    fetch('/api/reviews')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && Array.isArray(data.reviews)) {
          setReviews(data.reviews);
        }
      })
      .catch(() => {});
  }, []);

  // Icons map for service categories
  const getServiceIcon = (id: string) => {
    switch (id) {
      case 'web-dev':
        return <Globe className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'full-stack':
        return <Code2 className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'ui-ux':
        return <Layers className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'ai-solutions':
        return <Cpu className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'database-dev':
        return <Database className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'automation-tools':
        return <Workflow className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'cybersecurity':
        return <Lock className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      case 'mobile-apps':
        return <Smartphone className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
      default:
        return <Code2 className="w-5 h-5 text-[#6250A0] dark:text-[#FFC928]" />;
    }
  };

  const processSteps = [
    { num: '01', title: t.process.step1, desc: t.process.step1Desc },
    { num: '02', title: t.process.step2, desc: t.process.step2Desc },
    { num: '03', title: t.process.step3, desc: t.process.step3Desc },
    { num: '04', title: t.process.step4, desc: t.process.step4Desc },
    { num: '05', title: t.process.step5, desc: t.process.step5Desc },
    { num: '06', title: t.process.step6, desc: t.process.step6Desc },
  ];

  const whyChooseUs = [
    {
      title: 'Solutions Tailored to the Problem',
      desc: 'We do not sell cookie-cutter templates. Every architecture is chosen specifically around your project scale, data model, and user constraints.',
    },
    {
      title: 'Clear, Direct Communication',
      desc: 'Work directly with the technical engineers building your software. Clear milestone tracking, documented contracts, and zero jargon.',
    },
    {
      title: 'Thoughtful UI/UX Engineering',
      desc: 'Intuitive user flows, editorial typography, accessible color contrast (WCAG 2.2 AA target), and interfaces that look refined in both dark and light themes.',
    },
    {
      title: 'Maintainable, Clean Codebases',
      desc: 'Type-safe TypeScript, modular component hierarchies, parameterized queries, and documentation so your in-house team can maintain the code effortlessly.',
    },
    {
      title: 'Security-Conscious Implementation',
      desc: 'Zero-trust architecture, parameterized database calls against SQLi, rate limiting, and server-side authorization guards against IDOR attacks.',
    },
    {
      title: 'Transparent Scope & Quotations',
      desc: 'Detailed milestone specifications, fixed upfront deliverables, and unambiguous refund and cancellation policies.',
    },
  ];

  return (
    <div className="space-y-24 sm:space-y-32 py-10 sm:py-16">
      {/* 1. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            {/* Agency Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-vjs-subtle bg-vjs-surface text-xs font-mono text-vjs-secondary">
              <span className="w-2 h-2 rounded-full bg-[#6250A0] dark:bg-[#FFC928]" />
              <span>{t.hero.badge}</span>
            </div>

            {/* Headline */}
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-vjs-primary leading-[1.12]">
              {t.hero.headline}
            </h1>

            {/* Supporting Copy */}
            <p className="text-base sm:text-lg text-vjs-secondary max-w-2xl leading-relaxed">
              {t.hero.subheadline}
            </p>

            {/* CTAs */}
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#6250A0] hover:bg-[#52428B] text-white dark:bg-[#FFC928] dark:hover:bg-[#FFD557] dark:text-[#1C1D20] font-bold text-sm tracking-wide shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6250A0] dark:ring-[#FFC928]"
              >
                <span>{t.hero.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/work"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-vjs-strong bg-vjs-surface hover:bg-vjs-surface-hover text-vjs-primary font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6250A0] dark:ring-[#FFC928]"
              >
                <span>{t.hero.ctaSecondary}</span>
              </Link>
            </div>

            {/* Clear Trust Points */}
            <div className="pt-6 grid grid-cols-3 gap-4 border-t border-vjs-subtle text-xs text-vjs-muted">
              <div>
                <span className="text-vjs-primary font-bold block">Built From Scratch</span>
                <span>Tailored to your exact needs</span>
              </div>
              <div>
                <span className="text-vjs-primary font-bold block">Direct Makers</span>
                <span>Talk straight to the team</span>
              </div>
              <div>
                <span className="text-vjs-primary font-bold block">100% Ownership</span>
                <span>You own all source code</span>
              </div>
            </div>
          </div>

          {/* Interactive Plain-English Studio Showcase */}
          <div className="lg:col-span-6">
            <TechnicalIllustration />
          </div>
        </div>

        {/* Who We Help Strip */}
        <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Local Shops & Brands',
              desc: 'Get a modern website or online store so customers can order and contact you easily.',
            },
            {
              title: 'Startups & Founders',
              desc: 'Turn your new idea into a real, working web or mobile product ready for users.',
            },
            {
              title: 'Growing Businesses',
              desc: 'Replace messy spreadsheets with one clean dashboard for staff, clients, and billing.',
            },
            {
              title: 'Colleges & Institutions',
              desc: 'Build learning portals, student dashboards, automated PDF certificates, and AI tools.',
            },
          ].map((item, i) => (
            <div
              key={i}
              className="p-4 rounded-xl border border-vjs-subtle bg-vjs-surface hover:border-[#6250A0]/40 dark:hover:border-[#FFC928]/40 transition-colors space-y-1.5"
            >
              <div className="text-xs font-bold text-[#6250A0] dark:text-[#FFC928]">{item.title}</div>
              <p className="text-xs text-vjs-secondary leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. SERVICES OVERVIEW SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-vjs-subtle">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
              <span>Core Disciplines</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
              {t.services.sectionTitle}
            </h2>
            <p className="text-sm sm:text-base text-vjs-secondary">
              {t.services.sectionSubtitle}
            </p>
          </div>
          <Link
            to="/services"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#6250A0] dark:text-[#FFC928] hover:underline"
          >
            <span>{t.services.viewAll}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Editorial Layout for Services */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {servicesData.slice(0, 6).map(service => (
            <div
              key={service.id}
              className="group p-6 rounded-2xl border border-vjs-subtle bg-vjs-surface hover:border-[#6250A0] dark:border-[#FFC928]/50 transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="w-10 h-10 rounded-xl bg-vjs-surface-elevated border border-vjs-subtle flex items-center justify-center">
                  {getServiceIcon(service.id)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-vjs-primary group-hover:text-[#6250A0] dark:text-[#FFC928] transition-colors">
                    {service.title}
                  </h3>
                  <p className="mt-2 text-xs text-vjs-secondary line-clamp-3 leading-relaxed">
                    {service.shortDescription}
                  </p>
                </div>

                {/* Key Deliverables Bullet Preview */}
                <div className="pt-2 border-t border-vjs-subtle space-y-1.5">
                  <span className="text-[11px] font-mono text-vjs-muted uppercase tracking-wider">
                    Highlights:
                  </span>
                  {service.deliverables.slice(0, 2).map((del, idx) => (
                    <div key={idx} className="flex items-start gap-1.5 text-xs text-vjs-secondary">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#6250A0] dark:text-[#FFC928] shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{del}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-vjs-subtle flex items-center justify-between">
                <Link
                  to={`/services/${service.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-vjs-primary group-hover:text-[#6250A0] dark:text-[#FFC928] transition-colors"
                >
                  <span>{t.services.exploreService}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/contact"
                  className="text-xs text-vjs-muted hover:text-vjs-primary font-mono transition-colors"
                >
                  Enquire →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. SELECTED WORK SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-vjs-subtle">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
              <span>Verified Case Studies</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
              Engineering in Practice
            </h2>
            <p className="text-sm sm:text-base text-vjs-secondary">
              Real projects built with modern architectures, transparent challenges, and verified technical outcomes.
            </p>
          </div>
          <Link
            to="/work"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#6250A0] dark:text-[#FFC928] hover:underline"
          >
            <span>Explore All Projects</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {projectsList.slice(0, 3).map(project => (
            <article
              key={project.id || project.slug}
              className="p-6 rounded-2xl border border-vjs-subtle bg-vjs-surface hover:border-[#6250A0] dark:border-[#FFC928]/40 transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                {/* Project Screenshot & Gallery Preview (renders if images exist) */}
                {(() => {
                  const projectImages: string[] = Array.isArray(project.gallery_images) && project.gallery_images.length > 0
                    ? project.gallery_images
                    : (() => {
                        const single = (project.cover_image || project.coverImage || project.previewImage || '').trim();
                        return single ? [single] : [];
                      })();
                  const mainImg = projectImages[0];
                  if (!mainImg) return null;

                  return (
                    <div className="space-y-2">
                      <div
                        onClick={() => openLightbox(projectImages, 0, project.title || project.name)}
                        className="group relative aspect-video w-full rounded-xl overflow-hidden border border-vjs-subtle bg-vjs-surface-elevated cursor-pointer"
                        title="Click to preview in full screen"
                        role="button"
                        tabIndex={0}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            openLightbox(projectImages, 0, project.title || project.name);
                          }
                        }}
                      >
                        <img
                          src={mainImg}
                          alt={`${project.name || project.title} interface preview`}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                        {/* Hover Overlay */}
                        <div className="absolute inset-0 bg-[#1C1D20]/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 text-white font-mono text-xs">
                          <Maximize2 className="w-4 h-4 text-[#6250A0] dark:text-[#FFC928]" />
                          <span className="font-semibold text-[#6250A0] dark:text-[#FFC928]">Click to Expand</span>
                        </div>
                        {/* Multiple Images Indicator Badge */}
                        {projectImages.length > 1 && (
                          <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-[#1C1D20]/85 backdrop-blur-sm border border-vjs-subtle text-[11px] font-mono text-vjs-primary flex items-center gap-1.5 shadow-md">
                            <Images className="w-3.5 h-3.5 text-[#6250A0] dark:text-[#FFC928]" />
                            <span>{projectImages.length} Photos</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#6250A0]/10 dark:bg-[#FFC928]/15 dark:bg-[#6250A0]/10 dark:bg-[#FFC928]/15 text-[#5B21B6] dark:text-[#6250A0] dark:text-[#FFC928] border border-[#6250A0] dark:border-[#FFC928]/30 dark:border-[#6250A0] dark:border-[#FFC928]/50">
                    {project.category}
                  </span>
                  <span className="text-[11px] font-mono text-vjs-muted">
                    {project.completionDate}
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-mono text-vjs-muted mb-1">
                    Role: <span className="text-[#6250A0] dark:text-[#FFC928] font-medium">{project.role}</span>
                  </div>
                  <h3 className="text-lg font-bold text-vjs-primary">
                    <Link to={`/work/${project.slug}`} className="hover:text-[#6250A0] dark:text-[#FFC928] transition-colors">
                      {project.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-xs text-vjs-secondary line-clamp-3 leading-relaxed">
                    {project.shortDesc}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-vjs-surface-elevated border border-vjs-subtle text-xs space-y-1">
                  <div className="font-semibold text-vjs-primary">Technical Outcome:</div>
                  <div className="text-vjs-secondary line-clamp-2">{project.results}</div>
                </div>

                {/* Tech tags */}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {project.technologies.slice(0, 4).map((tech: string) => (
                    <span
                      key={tech}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-vjs-surface-elevated text-vjs-secondary border border-vjs-subtle"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-vjs-subtle flex flex-wrap items-center justify-between gap-3">
                <Link
                  to={`/work/${project.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6250A0] dark:text-[#FFC928] hover:underline"
                >
                  <span>Case Study</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                <div className="flex items-center gap-3">
                  <a
                    href={project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-vjs-secondary hover:text-[#6250A0] dark:text-[#FFC928] font-mono transition-colors"
                    title="View GitHub Repository"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                    </svg>
                    <span>GitHub</span>
                  </a>

                  {(() => {
                    const preview = (project.project_url || project.projectUrl || project.previewUrl || '').trim();
                    const hasPreview = preview.length > 0 && preview !== '#';
                    return hasPreview ? (
                      <a
                        href={preview}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6250A0] dark:text-[#FFC928] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Live Preview</span>
                      </a>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 text-xs text-vjs-muted cursor-not-allowed opacity-60"
                        title="Website preview link will be added soon"
                        aria-disabled="true"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Preview Pending</span>
                      </span>
                    );
                  })()}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 4. HOW WE WORK (DELIVERY PROCESS) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3 pb-12 border-b border-vjs-subtle">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
            <span>{t.process.badge}</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
            {t.process.title}
          </h2>
          <p className="text-sm sm:text-base text-vjs-secondary">
            {t.process.subtitle}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {processSteps.map((step, idx) => (
            <div
              key={idx}
              className="p-6 rounded-2xl border border-vjs-subtle bg-vjs-surface space-y-3 relative overflow-hidden"
            >
              <div className="text-2xl font-mono font-bold text-[#6250A0] dark:text-[#FFC928]/60">
                {step.num}
              </div>
              <h3 className="text-base font-bold text-vjs-primary">
                {step.title}
              </h3>
              <p className="text-xs text-vjs-secondary leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. WHY WORK WITH VJS TECH? */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3 pb-12 border-b border-vjs-subtle">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
            <span>Engineering Principles</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
            Why Work With VJS TECH?
          </h2>
          <p className="text-sm sm:text-base text-vjs-secondary">
            Transparent processes, direct engineering collaboration, and software engineered for longevity.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {whyChooseUs.map((item, idx) => (
            <div
              key={idx}
              className="p-6 rounded-2xl border border-vjs-subtle bg-vjs-surface space-y-2.5"
            >
              <div className="w-8 h-8 rounded-lg bg-[#6250A0]/10 dark:bg-[#FFC928]/15 dark:bg-[#6250A0]/10 dark:bg-[#FFC928]/15 border border-[#6250A0] dark:border-[#FFC928]/30 dark:border-[#6250A0] dark:border-[#FFC928]/40 flex items-center justify-center text-[#6250A0] dark:text-[#FFC928]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-vjs-primary">
                {item.title}
              </h3>
              <p className="text-xs text-vjs-secondary leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. FINAL CONVERSION SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative rounded-3xl border border-vjs-subtle bg-gradient-to-br from-vjs-surface via-vjs-surface-elevated to-[#6D28D9]/10 dark:to-[#3B0A6B]/20 p-8 sm:p-14 overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md border border-vjs-subtle bg-vjs-surface text-xs font-mono text-[#6250A0] dark:text-[#FFC928]">
              <span>Next Steps</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
              Have a project in mind?
            </h2>
            <p className="text-sm sm:text-base text-vjs-secondary leading-relaxed">
              Tell us what you want to build. We will review your technical requirements and discuss the architecture, milestone scope, and quotation.
            </p>
            <div className="pt-2 flex flex-wrap gap-4">
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#6250A0] hover:bg-[#52428B] text-white dark:bg-[#FFC928] dark:hover:bg-[#FFD557] dark:text-[#1C1D20] font-bold text-sm tracking-wide shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6250A0] dark:ring-[#FFC928]"
              >
                <span>Start a Project</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/team"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-vjs-strong bg-vjs-surface hover:bg-vjs-surface-hover text-vjs-primary font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6250A0] dark:ring-[#FFC928]"
              >
                <span>Meet the Team</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. VERIFIED CLIENT REVIEWS (CINEMATIC MOVING SHOWCASE) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-vjs-subtle">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#6250A0] dark:text-[#FFC928]">
              <Star className="w-3.5 h-3.5 fill-current" />
              <span>Verified Client Feedback</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-vjs-primary">
              What Our Clients Say
            </h2>
            <p className="text-sm text-vjs-secondary">
              Authentic reviews published directly by verified VJS TECH clients.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#6250A0] dark:text-[#FFC928] hover:underline shrink-0"
          >
            <span>Client Portal Review</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {reviews.length === 0 ? (
          <div className="p-8 rounded-2xl border border-vjs-subtle bg-vjs-surface text-center space-y-2">
            <p className="text-sm text-vjs-secondary">
              Verified client reviews will appear here as projects are delivered.
            </p>
            <p className="text-xs font-mono text-vjs-muted">
              Have an active client account? Sign in to the Client Portal to post your review.
            </p>
          </div>
        ) : (
          <div className="relative overflow-hidden vjs-marquee-container py-2">
            {/* Cinematic edge fade masks */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-20 z-10 bg-gradient-to-r from-[var(--bg-main)] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-20 z-10 bg-gradient-to-l from-[var(--bg-main)] to-transparent" />

            <div className="vjs-marquee-track gap-6">
              {[...reviews, ...reviews, ...(reviews.length < 3 ? [...reviews, ...reviews] : [])].map((rev, idx) => (
                <article
                  key={`${rev.id}-${idx}`}
                  className="w-[320px] sm:w-[380px] shrink-0 p-6 rounded-2xl border border-vjs-subtle bg-vjs-surface hover:border-[#6250A0] dark:border-[#FFC928]/50 transition-all duration-300 shadow-lg relative overflow-hidden group flex flex-col justify-between space-y-4"
                >
                  <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full bg-[#6250A0] dark:bg-[#FFC928]/5 dark:bg-[#6250A0]/10 dark:bg-[#FFC928]/15 blur-2xl group-hover:bg-[#6250A0] dark:bg-[#FFC928]/20 transition-colors" />

                  <div className="space-y-3 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-vjs-muted'
                            }`}
                          />
                        ))}
                      </div>
                      <Quote className="w-4 h-4 text-[#6250A0] dark:text-[#FFC928]/60" />
                    </div>

                    <p className="text-xs sm:text-sm text-vjs-secondary leading-relaxed line-clamp-4">
                      &ldquo;{rev.review_text}&rdquo;
                    </p>
                  </div>

                  <div className="pt-3 border-t border-vjs-subtle flex items-center justify-between gap-2 relative z-10">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-vjs-primary truncate">
                        {rev.client_name}
                      </div>
                      <div className="text-[11px] font-mono text-vjs-muted truncate">
                        {rev.organization || 'Verified Client'}
                        {rev.project_name ? ` • ${rev.project_name}` : ''}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#008899]/10 dark:bg-[#6250A0]/10 dark:bg-[#FFC928]/15 text-[#6250A0] dark:text-[#FFC928] border border-[#6250A0] dark:border-[#FFC928]/30 dark:border-[#6250A0] dark:border-[#FFC928]/30 shrink-0">
                      Verified
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Fullscreen Interactive Lightbox Modal */}
      <ImageLightboxModal
        isOpen={lightboxOpen}
        images={lightboxImages}
        initialIndex={lightboxIndex}
        projectTitle={lightboxTitle}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
};
