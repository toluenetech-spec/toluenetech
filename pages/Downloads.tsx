import React from 'react';
import { FileText, Briefcase, FileSpreadsheet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SectionHeading } from '../components/UI';

const Downloads: React.FC = () => {
  const resources = [
    {
      title: 'Brand Overview',
      description: 'A concise overview of Toluene Tech — services, process, and recent work. Sent as a short PDF on request.',
      icon: Briefcase,
      cta: 'Request by email',
      to: '/contact?subject=Brand%20overview',
    },
    {
      title: 'Portfolio Highlights',
      description: 'Curated selection of recent web, app, design, video and AI work with client outcomes.',
      icon: FileText,
      cta: 'View portfolio',
      to: '/portfolio',
    },
    {
      title: 'Pricing Guide',
      description: 'Transparent starting prices for standard packages — websites, apps, design retainers, and AI integrations.',
      icon: FileSpreadsheet,
      cta: 'See pricing',
      to: '/pricing',
    },
  ];

  return (
    <div className="pt-12 pb-24 min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading title="Resources" subtitle="Downloads & guides" />
        <p className="mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-400">
          We don't gate content behind email forms, but our branded PDFs (case studies, capability statement) are updated per-request so they stay current. Tell us what you need and we'll send it personally.
        </p>

        <div className="mt-10 grid gap-4">
          {resources.map((res, idx) => (
            <div
              key={idx}
              className="tt-glass flex flex-col items-start gap-4 rounded-xl p-6 transition-all hover:shadow-md sm:flex-row sm:items-center"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-500/10">
                <res.icon className="h-6 w-6 text-brand-600 dark:text-brand-400" />
              </div>
              <div className="flex-grow">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{res.title}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{res.description}</p>
              </div>
              <Link
                to={res.to}
                className="tt-btn tt-btn-primary shrink-0"
              >
                {res.cta}
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-12 text-center text-sm text-slate-500 dark:text-slate-400">
          <p>Need a specific case study or capability deck? <Link to="/contact" className="text-brand-600 dark:text-brand-400 hover:underline">Tell us what you're looking for</Link>.</p>
        </div>
      </div>
    </div>
  );
};

export default Downloads;
