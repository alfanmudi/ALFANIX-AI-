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
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-[#3987FF]/22 bg-[#151B2B] shadow-lg">
          <img
            src={WELCOME_PRISM_IMAGE}
            alt="ALFINIX AI optical glass prism"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#101522]/96 via-[#151B2B]/88 to-[#925CFF]/30" />
          <div className="relative z-10 p-7 sm:p-10 space-y-4 max-w-2xl">
            <AlfanixLogo size={42} showWordmark forceLightText />
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F7FF] tracking-tight">
              {t.about.title}
            </h1>
            <p className="text-sm sm:text-base text-[#E2E8F0] leading-relaxed">
              {t.about.subtitle}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[#20D6C2]">
              <span>{t.about.foundedLabel}</span>
              <span aria-hidden="true" className="text-[#A6AEC0]">·</span>
              <span className="text-[#E2E8F0] font-normal">{t.about.createdLabel}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-[#3987FF]">
              <UserCheck className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {t.about.ownershipTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
              {t.about.ownershipBody}
            </p>
            <div className="pt-2.5 border-t border-slate-100 dark:border-[#8BA8E0]/[0.1] space-y-1 text-xs text-slate-500 dark:text-[#A6AEC0]">
              <div className="flex items-center gap-2">
                <span>{language === 'sw' ? 'Mwanzilishi na Mmiliki:' : 'Founder & Owner:'}</span>
                <span className="text-slate-900 dark:text-[#F5F7FF] font-semibold">ALFAN MUDI</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 shrink-0 text-[#20D6C2]" />
                <span>{t.about.createdLabel}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-[#925CFF]">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {t.about.securityTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
              {t.about.securityBody}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
