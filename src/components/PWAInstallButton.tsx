import React, { useState } from 'react';
import { Download, Monitor, CheckCircle, Smartphone, HelpCircle, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'nav' | 'banner' | 'pill';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'nav' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // If already installed as standalone app, show small badge or hide
  if (isInstalled) {
    return (
      <span className="hidden sm:flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
        <CheckCircle className="w-3 h-3" />
        Vampiee App Active
      </span>
    );
  }

  // Desktop or Android Chrome / Edge 1-click install
  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-rose-950/40 transition-all cursor-pointer animate-pulse"
        title="Install Vampiee as an app on phone or laptop"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  // Fallback / Guidance for manual shortcut & iOS
  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
        title="Install Vampiee on phone or laptop"
      >
        <Monitor className="w-3.5 h-3.5 text-rose-400" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Monitor className="w-5 h-5 text-rose-400" />
                <h3 className="text-base font-bold text-white">
                  Install Vampiee — Phone & Laptop
                </h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-1.5">
                <strong className="text-emerald-400 font-mono block">📱 Android Phone:</strong>
                <p>1. Local mode: laptop runs Vampiee, phone on same Wi-Fi scans the QR in the laptop window. Or open this page in <strong>Chrome</strong>, tap <strong>Install App</strong> above (or ⋮ menu).</p>
                <p>2. Tap <strong>Install / Add to Home screen</strong>. Vampiee icon appears like a normal app.</p>
                <p>3. Open it, enter your access code once. Teach her: type <strong>remember: ...</strong></p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-1.5">
                <strong className="text-indigo-400 font-mono block">💻 Laptop (Chrome / Edge):</strong>
                <p>1. Click <strong>Install App</strong> above, or the install icon in the address bar.</p>
                <p>2. Confirm <strong>Install</strong> — shortcut goes to Desktop / Start menu / Dock.</p>
                <p>Same account, same memory as phone.</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-rose-500/30 space-y-2.5">
                <strong className="text-rose-400 font-mono block">
                  Direct Laptop Download (Always-on-Top + Laptop Navigator):
                </strong>
                <p className="text-slate-400 text-[11px]">
                  Download the native Desktop Companion package directly to your laptop so Vampiee can run standalone, browse laptop folders, and float over other apps:
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/vampiee/download/desktop-bundle?appUrl=${encodeURIComponent(window.location.origin)}`}
                    download="Vampiee-Desktop-Agent-Bundle.zip"
                    className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-bold text-[11px] flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Full Desktop + Agent (.ZIP)
                  </a>
                  <a
                    href={`/api/vampiee/download/windows-launcher?appUrl=${encodeURIComponent(window.location.origin)}`}
                    download="Launch-Vampiee-Windows.bat"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-200 font-semibold text-[11px]"
                  >
                    Windows (.bat)
                  </a>
                  <a
                    href={`/api/vampiee/download/mac-launcher?appUrl=${encodeURIComponent(window.location.origin)}`}
                    download="Launch-Vampiee-Mac.command"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-purple-600 text-slate-200 font-semibold text-[11px]"
                  >
                    Mac (.command)
                  </a>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <strong className="text-indigo-400 font-mono block">Browser Install (Chrome / Edge / Brave):</strong>
                <p>1. Click the <strong>Install (computer with down arrow)</strong> icon in your address bar.</p>
                <p>2. Or open browser menu (⋮) &gt; <strong>"Install page as app"</strong> &gt; <strong>"Open as window"</strong>.</p>
              </div>

              {isIOS && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <strong className="text-indigo-400 font-mono block">iOS / iPad:</strong>
                  <p>Tap <strong>Share</strong> in Safari &gt; <strong>Add to Home Screen</strong>.</p>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowGuide(false)}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
