import { Calendar, ShieldCheck, UserCheck } from 'lucide-react';
import { getText, WELCOME_PRISM_IMAGE } from '../lib/i18n';
import type { Language } from '../lib/types';
import { AlfanixLogo } from './AlfanixLogo';

interface AboutViewProps {
  language: Language;
}

export function AboutView({ language }: AboutViewProps) {
  const t = getText(language);

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Hero attribution card */}
        <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0B111B] shadow-sm">
          <img
            src={WELCOME_PRISM_IMAGE}
            alt="ALFINIX AI optical glass prism"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#07131A]/95 via-[#0B1924]/85 to-[#0D9488]/30" />
          <div className="relative z-10 p-7 sm:p-10 space-y-4 max-w-2xl">
            <AlfanixLogo size={42} showWordmark forceLightText />
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-tight">
              {t.about.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed">
              {t.about.subtitle}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-teal-200">
              <span>{t.about.foundedLabel}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-200 font-normal">{t.about.createdLabel}</span>
            </div>
          </div>
        </div>

        {/* Key attribution details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-teal-600 dark:text-teal-300">
              <UserCheck className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.about.ownershipTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.about.ownershipBody}
            </p>
            <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.07] space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span>{language === 'sw' ? 'Mwanzilishi na Mmiliki:' : 'Founder & Owner:'}</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">ALFAN MUDI</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{t.about.createdLabel}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-6 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-sky-600 dark:text-sky-300">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.about.securityTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.about.securityBody}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
