import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Download,
  Image as ImageIcon,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import { analyzeImageApi, editImageApi, generateImageApi } from '../lib/apiClient';
import {
  consumeMediaCredit,
  deleteMediaLog,
  listMediaLogs,
  logMediaGeneration,
} from '../lib/firestoreService';
import { getText, SHOWCASE_COAST_IMAGE, SHOWCASE_ORCHID_IMAGE } from '../lib/i18n';
import type { Language, MediaGenerationLog } from '../lib/types';
import { MarkdownMessage } from './MarkdownMessage';

interface ImageStudioViewProps {
  language: Language;
  userId: string | null;
  imageCredits: number;
  onCreditsUpdated: (delta: number) => void;
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
}

type StudioTab = 'generate' | 'edit' | 'analyze';
type Aspect = '1:1' | '4:3' | '3:4' | '16:9' | '9:16';

const INSPIRATION = [
  {
    title: 'Coastal Smart City',
    prompt:
      'Cinematic editorial photograph of a sustainable East African coastal city skyline at twilight along the Indian Ocean, curved timber and glass towers, warm interior lights reflecting on calm water.',
    img: SHOWCASE_COAST_IMAGE,
    aspect: '4:3' as Aspect,
  },
  {
    title: 'Optical Glass Orchid',
    prompt:
      'Macro fine-art studio photograph of a translucent glass orchid sculpture with sapphire and emerald internal caustics against a deep matte charcoal backdrop, soft diffused rim lighting.',
    img: SHOWCASE_ORCHID_IMAGE,
    aspect: '4:3' as Aspect,
  },
];

export function ImageStudioView({
  language,
  userId,
  imageCredits,
  onCreditsUpdated,
  initialPrompt,
  onClearInitialPrompt,
}: ImageStudioViewProps) {
  const t = getText(language);
  const [tab, setTab] = useState<StudioTab>('generate');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<Aspect>('1:1');
  const [uploadedDataUrl, setUploadedDataUrl] = useState('');
  const [uploadedMime, setUploadedMime] = useState('image/png');
  const [uploadedName, setUploadedName] = useState('');
  const [resultImageUrl, setResultImageUrl] = useState('');
  const [analysisText, setAnalysisText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<MediaGenerationLog[]>([]);
  const [previewMap, setPreviewMap] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPrompt) {
      setTab('generate');
      setPrompt(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    if (!userId) {
      setLogs([]);
      return;
    }
    void listMediaLogs(userId)
      .then((all) => setLogs(all.filter((l) => l.mediaType !== 'video')))
      .catch(() => {});
  }, [userId]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Image must be smaller than 6MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
        setUploadedMime(file.type);
        setUploadedName(file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async () => {
    setError('');
    if (!prompt.trim()) {
      setError(
        language === 'sw' ? 'Tafadhali andika maelezo kwanza.' : 'Please enter a prompt first.'
      );
      return;
    }
    if ((tab === 'edit' || tab === 'analyze') && !uploadedDataUrl) {
      setError(
        language === 'sw' ? 'Tafadhali pakia picha kwanza.' : 'Please upload an image first.'
      );
      return;
    }

    setBusy(true);
    setAnalysisText('');

    try {
      if (tab === 'analyze') {
        const res = await analyzeImageApi(uploadedDataUrl, uploadedMime, prompt.trim(), language);
        setAnalysisText(res.analysis);
        if (userId) {
          const id = await logMediaGeneration(userId, {
            mediaType: 'analysis',
            prompt: prompt.trim(),
            model: res.model,
            aspectRatio: 'auto',
            resolution: 'input',
            status: 'completed',
            note: res.analysis.slice(0, 300),
          });
          setLogs((prev) => [
            {
              id,
              ownerId: userId,
              mediaType: 'analysis',
              prompt: prompt.trim(),
              model: res.model,
              aspectRatio: 'auto',
              resolution: 'input',
              status: 'completed',
              note: res.analysis.slice(0, 300),
            },
            ...prev,
          ]);
        }
      } else if (tab === 'generate') {
        const res = await generateImageApi(prompt.trim(), aspectRatio);
        setResultImageUrl(res.imageUrl);
        if (userId) {
          await consumeMediaCredit(userId, 'imageCredits');
          onCreditsUpdated(-1);
          const id = await logMediaGeneration(userId, {
            mediaType: 'image',
            prompt: prompt.trim(),
            model: res.model,
            aspectRatio,
            resolution: '1K',
            status: 'completed',
            note: 'Generated image available for download in this session.',
          });
          setPreviewMap((prev) => ({ ...prev, [id]: res.imageUrl }));
          setLogs((prev) => [
            {
              id,
              ownerId: userId,
              mediaType: 'image',
              prompt: prompt.trim(),
              model: res.model,
              aspectRatio,
              resolution: '1K',
              status: 'completed',
              note: 'Generated image available for download in this session.',
            },
            ...prev,
          ]);
        }
      } else {
        const res = await editImageApi(uploadedDataUrl, uploadedMime, prompt.trim());
        setResultImageUrl(res.imageUrl);
        if (userId) {
          await consumeMediaCredit(userId, 'imageCredits');
          onCreditsUpdated(-1);
          const id = await logMediaGeneration(userId, {
            mediaType: 'edit',
            prompt: prompt.trim(),
            model: res.model,
            aspectRatio: 'source',
            resolution: '1K',
            status: 'completed',
            note: 'Edited image available for download in this session.',
          });
          setPreviewMap((prev) => ({ ...prev, [id]: res.imageUrl }));
          setLogs((prev) => [
            {
              id,
              ownerId: userId,
              mediaType: 'edit',
              prompt: prompt.trim(),
              model: res.model,
              aspectRatio: 'source',
              resolution: '1K',
              status: 'completed',
              note: 'Edited image available for download in this session.',
            },
            ...prev,
          ]);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed.';
      const hint = (err as { actionHint?: string })?.actionHint;
      const fullMsg = hint ? `${msg} ${hint}` : msg;
      setError(fullMsg);
      if (userId && tab !== 'analyze') {
        void logMediaGeneration(userId, {
          mediaType: tab === 'edit' ? 'edit' : 'image',
          prompt: prompt.trim(),
          model: 'ALFINIX Image',
          aspectRatio: tab === 'edit' ? 'source' : aspectRatio,
          resolution: '1K',
          status: 'unavailable',
          note: fullMsg.slice(0, 300),
        }).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    if (!userId) return;
    try {
      await deleteMediaLog(userId, id);
      setLogs((prev) => prev.filter((l) => l.id !== id));
    } catch {
      // Ignore
    }
  };

  const downloadImage = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              {t.images.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {t.images.subtitle}
            </p>
          </div>
          {userId && (
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {language === 'sw' ? 'Salio la picha:' : 'Image credits:'}{' '}
              <span className="text-teal-700 dark:text-teal-300 font-semibold">{imageCredits}</span>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-sky-50/80 dark:bg-[#0E141E] border border-sky-200/80 dark:border-sky-400/20 p-4 flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <span>{t.images.paidNotice}</span>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08]">
          {(
            [
              { id: 'generate', label: t.images.tabGenerate },
              { id: 'edit', label: t.images.tabEdit },
              { id: 'analyze', label: t.images.tabAnalyze },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError('');
              }}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-xs">
            {(tab === 'edit' || tab === 'analyze') && (
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-white/20 hover:border-teal-500 bg-slate-50 dark:bg-[#080C12] p-4 flex flex-col items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300 transition-colors"
                >
                  {uploadedDataUrl ? (
                    <>
                      <img
                        src={uploadedDataUrl}
                        alt={uploadedName || 'Uploaded reference'}
                        className="max-h-36 rounded-lg object-contain"
                      />
                      <span className="text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {uploadedName}
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                      <span>{t.images.uploadLabel}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {tab === 'analyze' ? 'Question' : 'Prompt'}
              </span>
              <textarea
                rows={4}
                maxLength={1500}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  tab === 'generate'
                    ? t.images.promptPlaceholder
                    : tab === 'edit'
                      ? t.images.editPlaceholder
                      : t.images.analyzePlaceholder
                }
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-500 focus:outline-none resize-none"
              />
            </label>

            {tab === 'generate' && (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                  Aspect ratio
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['1:1', '4:3', '3:4', '16:9', '9:16'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAspectRatio(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                        aspectRatio === r
                          ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500/20 dark:border-teal-400/50 dark:text-teal-200'
                          : 'bg-slate-50 dark:bg-[#080C12] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 via-sky-600 to-teal-600 text-white font-semibold text-sm hover:opacity-92 transition-opacity disabled:opacity-50"
            >
              {busy
                ? language === 'sw'
                  ? 'Inachakata...'
                  : 'Processing...'
                : tab === 'generate'
                  ? t.images.generateBtn
                  : tab === 'edit'
                    ? t.images.editBtn
                    : t.images.analyzeBtn}
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col min-h-[340px] shadow-xs">
            {tab === 'analyze' && analysisText ? (
              <div className="overflow-y-auto flex-1">
                <MarkdownMessage content={analysisText} />
              </div>
            ) : resultImageUrl && tab !== 'analyze' ? (
              <div className="flex flex-col gap-3 flex-1">
                <div className="flex-1 flex items-center justify-center rounded-xl overflow-hidden bg-slate-100 dark:bg-[#080C12] border border-slate-200 dark:border-white/[0.07]">
                  <img
                    src={resultImageUrl}
                    alt={prompt}
                    className="max-h-[420px] w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {prompt}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadImage(resultImageUrl, `alfinix-image-${Date.now()}.png`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white/10 hover:opacity-90 text-xs text-white font-medium whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.images.download}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 text-slate-500 dark:text-slate-400">
                <ImageIcon className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                <p className="text-sm max-w-xs">
                  {tab === 'analyze'
                    ? language === 'sw'
                      ? 'Pakia picha na uulize swali ili kupata uchambuzi halisi.'
                      : 'Upload an image and ask a question for real multimodal analysis.'
                    : language === 'sw'
                      ? 'Picha yako itaonekana hapa ikikamilika.'
                      : 'Your generated or edited image will appear here.'}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {language === 'sw' ? 'Mifano ya Msukumo' : 'Prompt Inspiration'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {INSPIRATION.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  setTab('generate');
                  setPrompt(item.prompt);
                  setAspectRatio(item.aspect);
                }}
                className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/[0.08] hover:border-teal-400/60 transition-colors text-left aspect-[16/10] bg-[#0B111B] shadow-xs"
              >
                <img
                  src={item.img}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-4 space-y-1">
                  <p className="font-display text-sm font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-slate-200 line-clamp-2">{item.prompt}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {logs.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.images.historyTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-white/[0.07] rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] shadow-xs">
              {logs.map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {previewMap[log.id] && (
                      <img
                        src={previewMap[log.id]}
                        alt={log.prompt}
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-white/10"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm text-slate-900 dark:text-white truncate">{log.prompt}</p>
                      <p className="text-xs text-slate-500">
                        {log.mediaType} · {log.model} · {log.status}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {previewMap[log.id] && (
                      <button
                        type="button"
                        onClick={() => downloadImage(previewMap[log.id], `alfinix-${log.id}.png`)}
                        aria-label={t.images.download}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteLog(log.id)}
                      aria-label="Delete"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
