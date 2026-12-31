import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';
import type { Language } from '../lib/types';

interface PWAInstallButtonProps {
  language: Language;
  variant?: 'header' | 'bar';
  onDismissBar?: () => void;
}

export function PWAInstallButton({
  language,
  variant = 'header',
  onDismissBar,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const label = language === 'sw' ? 'Sakinisha' : 'Install App';
  const barTitle =
    language === 'sw'
      ? 'Sakinisha ALFINIX AI kwenye simu au kompyuta yako'
      : 'Install ALFINIX AI on your phone or desktop';

  const guideModal = showGuide ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.72)' }}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-6 space-y-4 relative shadow-2xl"
        style={{
          backgroundColor: '#16161e',
          border: '1px solid #2e2e3d',
          color: '#ffffff',
        }}
      >
        <button
          type="button"
          onClick={() => setShowGuide(false)}
          aria-label="Close"
          className="alfinix-icon-btn absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: '#13282b', border: '1px solid rgba(32,214,194,0.45)' }}
          >
            <Smartphone className="w-5 h-5" style={{ color: '#20D6C2' }} />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              {language === 'sw' ? 'Sakinisha ALFINIX AI' : 'Install ALFINIX AI'}
            </h3>
            <p className="text-xs" style={{ color: '#a1a1b5' }}>
              {language === 'sw' ? 'Tumia kama programu ya simu' : 'Run it like a native app'}
            </p>
          </div>
        </div>

        {isIOS ? (
          <ol className="text-sm space-y-2 leading-relaxed list-decimal list-inside" style={{ color: '#e4e4ee' }}>
            <li>
              {language === 'sw' ? 'Bonyeza kitufe cha ' : 'Tap the '}
              <strong>Share</strong>
              {language === 'sw' ? ' kwenye Safari.' : ' button in Safari.'}
            </li>
            <li>
              {language === 'sw' ? 'Shuka chini na uchague ' : 'Scroll down and tap '}
              <strong>Add to Home Screen</strong>.
            </li>
            <li>
              {language === 'sw' ? 'Bonyeza ' : 'Tap '}
              <strong>Add</strong>.
            </li>
          </ol>
        ) : (
          <ol className="text-sm space-y-2 leading-relaxed list-decimal list-inside" style={{ color: '#e4e4ee' }}>
            <li>
              {language === 'sw'
                ? 'Fungua menyu ya kivinjari chako (alama za nukta tatu ⋮).'
                : 'Open your browser menu (three dots ⋮ or share icon).'}
            </li>
            <li>
              {language === 'sw' ? 'Chagua ' : 'Tap '}
              <strong>Install app</strong>
              {language === 'sw' ? ' au ' : ' or '}
              <strong>Add to Home screen</strong>.
            </li>
            <li>
              {language === 'sw'
                ? 'Fungua ALFINIX AI moja kwa moja kutoka skrini yako.'
                : 'Launch ALFINIX AI directly from your home screen.'}
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="alfinix-hdr-btn w-full justify-center"
          style={{ height: '40px', fontSize: '13px' }}
        >
          {language === 'sw' ? 'Sawa' : 'Got it'}
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'bar') {
    return (
      <>
        <div className="alfinix-install-bar">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src="/pwa-192x192.png"
              alt="ALFINIX AI"
              className="w-7 h-7 rounded-lg shrink-0"
              style={{ border: '1px solid #2e2e3d' }}
            />
            <span className="truncate font-medium" style={{ color: '#f4f4f8' }}>
              {barTitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleClick()}
              className="alfinix-hdr-btn alfinix-hdr-btn-install"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
            {onDismissBar && (
              <button
                type="button"
                onClick={onDismissBar}
                aria-label="Dismiss install bar"
                className="alfinix-icon-btn"
                style={{ padding: '5px' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="alfinix-hdr-btn alfinix-hdr-btn-install"
        title={label}
        aria-label={label}
      >
        <Download className="w-3 h-3 shrink-0" />
        <span>Install App</span>
      </button>
      {guideModal}
    </>
  );
}
