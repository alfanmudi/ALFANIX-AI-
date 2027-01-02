import { ArrowUpRight, AudioLines, Image as ImageIcon, MessageSquareText, Video } from 'lucide-react';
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
      view: 'images' as AppView,
      icon: ImageIcon,
      accent: 'text-[#925CFF] bg-[#925CFF]/12 border-[#925CFF]/25',
      title: language === 'sw' ? 'Picha' : 'Images',
      desc:
        language === 'sw'
          ? 'Chambua, tengeneza, au hariri picha kwa AI.'
          : 'Analyze, generate, and transform images with ALFINIX Vision.',
    },
    {
      view: 'video' as AppView,
      icon: Video,
      accent: 'text-[#20D6C2] bg-[#20D6C2]/12 border-[#20D6C2]/25',
      title: language === 'sw' ? 'Video' : 'Videos',
      desc:
        language === 'sw'
          ? 'Tengeneza video kutoka maandishi au picha.'
          : 'Create clips from prompts or animate reference visuals.',
    },
    {
      view: 'voice' as AppView,
      icon: AudioLines,
      accent: 'text-[#3987FF] bg-[#3987FF]/12 border-[#3987FF]/25',
      title: language === 'sw' ? 'Sauti' : 'Voice',
      desc:
        language === 'sw'
          ? 'Zungumza kwa sauti halisi kwa Kiswahili na Kiingereza.'
          : 'Hold natural spoken conversations in English and Kiswahili.',
    },
    {
      view: 'social' as AppView,
      icon: MessageSquareText,
      accent: 'text-[#20D6C2] bg-[#20D6C2]/12 border-[#20D6C2]/25',
      title: language === 'sw' ? 'Maoni ya Mitandao' : 'Social Comments',
      desc:
        language === 'sw'
          ? 'Chambua maoni ya Instagram, TikTok, Facebook au LinkedIn na upate majibu mahiri.'
          : 'Analyze comments or screenshots and draft smart, witty replies.',
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-slate-200 dark:border-[#8BA8E0]/[0.12] pb-5 space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
            {language === 'sw' ? 'Gundua AI' : 'Explore AI'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A6AEC0] max-w-2xl">
            {language === 'sw'
              ? 'Fungua studio za picha, video na sauti au chagua mtaalamu maalum kuanza mazungumzo mara moja.'
              : 'Launch creative studios or open a focused bilingual assistant pre-configured for your goal.'}
          </p>
        </div>

        {onNavigate && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {studios.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.view}
                  type="button"
                  onClick={() => onNavigate(s.view)}
                  className="group text-left rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] hover:border-[#3987FF]/50 p-5 flex flex-col justify-between gap-4 transition-all"
                >
                  <div className="space-y-3">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${s.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      {s.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
                      {s.desc}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-[#3987FF] group-hover:text-[#20D6C2] transition-colors">
                    <span>{language === 'sw' ? 'Fungua' : 'Open'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-[#F5F7FF]">
            {language === 'sw' ? 'Zana za Msaidizi' : 'Specialized Assistants'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOOL_DEFINITIONS.map((tool, index) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onLaunchTool(tool.id, tool.starterPrompt[language])}
                className="group text-left rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] hover:border-[#3987FF]/45 hover:bg-slate-50 dark:hover:bg-[#1A2236] transition-all p-5 flex flex-col justify-between gap-4 min-h-[168px]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400 dark:text-[#A6AEC0]/70 tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className="h-1.5 w-8 rounded-full"
                      style={{
                        backgroundColor:
                          index % 3 === 0 ? '#3987FF' : index % 3 === 1 ? '#925CFF' : '#20D6C2',
                      }}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF] group-hover:text-[#3987FF] transition-colors">
                    {tool.label[language]}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
                    {tool.description[language]}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#3987FF] group-hover:text-[#20D6C2] transition-colors">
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
