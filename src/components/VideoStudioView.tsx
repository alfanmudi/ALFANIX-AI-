import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, Download, Film, Info, Trash2, Upload } from 'lucide-react';
import { generateVideoApi } from '../lib/apiClient';
import {
  consumeMediaCredit,
  deleteMediaLog,
  listMediaLogs,
  logMediaGeneration,
} from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { Language, MediaGenerationLog } from '../lib/types';

interface VideoStudioViewProps {
  language: Language;
  userId: string | null;
  videoCredits: number;
  onCreditsUpdated: (delta: number) => void;
}

export function VideoStudioView({
  language,
  userId,
  videoCredits,
  onCreditsUpdated,
}: VideoStudioViewProps) {
  const t = getText(language);
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [duration, setDuration] = useState<'5s' | '8s' | '10s'>('5s');
  const [resolution, setResolution] = useState<'360p' | '720p'>('720p');
  const [refImageUrl, setRefImageUrl] = useState('');
  const [refImageMime, setRefImageMime] = useState('image/png');
  const [refImageName, setRefImageName] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<MediaGenerationLog[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!userId) {
      setLogs([]);
      return;
    }
    void listMediaLogs(userId)
      .then((all) => setLogs(all.filter((l) => l.mediaType === 'video')))
      .catch(() => {});
  }, [userId]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Reference image must be smaller than 6MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRefImageUrl(reader.result);
        setRefImageMime(file.type);
        setRefImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerate = async () => {
    setError('');
    if (!prompt.trim()) {
      setError(
        language === 'sw' ? 'Tafadhali andika maelezo ya video.' : 'Please describe the video scene.'
      );
      return;
    }
    if (mode === 'image' && !refImageUrl) {
      setError(
        language === 'sw' ? 'Tafadhali pakia picha ya kuanzia.' : 'Please upload a starting image.'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await generateVideoApi({
        prompt: prompt.trim(),
        aspectRatio,
        duration,
        resolution,
        imageData: mode === 'image' ? refImageUrl : undefined,
        imageMimeType: mode === 'image' ? refImageMime : undefined,
      });
      setVideoUrl(res.videoUrl);
      if (userId) {
        await consumeMediaCredit(userId, 'videoCredits');
        onCreditsUpdated(-1);
        const id = await logMediaGeneration(userId, {
          mediaType: 'video',
          prompt: prompt.trim(),
          model: res.model,
          aspectRatio,
          resolution,
          status: 'completed',
          note: `Generated ${duration} clip (${resolution}).`,
        });
        setLogs((prev) => [
          {
            id,
            ownerId: userId,
            mediaType: 'video',
            prompt: prompt.trim(),
            model: res.model,
            aspectRatio,
            resolution,
            status: 'completed',
            note: `Generated ${duration} clip (${resolution}).`,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video generation failed.';
      const hint = (err as { actionHint?: string })?.actionHint;
      const full = hint ? `${msg} ${hint}` : msg;
      setError(full);
      if (userId) {
        void logMediaGeneration(userId, {
          mediaType: 'video',
          prompt: prompt.trim(),
          model: 'ALFINIX Video',
          aspectRatio,
          resolution,
          status: 'unavailable',
          note: full.slice(0, 300),
        }).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!videoUrl) return;
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = `alfinix-video-${Date.now()}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();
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

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-slate-50 dark:bg-[#080C12] transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">
              {t.video.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {t.video.subtitle}
            </p>
          </div>
          {userId && (
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {language === 'sw' ? 'Salio la video:' : 'Video credits:'}{' '}
              <span className="text-amber-600 dark:text-amber-300 font-semibold">
                {videoCredits}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-amber-50/80 dark:bg-[#0E141E] border border-amber-200/80 dark:border-amber-500/25 p-4 flex items-start gap-3 text-xs leading-relaxed">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-800 dark:text-amber-200">
              {t.video.availabilityTitle}
            </p>
            <p className="text-slate-700 dark:text-slate-300">{t.video.paidNotice}</p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'text'
                ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.video.tabText}
          </button>
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'image'
                ? 'bg-white dark:bg-teal-500/20 text-teal-700 dark:text-teal-200 shadow-xs dark:shadow-none'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.video.tabImage}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-xs">
            {mode === 'image' && (
              <div>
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
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-white/20 hover:border-amber-500 bg-slate-50 dark:bg-[#080C12] p-4 flex flex-col items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                >
                  {refImageUrl ? (
                    <>
                      <img
                        src={refImageUrl}
                        alt={refImageName}
                        className="max-h-32 rounded-lg object-contain"
                      />
                      <span className="truncate max-w-full text-slate-500 dark:text-slate-400">
                        {refImageName}
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      <span>
                        {language === 'sw' ? 'Pakia picha ya kuanzia' : 'Upload starting frame'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Prompt
              </span>
              <textarea
                rows={4}
                maxLength={1500}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={t.video.promptPlaceholder}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-500 focus:outline-none resize-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Ratio</span>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                  className="w-full rounded-lg bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Length</span>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as '5s' | '8s' | '10s')}
                  className="w-full rounded-lg bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="5s">5s</option>
                  <option value="8s">8s</option>
                  <option value="10s">10s</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Quality</span>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as '360p' | '720p')}
                  className="w-full rounded-lg bg-slate-50 dark:bg-[#080C12] border border-slate-300 dark:border-white/10 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="360p">360p</option>
                  <option value="720p">720p</option>
                </select>
              </label>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/25 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 via-sky-600 to-amber-600 text-white font-semibold text-sm hover:opacity-92 transition-opacity disabled:opacity-50"
            >
              {busy
                ? language === 'sw'
                  ? 'Inatengeneza video...'
                  : 'Generating video...'
                : t.video.generateBtn}
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col min-h-[340px] shadow-xs">
            {videoUrl ? (
              <div className="flex flex-col gap-3 flex-1">
                <video src={videoUrl} controls className="w-full rounded-xl bg-black max-h-[420px]" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {prompt}
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white/10 hover:opacity-90 text-xs text-white font-medium whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.video.download}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 text-slate-500 dark:text-slate-400">
                <Film className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                <p className="text-sm max-w-xs">
                  {language === 'sw'
                    ? 'Hakiki ya video itaonekana hapa ikitengenezwa na seva.'
                    : 'Your rendered MP4 preview will appear here once generated.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {logs.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.video.historyTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-white/[0.07] rounded-2xl bg-white dark:bg-[#0E141E] border border-slate-200 dark:border-white/[0.08] shadow-xs">
              {logs.map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm text-slate-900 dark:text-white truncate">{log.prompt}</p>
                    <p className="text-xs text-slate-500">
                      {log.resolution} · {log.aspectRatio} · {log.status} · {log.model}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteLog(log.id)}
                    aria-label="Delete"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/5 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
