import React from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';

const Privacy: React.FC = () => (
  <div className="bg-white dark:bg-slate-950 min-h-screen pt-16 pb-24 transition-colors duration-300">
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 text-brand-600 dark:text-brand-400 mb-4">
        <Shield className="h-6 w-6" />
        <span className="text-sm font-bold uppercase tracking-wider">Legal</span>
      </div>
      <h1 className="text-4xl font-bold text-slate-900 dark:text-white mb-8">Privacy Policy</h1>
      <div className="prose prose-slate dark:prose-invert max-w-none space-y-6 text-slate-600 dark:text-slate-300 text-[15px] leading-relaxed">
        <p><em>Last updated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</em></p>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">Who we are</h2>
          <p>Toluene Tech is an independent technology studio based in Lagos, Nigeria. We can be reached at <a href="mailto:toluenetech@gmail.com" className="text-brand-600 dark:text-brand-400 hover:underline">toluenetech@gmail.com</a>.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">What we collect</h2>
          <p>When you submit a project enquiry via the Start a Project or Contact form, we collect your name, email address, and the message you send. If you initiate a WhatsApp chat, WhatsApp processes that conversation under their own terms.</p>
          <p>Our AI Lab stores conversations locally in your browser only — nothing you type there is saved to our servers beyond the duration of the request unless you explicitly opt in.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">How we use it</h2>
          <ul className="list-disc pl-6 space-y-1">
            <li>To respond to your enquiry about a project.</li>
            <li>To send you a proposal, invoice, or project updates if we begin work together.</li>
            <li>To improve the website (anonymised analytics only).</li>
          </ul>
          <p className="mt-3">We do not sell, rent, or share your personal data with third parties for marketing. Client project data is only shared with subcontractors who are directly delivering your work (e.g. hosting providers) and who are bound by equivalent confidentiality obligations.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">Cookies</h2>
          <p>This site uses a single localStorage entry to remember your light/dark theme preference. We do not use advertising cookies. Vercel and Cloudflare (our hosting providers) collect standard server logs (IP, user agent) for security and rate-limiting.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">Your rights (NDPR &amp; GDPR)</h2>
          <p>You may request access to, correction of, or deletion of any personal data we hold about you at any time. Email <a href="mailto:toluenetech@gmail.com" className="text-brand-600 dark:text-brand-400 hover:underline">toluenetech@gmail.com</a> and we will respond within one business day.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-8 mb-3">Data retention</h2>
          <p>Enquiry emails are retained for up to 24 months after the last message so we can refer back to prior conversations with repeat clients. If you'd like yours deleted earlier, just ask. Invoices and records required for Nigerian tax compliance are retained for 6 years.</p>
        </section>
      </div>
      <div className="mt-10">
        <Link to="/contact" className="text-brand-600 dark:text-brand-400 hover:underline">← Back to Contact</Link>
      </div>
    </div>
  </div>
);

export default Privacy;
