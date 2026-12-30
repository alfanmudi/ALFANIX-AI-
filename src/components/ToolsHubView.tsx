import { ArrowUpRight, AudioLines, Image as ImageIcon, Video } from 'lucide-react';
import { TOOL_DEFINITIONS } from '../lib/i18n';
import type { AppView, Language, ToolMode } from '../lib/types';

interface ToolsHubViewProps {
  language: Language;
  onLaunchTool: (mode: ToolMode, starterPrompt: string) => void;
  onNavigate?: (view: AppView) => void;
}

export function ToolsHubView({ language, onLaunchTool, onNavigate }: ToolsHubViewProps) {
  const studios = [
    {
      view: 'voice' as AppView,
      icon: AudioLines,
      accent: 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/12 border-amber-200 dark:border-amber-400/25',
      title: language === 'sw' ? 'Studio ya Sauti' : 'Voice Studio',
      desc:
        language === 'sw'
          ? 'Zungumza kwa sauti halisi kwa Kiswahili na Kiingereza.'
          : 'Hold natural spoken conversations in English and Kiswahili.',
    },
    {
      view: 'images' as AppView,
      icon: ImageIcon,
      accent: 'text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/12 border-sky-200 dark:border-sky-400/25',
      title: language === 'sw' ? 'Studio ya Picha' : 'Image Studio',
      desc:
        language === 'sw'
          ? 'Chambua, tengeneza, au hariri picha kwa AI.'
          : 'Analyze, generate, and transform images with ALFINIX Vision.',
    },
    {
      view: 'video' as AppView,
      icon: Video,
      accent: 'text-teal-600 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/12 border-teal-200 dark:border-teal-400/25',
      title: language === 'sw' ? 'Studio ya Video' : 'Video Studio',
      desc:
        language === 'sw'
          ? 'Tengeneza video kutoka maandishi au picha.'
          : 'Create clips from prompts or animate reference visuals.',
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-5 space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
            {language === 'sw' ? 'Gundua ALFINIX AI' : 'Explore ALFINIX AI'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {language === 'sw'
              ? 'Fungua studio za sauti, picha na video au chagua mtaalamu maalum kuanza mazungumzo mara moja.'
              : 'Launch creative studios or open a focused bilingual workspace pre-configured for your goal.'}
          </p>
        </div>

        {/* Creative Studios quick launch */}
        {onNavigate && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {studios.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.view}
                  type="button"
                  onClick={() => onNavigate(s.view)}
                  className="group text-left rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] hover:border-teal-400/60 dark:hover:border-teal-400/40 p-5 flex flex-col justify-between gap-4 transition-all shadow-xs"
                >
                  <div className="space-y-3">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${s.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {s.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {s.desc}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
                    <span>{language === 'sw' ? 'Fungua studio' : 'Open studio'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Specialized Assistant Tools */}
        <div className="space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
            {language === 'sw' ? 'Zana za Msaidizi' : 'Specialized Assistants'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOOL_DEFINITIONS.map((tool, index) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onLaunchTool(tool.id, tool.starterPrompt[language])}
                className="group text-left rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] hover:border-teal-400/60 dark:hover:border-teal-400/40 transition-all p-5 flex flex-col justify-between gap-4 min-h-[168px] shadow-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className="h-1.5 w-8 rounded-full"
                      style={{ backgroundColor: tool.accent }}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-200 transition-colors">
                    {tool.label[language]}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tool.description[language]}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                  <span>{language === 'sw' ? 'Fungua zana' : 'Open tool'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
