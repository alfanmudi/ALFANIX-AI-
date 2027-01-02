import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  analyzeSocialFeedbackApi,
  type SocialAnalyzeResult,
  type SocialPlatformInput,
  type SocialPlatformName,
} from '../lib/apiClient';
import type { Language } from '../lib/types';

interface SocialAnalyzerViewProps {
  language: Language;
  onAskInChat?: (prompt: string) => void;
}

const PLATFORMS: Array<{ name: SocialPlatformName; badgeColor: string; hint: string }> = [
  { name: 'Instagram', badgeColor: '#E1306C', hint: 'IG' },
  { name: 'TikTok', badgeColor: '#20D6C2', hint: 'TT' },
  { name: 'Facebook', badgeColor: '#3987FF', hint: 'FB' },
  { name: 'LinkedIn', badgeColor: '#60A5FA', hint: 'IN' },
];

const CATEGORY_META: Record<
  string,
  { en: string; sw: string; classes: string }
> = {
  skeptic: {
    en: 'Skeptic / Critic',
    sw: 'Mkosoaji',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  buyer: {
    en: 'Buyer Interest',
    sw: 'Mteja / Bei',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  student: {
    en: 'Student / Tutor',
    sw: 'Mwanafunzi',
    classes: 'bg-[#3987FF]/15 text-[#7AB3FF] border-[#3987FF]/30',
  },
  funny: {
    en: 'Funny / Playful',
    sw: 'Utani / Mcheshi',
    classes: 'bg-[#925CFF]/15 text-[#C4A5FF] border-[#925CFF]/30',
  },
  feedback: {
    en: 'Feedback',
    sw: 'Maoni',
    classes: 'bg-[#20D6C2]/15 text-[#67E8D8] border-[#20D6C2]/30',
  },
};

export function SocialAnalyzerView({ language, onAskInChat }: SocialAnalyzerViewProps) {
  const sw = language === 'sw';
  const [postTitle, setPostTitle] = useState('');
  const [platformState, setPlatformState] = useState<
    Record<SocialPlatformName, { enabled: boolean; likes: string; commentsCount: string }>
  >({
    Instagram: { enabled: false, likes: '', commentsCount: '' },
    TikTok: { enabled: false, likes: '', commentsCount: '' },
    Facebook: { enabled: false, likes: '', commentsCount: '' },
    LinkedIn: { enabled: false, likes: '', commentsCount: '' },
  });
  const [rawComments, setRawComments] = useState('');
  const [screenshot, setScreenshot] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SocialAnalyzeResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleScreenshotPick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(sw ? 'Tafadhali chagua faili ya picha (PNG, JPEG, au WebP).' : 'Please select an image file (PNG, JPEG, or WebP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError(sw ? 'Picha ni kubwa mno (mwisho 8MB).' : 'Image is too large (max 8MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshot({
          name: file.name,
          mimeType: file.type,
          dataUrl: reader.result,
        });
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    const platformsPayload: SocialPlatformInput[] = PLATFORMS.map((p) => {
      const st = platformState[p.name];
      const likesNum = st.likes.trim() !== '' ? Number(st.likes) : null;
      const commentsNum = st.commentsCount.trim() !== '' ? Number(st.commentsCount) : null;
      const hasData = st.enabled || likesNum !== null || commentsNum !== null;
      return {
        platform: p.name,
        hasData,
        likes: likesNum !== null && Number.isFinite(likesNum) && likesNum >= 0 ? Math.floor(likesNum) : null,
        commentsCount:
          commentsNum !== null && Number.isFinite(commentsNum) && commentsNum >= 0
            ? Math.floor(commentsNum)
            : null,
      };
    });

    const hasAnyInput =
      rawComments.trim().length > 0 ||
      Boolean(screenshot) ||
      platformsPayload.some((p) => p.likes !== null || p.commentsCount !== null);

    if (!hasAnyInput) {
      setError(
        sw
          ? 'Bandika comments, weka idadi ya likes/comments, au pakia screenshot ya maoni kwanza.'
          : 'Paste comments, enter likes/comments counts, or upload a comments screenshot first.'
      );
      return;
    }

    setError('');
    setResult(null);
    setLoading(true);
    setScanStep(1);
    const timer = window.setInterval(() => {
      setScanStep((prev) => (prev < 4 ? prev + 1 : 4));
    }, 320);

    try {
      const data = await analyzeSocialFeedbackApi({
        postTitle: postTitle.trim(),
        platforms: platformsPayload,
        rawComments: rawComments.trim(),
        screenshotData: screenshot?.dataUrl,
        screenshotMimeType: screenshot?.mimeType,
        language,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : sw ? 'Hitilafu ya kuchambua maoni.' : 'Failed to analyze comments.');
    } finally {
      window.clearInterval(timer);
      setScanStep(4);
      setLoading(false);
    }
  };

  const handleCopyReply = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx((cur) => (cur === idx ? null : cur)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const sentimentTotal = result
    ? Math.max(1, result.sentiment.positive + result.sentiment.neutral + result.sentiment.skeptical + result.sentiment.funny)
    : 1;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-[#8BA8E0]/[0.12] pb-5 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#20D6C2]/12 border border-[#20D6C2]/30 flex items-center justify-center text-[#20D6C2]">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {sw ? 'Uchambuzi wa Maoni ya Mitandao' : 'Social Comment Insights'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A6AEC0]">
                {sw
                  ? 'Chambua maoni ya Instagram, TikTok, Facebook au LinkedIn, pata jambo kuu la kuboresha na majibu ya hekima au ucheshi.'
                  : 'Analyze real Instagram, TikTok, Facebook, or LinkedIn comments, uncover top improvement requests, and craft smart replies.'}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A6AEC0]/80">
            {sw
              ? 'Kwa usalama, akaunti binafsi za mitandao haziingizwi kiotomatiki — bandika maoni au pakia picha (screenshot) kupata uchambuzi wa kweli bila namba bandia.'
              : 'Private social accounts are not auto-logged in yet — paste real comments or upload a screenshot for accurate analysis with zero fabricated numbers.'}
          </p>
        </div>

        {/* Input Panel */}
        <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 space-y-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[#D1D8E8]">
              {sw ? 'Kichwa cha chapisho au muktadha (hiari)' : 'Post title or context (optional)'}
            </label>
            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder={
                sw
                  ? 'Mfano: Video ya uzinduzi wa ALFINIX AI kwenye TikTok & Instagram'
                  : 'e.g. Launch demo video posted on TikTok & Instagram'
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-200 dark:border-[#8BA8E0]/[0.16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 focus:outline-none focus:border-[#3987FF]"
            />
          </div>

          {/* Platform Status & Optional Real Counts */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-[#D1D8E8]">
              {sw ? 'Mitandao na takwimu halisi (hiari)' : 'Platforms & real counts (optional)'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PLATFORMS.map((p, i) => {
                const st = platformState[p.name];
                const isScanning = loading && scanStep === i + 1;
                const isChecked = result && !result.missingPlatforms.includes(p.name);
                const isMissing = result && result.missingPlatforms.includes(p.name);
                return (
                  <div
                    key={p.name}
                    className={`rounded-xl border p-3 space-y-2.5 transition-all ${
                      isChecked
                        ? 'bg-emerald-500/8 border-emerald-400/35'
                        : isMissing
                          ? 'bg-slate-50 dark:bg-[#101522]/70 border-rose-400/25'
                          : st.enabled
                            ? 'bg-slate-50 dark:bg-[#101522] border-[#3987FF]/45'
                            : 'bg-slate-50 dark:bg-[#101522] border-slate-200 dark:border-[#8BA8E0]/[0.12]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPlatformState((prev) => ({
                          ...prev,
                          [p.name]: { ...prev[p.name], enabled: !prev[p.name].enabled },
                        }))
                      }
                      className="w-full flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-lg text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: p.badgeColor }}
                        >
                          {p.hint}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-[#F5F7FF]">
                          {p.name}
                        </span>
                      </div>
                      {isScanning ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#3987FF]" />
                      ) : isChecked ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : isMissing ? (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      ) : (
                        <span
                          className={`w-3.5 h-3.5 rounded-full border ${
                            st.enabled ? 'bg-[#3987FF] border-[#3987FF]' : 'border-slate-400/50'
                          }`}
                        />
                      )}
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={st.likes}
                        onChange={(e) =>
                          setPlatformState((prev) => ({
                            ...prev,
                            [p.name]: { ...prev[p.name], enabled: true, likes: e.target.value },
                          }))
                        }
                        placeholder="Likes"
                        className="w-full rounded-lg bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.14] px-2 py-1 text-[11px] text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 focus:outline-none focus:border-[#3987FF]"
                      />
                      <input
                        type="number"
                        min={0}
                        value={st.commentsCount}
                        onChange={(e) =>
                          setPlatformState((prev) => ({
                            ...prev,
                            [p.name]: {
                              ...prev[p.name],
                              enabled: true,
                              commentsCount: e.target.value,
                            },
                          }))
                        }
                        placeholder="Comments"
                        className="w-full rounded-lg bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.14] px-2 py-1 text-[11px] text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 focus:outline-none focus:border-[#3987FF]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Comments Textarea */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[#D1D8E8]">
              {sw ? 'Bandika comments za watu hapa' : 'Paste comments here'}
            </label>
            <textarea
              rows={6}
              value={rawComments}
              onChange={(e) => setRawComments(e.target.value)}
              placeholder={
                sw
                  ? 'Mfano:\n@juma: Shilingi ngapi hii nataka kwa mtoto wangu asomee!\n@asha: Nzuri sana ila lafudhi bado kidogo.\n@hassan: Wapi mbongo anaweza hii?'
                  : 'Example:\n@juma: How much is this? I want it for my kid to study!\n@asha: Great work, just polish the Swahili accent a bit.\n@hassan: Can a local team really build this?'
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-[#101522] border border-slate-200 dark:border-[#8BA8E0]/[0.16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 focus:outline-none focus:border-[#3987FF] resize-y"
            />
          </div>

          {/* Optional Screenshot Upload + Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleScreenshotPick(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium bg-slate-100 dark:bg-[#101522] border border-slate-200 dark:border-[#8BA8E0]/[0.16] text-slate-700 dark:text-[#D1D8E8] hover:border-[#3987FF]/50 transition-colors"
              >
                <ImagePlus className="w-4 h-4 text-[#20D6C2]" />
                <span>{sw ? 'Pakia screenshot ya comments' : 'Upload comments screenshot'}</span>
              </button>
              {screenshot && (
                <div className="inline-flex items-center gap-2 rounded-xl px-2.5 py-1.5 bg-[#20D6C2]/10 border border-[#20D6C2]/30 text-xs text-[#20D6C2]">
                  <span className="max-w-[160px] truncate">{screenshot.name}</span>
                  <button
                    type="button"
                    onClick={() => setScreenshot(null)}
                    aria-label="Remove screenshot"
                    className="hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(rawComments || screenshot || result) && (
                <button
                  type="button"
                  onClick={() => {
                    setRawComments('');
                    setScreenshot(null);
                    setResult(null);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 dark:text-[#A6AEC0] hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{sw ? 'Futa' : 'Clear'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={handleAnalyze}
                className="alfinix-send-btn inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {loading
                    ? sw
                      ? 'Inachambua...'
                      : 'Scanning...'
                    : sw
                      ? 'Chambua Maoni'
                      : 'Analyze Comments'}
                </span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Results Dashboard */}
        {result && (
          <div className="space-y-5">
            {/* Key Numbers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-[#A6AEC0]">
                  {sw ? 'Jumla ya Likes' : 'Total Likes'}
                </p>
                <p className="mt-1 font-display text-2xl font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                  {result.totalLikes !== null ? result.totalLikes.toLocaleString() : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-[#A6AEC0]">
                  {sw ? 'Comments Zilizotajwa' : 'Reported Comments'}
                </p>
                <p className="mt-1 font-display text-2xl font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                  {result.totalCommentsReported !== null
                    ? result.totalCommentsReported.toLocaleString()
                    : result.commentsAnalyzedCount}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-[#A6AEC0]">
                  {sw ? 'Zilizochambuliwa' : 'Analyzed'}
                </p>
                <p className="mt-1 font-display text-2xl font-semibold text-[#20D6C2] tabular-nums">
                  {result.commentsAnalyzedCount}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-[#A6AEC0]">
                  {sw ? 'Hazina Data' : 'Missing Data'}
                </p>
                <p className="mt-1 text-sm font-medium text-slate-700 dark:text-[#D1D8E8] truncate">
                  {result.missingPlatforms.length > 0 ? result.missingPlatforms.join(', ') : sw ? 'Hakuna' : 'None'}
                </p>
              </div>
            </div>

            {/* Summary + Sentiment Bar */}
            <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 space-y-4">
              <div className="space-y-1.5">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  {sw ? 'Muhtasari wa Haraka' : 'Executive Summary'}
                </h2>
                <p className="text-sm text-slate-700 dark:text-[#D1D8E8] leading-relaxed">
                  {result.summary}
                </p>
              </div>

              <div className="space-y-2">
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#101522]">
                  <div
                    className="h-full bg-emerald-400"
                    style={{ width: `${(result.sentiment.positive / sentimentTotal) * 100}%` }}
                  />
                  <div
                    className="h-full bg-[#3987FF]"
                    style={{ width: `${(result.sentiment.neutral / sentimentTotal) * 100}%` }}
                  />
                  <div
                    className="h-full bg-[#925CFF]"
                    style={{ width: `${(result.sentiment.funny / sentimentTotal) * 100}%` }}
                  />
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${(result.sentiment.skeptical / sentimentTotal) * 100}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-[#A6AEC0]">
                  <span>
                    <strong className="text-emerald-400">{result.sentiment.positive}</strong>{' '}
                    {sw ? 'Chanya' : 'Positive'}
                  </span>
                  <span>
                    <strong className="text-[#3987FF]">{result.sentiment.neutral}</strong>{' '}
                    {sw ? 'Kawaida' : 'Neutral'}
                  </span>
                  <span>
                    <strong className="text-[#925CFF]">{result.sentiment.funny}</strong>{' '}
                    {sw ? 'Utani' : 'Funny'}
                  </span>
                  <span>
                    <strong className="text-amber-400">{result.sentiment.skeptical}</strong>{' '}
                    {sw ? 'Wakosoaji' : 'Skeptical'}
                  </span>
                </div>
              </div>
            </div>

            {/* Top Praise + Top Improvement */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400">
                  <TrendingUp className="w-4 h-4" />
                  <h3 className="font-display text-sm font-semibold">
                    {sw ? 'Watu Walichokipenda' : 'What People Loved'}
                  </h3>
                </div>
                <ul className="space-y-2 text-sm text-slate-700 dark:text-[#D1D8E8]">
                  {result.topPraise.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#151B2B] border border-amber-400/25 p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-400">
                  <AlertCircle className="w-4 h-4" />
                  <h3 className="font-display text-sm font-semibold">
                    {sw ? 'Jambo Kuu la Kuboresha' : 'Top Improvement Request'}
                  </h3>
                </div>
                <p className="font-semibold text-base text-slate-900 dark:text-[#F5F7FF]">
                  {result.topImprovement.title}
                </p>
                <p className="text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
                  {result.topImprovement.explanation}
                </p>
              </div>
            </div>

            {/* Key Lesson */}
            <div className="rounded-2xl bg-gradient-to-br from-[#3987FF]/12 via-[#151B2B] to-[#925CFF]/12 border border-[#3987FF]/30 p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-[#20D6C2]">
                <Lightbulb className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">
                  {sw ? 'Somo Kuu Tulilojifunza' : 'Key Strategic Lesson'}
                </h3>
              </div>
              <p className="text-sm sm:text-base text-[#F5F7FF] leading-relaxed">{result.keyLesson}</p>
              {result.audienceFollowUp && (
                <p className="text-xs text-[#A6AEC0] pt-1">
                  <strong className="text-[#7AB3FF]">
                    {sw ? 'Swali kwa hadhira:' : 'Audience follow-up:'}
                  </strong>{' '}
                  {result.audienceFollowUp}
                </p>
              )}
            </div>

            {/* Suggested Replies */}
            {result.suggestedReplies.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  {sw ? 'Majibu ya Smart Yaliyopendekezwa' : 'Smart Suggested Replies'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {result.suggestedReplies.map((item, idx) => {
                    const meta = CATEGORY_META[item.category] || CATEGORY_META.feedback;
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${meta.classes}`}
                            >
                              {sw ? meta.sw : meta.en}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyReply(item.reply, idx)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3987FF] hover:text-[#20D6C2] transition-colors"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{sw ? 'Imenakiliwa' : 'Copied'}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{sw ? 'Nakili' : 'Copy'}</span>
                                </>
                              )}
                            </button>
                          </div>
                          {item.excerpt && (
                            <p className="text-xs italic text-slate-500 dark:text-[#A6AEC0]">
                              "{item.excerpt}"
                            </p>
                          )}
                          <p className="text-sm text-slate-900 dark:text-[#F5F7FF] leading-relaxed">
                            {item.reply}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {onAskInChat && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onAskInChat(
                      sw
                        ? `Kutokana na uchambuzi huu wa maoni ("${result.topImprovement.title}"), nipangie mpango wa hatua 3 za kuboresha na caption ya video inayofuata.\n\nMuhtasari: ${result.summary}`
                        : `Based on this comment analysis ("${result.topImprovement.title}"), give me a 3-step improvement plan and a catchy caption for my next post.\n\nSummary: ${result.summary}`
                    )
                  }
                  className="text-xs font-semibold text-[#3987FF] hover:text-[#20D6C2] transition-colors"
                >
                  {sw ? 'Endelea kujadili kwenye Chat →' : 'Continue in Chat →'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
