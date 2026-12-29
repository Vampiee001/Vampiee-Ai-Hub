import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Laptop,
  Download,
  FolderOpen,
  FileText,
  Monitor,
  PictureInPicture2,
  Cpu,
  HardDrive,
  RefreshCw,
  Terminal,
  ExternalLink,
  Sparkles,
  Play,
  Square,
  Camera,
  Mic,
  MicOff,
  ChevronRight,
  ArrowLeft,
  Search,
  CheckCircle2,
  AlertCircle,
  Clipboard,
  AppWindow,
  Layers,
  Code2,
  Folder,
  FileCode,
  Send,
  ShieldCheck,
  Zap,
  Globe,
} from 'lucide-react';
import { ConnectedAppItem, LaptopFileEntry, LocalAgentStatus } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface LaptopCompanionViewProps {
  isListening: boolean;
  isSpeaking: boolean;
  onToggleMic: () => void;
  lastReply: string;
  onSpeakCommand: (cmd: string) => void;
  onVocalize: (text: string) => void;
  connectedApps: ConnectedAppItem[];
}

const LOCAL_BRIDGE_URL = 'http://127.0.0.1:3737';
const BRIDGE_TOKEN_KEY = 'vampiee-bridge-token';
let bridgeTokenPrompted = false;

// All Local Laptop Bridge calls carry the user's bridge token. If it is
// missing or rejected (401), ask once for the token they set via
// VAMPIEE_BRIDGE_TOKEN when starting the bridge, store it, and retry.
async function bridgeFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const doFetch = (token: string | null) =>
    fetch(`${LOCAL_BRIDGE_URL}${path}`, {
      ...init,
      headers: {
        ...(init.headers || {}),
        ...(token ? { 'X-Vampiee-Token': token } : {}),
      },
    });

  let token: string | null = null;
  try {
    token = window.localStorage.getItem(BRIDGE_TOKEN_KEY);
  } catch {
    token = null;
  }

  const res = await doFetch(token);
  if (res.status !== 401 || bridgeTokenPrompted) return res;

  bridgeTokenPrompted = true;
  const entered = window.prompt(
    'Paste your Vampiee bridge token — the long random VAMPIEE_BRIDGE_TOKEN you set when starting the Local Laptop Bridge on your laptop:'
  );
  if (!entered || !entered.trim()) return res;
  const newToken = entered.trim();
  try {
    window.localStorage.setItem(BRIDGE_TOKEN_KEY, newToken);
  } catch {
    // Storage unavailable; still retry with the entered token this once.
  }
  return doFetch(newToken);
}

export const LaptopCompanionView: React.FC<LaptopCompanionViewProps> = ({
  isListening,
  isSpeaking,
  onToggleMic,
  lastReply,
  onSpeakCommand,
  onVocalize,
  connectedApps,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [activeSubTab, setActiveSubTab] = useState<'download_overlay' | 'laptop_files' | 'screen_vision' | 'native_apps'>(
    'download_overlay'
  );

  // Local Laptop Bridge Agent State
  const [agentStatus, setAgentStatus] = useState<LocalAgentStatus>({ connected: false });
  const [checkingAgent, setCheckingAgent] = useState(false);

  // Document Picture-in-Picture Floating Overlay State
  const [pipActive, setPipActive] = useState(false);
  const [pipNotice, setPipNotice] = useState<string | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  // Laptop File Navigator State (Hybrid: Local Agent FS OR Browser Folder Picker)
  const [fsMode, setFsMode] = useState<'browser' | 'agent'>('browser');
  const [currentFolderName, setCurrentFolderName] = useState<string>('No folder selected yet');
  const [currentPath, setCurrentPath] = useState<string>('~');
  const [parentPath, setParentPath] = useState<string>('');
  const [dirHistory, setDirHistory] = useState<Array<{ name: string; handle: any }>>([]);
  const [files, setFiles] = useState<LaptopFileEntry[]>([]);
  const [fileSearch, setFileSearch] = useState('');
  const [selectedFile, setSelectedFile] = useState<{ name: string; path: string; content: string; size?: number } | null>(
    null
  );
  const [fileQuestion, setFileQuestion] = useState('');
  const [fileAnalysis, setFileAnalysis] = useState<string | null>(null);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [fsError, setFsError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Other Apps Screen Vision Sync State
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [visionPrompt, setVisionPrompt] = useState(
    'Look at what is running in this app window right now and tell me the smartest next step or insights.'
  );
  const [visionAnalysis, setVisionAnalysis] = useState<string | null>(null);
  const [lastSnapshotUrl, setLastSnapshotUrl] = useState<string | null>(null);
  const [isAnalyzingScreen, setIsAnalyzingScreen] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Clipboard & Native Launch feedback
  const [clipboardText, setClipboardText] = useState<string | null>(null);
  const [launchFeedback, setLaunchFeedback] = useState<string | null>(null);

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const sharedOriginParam = encodeURIComponent(appOrigin);

  // Check if Local Laptop Agent (http://127.0.0.1:3737) is running on the user's laptop
  const checkLocalAgent = useCallback(async () => {
    setCheckingAgent(true);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1400);
      const res = await bridgeFetch('/health', { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        setAgentStatus({
          connected: true,
          hostname: data.hostname,
          platform: data.platform,
          arch: data.arch,
          homeDir: data.homeDir,
          cpus: data.cpus,
          totalMemGB: data.totalMemGB,
          freeMemGB: data.freeMemGB,
          uptimeMinutes: data.uptimeMinutes,
        });
        return true;
      }
    } catch {
      setAgentStatus({ connected: false });
    } finally {
      setCheckingAgent(false);
    }
    return false;
  }, []);

  useEffect(() => {
    checkLocalAgent();
  }, [checkLocalAgent]);

  // Attach screen capture stream to video element when active
  useEffect(() => {
    if (videoRef.current && screenStream) {
      videoRef.current.srcObject = screenStream;
    }
  }, [screenStream]);

  // Cleanup screen stream on unmount
  useEffect(() => {
    return () => {
      if (screenStream) {
        screenStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [screenStream]);

  // Sync live Vampiee reply into floating Picture-in-Picture window if open
  useEffect(() => {
    if (!pipWindowRef.current || pipWindowRef.current.closed) return;
    const replyEl = pipWindowRef.current.document.getElementById('vampiee-pip-reply');
    const statusEl = pipWindowRef.current.document.getElementById('vampiee-pip-status');
    if (replyEl) {
      replyEl.textContent = lastReply || 'Vampiee ready on top of your laptop apps.';
    }
    if (statusEl) {
      statusEl.textContent = isListening
        ? 'LISTENING...'
        : isSpeaking
        ? 'SPEAKING...'
        : 'FLOATING OVER APPS';
    }
  }, [lastReply, isListening, isSpeaking]);

  // Launch Always-On-Top Floating Companion Window (Document Picture-in-Picture API)
  const handleToggleFloatingOverlay = async () => {
    setPipNotice(null);

    if (pipActive && pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setPipActive(false);
      return;
    }

    const docPip = (window as unknown as { documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> } }).documentPictureInPicture;

    if (!docPip) {
      setPipNotice(
        'Floating PiP requires Chrome/Edge 116+ outside a sandboxed frame. Click "Install to Laptop" or download the Electron Desktop Bundle below for system-wide Always-On-Top (Ctrl+Shift+V).'
      );
      return;
    }

    try {
      const pipWin = await docPip.requestWindow({ width: 390, height: 500 });
      pipWindowRef.current = pipWin;
      setPipActive(true);

      const doc = pipWin.document;
      doc.body.style.margin = '0';
      doc.body.style.background = '#090a10';
      doc.body.style.color = '#e2e8f0';
      doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      doc.body.style.display = 'flex';
      doc.body.style.flexDirection = 'column';
      doc.body.style.height = '100vh';
      doc.body.style.padding = '14px';
      doc.body.style.boxSizing = 'border-box';

      doc.body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:10px;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="width:32px;height:32px;border-radius:10px;background:linear-gradient(135deg,#e11d48,#7e22ce);display:flex;align-items:center;justify-content:center;font-size:16px;">🦇</div>
            <div>
              <div style="font-weight:800;font-size:13px;color:#fff;letter-spacing:0.5px;">VAMPIEE OVERLAY</div>
              <div id="vampiee-pip-status" style="font-size:10px;font-family:monospace;color:#34d399;">FLOATING OVER APPS</div>
            </div>
          </div>
          <button id="vampiee-pip-mic" style="background:#e11d48;color:#fff;border:none;border-radius:10px;padding:7px 12px;font-size:11px;font-weight:700;cursor:pointer;">🎙️ Speak</button>
        </div>

        <div id="vampiee-pip-reply" style="flex:1;overflow-y:auto;background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:12px;font-size:12px;line-height:1.5;color:#cbd5e1;margin-bottom:12px;">
          ${(lastReply || 'Vampiee is floating always-on-top over your other laptop apps!').replace(/</g, '&lt;')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
          <button id="vampiee-pip-brief" style="background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:7px;font-size:11px;font-weight:600;cursor:pointer;">⚡ Briefing</button>
          <button id="vampiee-pip-trade" style="background:#1e293b;color:#34d399;border:1px solid #334155;border-radius:8px;padding:7px;font-size:11px;font-weight:600;cursor:pointer;">📈 Portfolio Check</button>
        </div>

        <form id="vampiee-pip-form" style="display:flex;gap:6px;">
          <input id="vampiee-pip-input" type="text" placeholder="Command Vampiee..." style="flex:1;background:#020617;border:1px solid #334155;border-radius:9px;padding:8px 10px;font-size:12px;color:#fff;outline:none;" />
          <button type="submit" style="background:#9333ea;color:#fff;border:none;border-radius:9px;padding:8px 12px;font-size:11px;font-weight:700;cursor:pointer;">Send</button>
        </form>
      `;

      doc.getElementById('vampiee-pip-mic')?.addEventListener('click', () => onToggleMic());
      doc.getElementById('vampiee-pip-brief')?.addEventListener('click', () =>
        onSpeakCommand('Vampiee, give me an ultra-concise executive status check while I work in my other apps.')
      );
      doc.getElementById('vampiee-pip-trade')?.addEventListener('click', () =>
        onSpeakCommand('Vampiee, summarize my portfolio balance and top trading opportunities today.')
      );
      doc.getElementById('vampiee-pip-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = doc.getElementById('vampiee-pip-input') as HTMLInputElement | null;
        if (input && input.value.trim()) {
          onSpeakCommand(input.value.trim());
          input.value = '';
        }
      });

      pipWin.addEventListener('pagehide', () => {
        setPipActive(false);
        pipWindowRef.current = null;
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPipNotice(
        `Floating PiP blocked in this preview frame (${msg}). Use "Install to Laptop" or download the Windows/Mac Launcher or Electron Bundle below to run natively outside the browser frame.`
      );
    }
  };

  // Helper: Load directory entries from Browser File System Access API
  const readBrowserDirectoryHandle = async (dirHandle: any, stack: Array<{ name: string; handle: any }>) => {
    const entries: LaptopFileEntry[] = [];
    for await (const [name, handle] of dirHandle.entries()) {
      entries.push({
        name,
        path: [...stack.map((s) => s.name), name].join('/'),
        isDirectory: handle.kind === 'directory',
        handle,
      });
    }
    entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
    setFsMode('browser');
    setFiles(entries);
    setDirHistory(stack);
    setCurrentFolderName(stack.map((s) => s.name).join(' / '));
    setSelectedFile(null);
    setFileAnalysis(null);
    setFsError(null);
  };

  // Pick a real folder on the user's laptop using File System Access API
  const handlePickLaptopFolder = async () => {
    setFsError(null);
    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<any> }).showDirectoryPicker;
    if (!picker) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const dirHandle = await picker();
      await readBrowserDirectoryHandle(dirHandle, [{ name: dirHandle.name, handle: dirHandle }]);
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string };
      if (errObj?.name === 'AbortError') return;
      // Fallback for cross-origin iframe where showDirectoryPicker is restricted
      setFsError(
        'Direct folder handle picker is restricted inside embedded iframes — opening standard Laptop Folder Import instead.'
      );
      folderInputRef.current?.click();
    }
  };

  // Fallback: <input webkitdirectory> folder reader
  const handleFallbackFolderInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const loaded: LaptopFileEntry[] = [];
    let rootName = 'Selected Laptop Folder';
    for (let i = 0; i < Math.min(fileList.length, 300); i++) {
      const f = fileList[i];
      const rel = (f as unknown as { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (i === 0 && rel.includes('/')) {
        rootName = rel.split('/')[0];
      }
      loaded.push({
        name: rel,
        path: rel,
        isDirectory: false,
        size: f.size,
        modified: new Date(f.lastModified).toLocaleDateString(),
        fileObj: f,
      });
    }
    setFsMode('browser');
    setDirHistory([]);
    setCurrentFolderName(`${rootName} (${loaded.length} files loaded)`);
    setFiles(loaded);
    setSelectedFile(null);
    setFileAnalysis(null);
    setFsError(null);
  };

  // Navigate via Local Laptop Agent (http://127.0.0.1:3737)
  const loadAgentDirectory = async (targetPath: string) => {
    setFsError(null);
    try {
      const res = await bridgeFetch(`/fs/list?path=${encodeURIComponent(targetPath)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to read laptop folder');
      setFsMode('agent');
      setCurrentPath(data.currentPath);
      setParentPath(data.parentPath || '');
      setCurrentFolderName(data.currentPath);
      setFiles(data.items || []);
      setSelectedFile(null);
      setFileAnalysis(null);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : 'Unable to reach Local Laptop Agent.');
    }
  };

  const handleOpenEntry = async (entry: LaptopFileEntry) => {
    setFsError(null);
    if (entry.isDirectory) {
      if (fsMode === 'agent') {
        await loadAgentDirectory(entry.path);
      } else if (entry.handle) {
        await readBrowserDirectoryHandle(entry.handle, [...dirHistory, { name: entry.name, handle: entry.handle }]);
      }
      return;
    }

    // Open & read file content
    try {
      let textContent = '';
      let size = entry.size || 0;

      if (fsMode === 'agent') {
        const res = await bridgeFetch(`/fs/read?path=${encodeURIComponent(entry.path)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cannot read file');
        textContent = data.content;
        size = data.size;
      } else if (entry.handle) {
        const file: File = await entry.handle.getFile();
        size = file.size;
        textContent = await file.text();
      } else if (entry.fileObj) {
        size = entry.fileObj.size;
        textContent = await entry.fileObj.text();
      }

      setSelectedFile({
        name: entry.name,
        path: entry.path,
        content: textContent.slice(0, 60000),
        size,
      });
      setFileAnalysis(null);
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : 'Failed to preview file content');
    }
  };

  const handleGoUpFolder = async () => {
    if (fsMode === 'agent' && parentPath) {
      await loadAgentDirectory(parentPath);
    } else if (fsMode === 'browser' && dirHistory.length > 1) {
      const prevStack = dirHistory.slice(0, -1);
      const target = prevStack[prevStack.length - 1];
      await readBrowserDirectoryHandle(target.handle, prevStack);
    }
  };

  const handleAnalyzeSelectedFile = async () => {
    if (!selectedFile) return;
    setIsAnalyzingFile(true);
    setFileAnalysis(null);
    try {
      const res = await fetch('/api/vampiee/analyze-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          filePath: selectedFile.path,
          content: selectedFile.content,
          question: fileQuestion.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.analysis) {
        setFileAnalysis(data.analysis);
        if (data.spokenSummary) onVocalize(data.spokenSummary);
      } else {
        setFsError(data.error || 'File analysis failed');
      }
    } catch (err: unknown) {
      setFsError(err instanceof Error ? err.message : 'Network error analyzing file');
    } finally {
      setIsAnalyzingFile(false);
    }
  };

  // Start capturing another app window / laptop screen
  const handleStartScreenShare = async () => {
    setScreenError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' } as MediaTrackConstraints,
        audio: false,
      });
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        setScreenStream(null);
      });
      setScreenStream(stream);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setScreenError(`Screen/Window share cancelled or blocked (${msg}).`);
    }
  };

  const handleStopScreenShare = () => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
    }
  };

  const handleCaptureAndAnalyzeApp = async (customQ?: string) => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    // Scale down safely to keep payload crisp and fast
    const maxW = 1280;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setLastSnapshotUrl(dataUrl);
    const base64 = dataUrl.split(',')[1];

    setIsAnalyzingScreen(true);
    setScreenError(null);
    try {
      const res = await fetch('/api/vampiee/vision-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          question: customQ || visionPrompt,
        }),
      });
      const data = await res.json();
      if (data.analysis) {
        setVisionAnalysis(data.analysis);
        if (data.spokenSummary) onVocalize(data.spokenSummary);
      } else {
        setScreenError(data.error || 'Vision analysis failed');
      }
    } catch (err: unknown) {
      setScreenError(err instanceof Error ? err.message : 'Error analyzing app frame');
    } finally {
      setIsAnalyzingScreen(false);
    }
  };

  // Launch Native OS app through Local Laptop Agent
  const handleLaunchNativeApp = async (target: string, label: string, type: 'app' | 'open_path' = 'app') => {
    setLaunchFeedback(null);
    try {
      const res = await bridgeFetch('/os/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, type }),
      });
      const data = await res.json();
      if (res.ok) {
        setLaunchFeedback(`Launched ${label} on your laptop!`);
        onVocalize(`Opening ${label} on your laptop.`);
      } else {
        setLaunchFeedback(`Could not launch ${label}: ${data.error}`);
      }
    } catch {
      setLaunchFeedback('Start the downloaded Local Laptop Agent first so Vampiee can launch native OS apps.');
    }
  };

  // Sync Clipboard from any other laptop app
  const handleReadClipboardForVampiee = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setClipboardText(text);
        onSpeakCommand(
          `Vampiee, I just copied this from another app on my laptop. Analyze or act on it concisely:\n\n${text.slice(
            0,
            2000
          )}`
        );
      } else {
        setLaunchFeedback('Clipboard is empty — copy text from any app first.');
      }
    } catch {
      setLaunchFeedback('Browser clipboard permission denied. Paste directly into Voice & Terminal.');
    }
  };

  const filteredFiles = files.filter((f) => f.name.toLowerCase().includes(fileSearch.toLowerCase()));

  return (
    <div className="h-full overflow-y-auto pr-1 space-y-6">
      {/* Hidden directory input fallback */}
      <input
        ref={folderInputRef}
        type="file"
        // @ts-expect-error webkitdirectory is supported in Chromium/Firefox/Safari
        webkitdirectory=""
        directory=""
        multiple
        className="hidden"
        onChange={handleFallbackFolderInput}
      />

      {/* Top Hero Banner: Download & OS Integration Status */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-[#151026] to-slate-950 border border-rose-500/30 p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-mono uppercase tracking-wider font-bold">
                Laptop Native Edition
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border flex items-center gap-1.5 ${
                  agentStatus.connected
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800/80 text-slate-400 border-slate-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    agentStatus.connected ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                {agentStatus.connected
                  ? `Local Laptop Agent Connected (${agentStatus.hostname} • ${agentStatus.platform})`
                  : 'Local Laptop Agent: Standby (Browser-Native Mode Active)'}
              </span>
              {isInstalled && (
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] font-mono">
                  ✓ Installed Standalone App
                </span>
              )}
            </div>

            <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <Laptop className="w-6 h-6 text-rose-400" />
              Run Vampiee Inside Your Laptop &amp; Over Other Apps
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Download Vampiee onto your Windows/Mac laptop as a standalone desktop app, float it{' '}
              <strong className="text-white">Always-on-Top</strong> over TradingView, Binance, Spotify, or VS Code,
              navigate directly into folders on your laptop, and let Vampiee see inside your other open apps.
            </p>
          </div>

          {/* Primary Instant Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={handleToggleFloatingOverlay}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all shadow-lg ${
                pipActive
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/60'
                  : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-950/60'
              }`}
              title="Pop out a floating Always-on-Top mini Vampiee window that stays over all your other laptop apps"
            >
              <PictureInPicture2 className="w-4 h-4" />
              {pipActive ? 'Floating Overlay Active (Close)' : 'Float Over Other Apps'}
            </button>

            {isInstallable && !isInstalled && (
              <button
                onClick={install}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-rose-950/60"
              >
                <Download className="w-4 h-4" />
                Install App to Laptop
              </button>
            )}

            <button
              onClick={checkLocalAgent}
              disabled={checkingAgent}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Check if the downloaded Local Laptop Bridge is running on port 3737"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingAgent ? 'animate-spin text-rose-400' : ''}`} />
              Sync Agent
            </button>
          </div>
        </div>

        {pipNotice && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{pipNotice}</span>
          </div>
        )}

        {/* Sub-navigation tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
          {[
            { id: 'download_overlay', label: '1. Download for Laptop', icon: <Download className="w-4 h-4" /> },
            { id: 'laptop_files', label: '2. Navigate Laptop Folders', icon: <FolderOpen className="w-4 h-4" /> },
            { id: 'screen_vision', label: '3. See Inside Other Apps', icon: <Monitor className="w-4 h-4" /> },
            { id: 'native_apps', label: '4. Control Native Apps & Clipboard', icon: <AppWindow className="w-4 h-4" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                activeSubTab === tab.id
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-950/50'
                  : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SUB-TAB 1: DOWNLOAD FOR LAPTOP & ALWAYS-ON-TOP */}
      {activeSubTab === 'download_overlay' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Option 1: Full Electron + Local Laptop Agent Bundle (.zip) */}
          <div className="p-5 rounded-2xl bg-slate-900/90 border border-rose-500/40 flex flex-col justify-between space-y-4 shadow-xl">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Layers className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold uppercase">
                  Full Power Pack
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white">
                Vampiee Desktop App + Local Laptop Agent (.ZIP)
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Complete downloadable laptop software package containing:
              </p>
              <ul className="text-xs text-slate-300 space-y-1.5">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-white">Always-on-Top Electron App</strong> (Global hotkey{' '}
                    <code className="px-1 bg-slate-800 rounded text-rose-300">Ctrl+Shift+V</code> to float over any app)
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-white">Local Laptop Bridge</strong> (<code className="text-emerald-300">local-bridge.mjs</code>) to browse your allowed folders (Documents/Desktop by default, token-protected) &amp; open native programs
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>One-click Windows <code className="text-slate-200">.bat</code> &amp; Mac <code className="text-slate-200">.sh</code> starters</span>
                </li>
              </ul>
            </div>

            <a
              href={`/api/vampiee/download/desktop-bundle?appUrl=${sharedOriginParam}`}
              download="Vampiee-Desktop-Agent-Bundle.zip"
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-950/50 transition-all"
            >
              <Download className="w-4 h-4" />
              Download Desktop Bundle (.ZIP)
            </a>
          </div>

          {/* Option 2: Zero-Install Windows & Mac Desktop Window Launchers */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <Laptop className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  1-Second Setup
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white">Instant OS Desktop Launchers</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Want Vampiee on your laptop Desktop or Taskbar immediately with no Node.js or install steps? Download the launcher for your OS and double-click it to open Vampiee in a clean standalone app window.
              </p>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                <p>✓ Runs outside regular browser tabs</p>
                <p>✓ Pin straight to Windows Taskbar or Mac Dock</p>
                <p>✓ Opens this Brain Hub workspace (local/browser)</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`/api/vampiee/download/windows-launcher?appUrl=${sharedOriginParam}`}
                download="Launch-Vampiee-Windows.bat"
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-blue-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-slate-700 hover:border-blue-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Windows (.bat)
              </a>
              <a
                href={`/api/vampiee/download/mac-launcher?appUrl=${sharedOriginParam}`}
                download="Launch-Vampiee-Mac.command"
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-purple-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-slate-700 hover:border-purple-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                macOS (.command)
              </a>
            </div>
          </div>

          {/* Option 3: Browser Standalone PWA + System Telemetry */}
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Cpu className="w-6 h-6" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {agentStatus.connected ? 'AGENT ONLINE' : 'PWA READY'}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white">Laptop Telemetry &amp; PWA Status</h3>

              {agentStatus.connected ? (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Host / OS:</span>
                    <span className="text-emerald-400 font-bold">
                      {agentStatus.hostname} ({agentStatus.platform}/{agentStatus.arch})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">CPU Cores:</span>
                    <span className="text-white">{agentStatus.cpus} Logical Cores</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Memory Free:</span>
                    <span className="text-indigo-300">
                      {agentStatus.freeMemGB} GB / {agentStatus.totalMemGB} GB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Home Path:</span>
                    <span className="text-slate-300 truncate max-w-[160px]">{agentStatus.homeDir}</span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-400">
                  <p>
                    <strong className="text-slate-200">Native Browser Install:</strong> Works offline with service worker caching and dedicated desktop icon.
                  </p>
                  <p>
                    <strong className="text-slate-200">Local Agent Bridge:</strong> Extract the ZIP bundle and double-click{' '}
                    <code className="text-rose-300">Start-Vampiee-Windows.bat</code> (or <code className="text-rose-300">Start-Vampiee-Mac.sh</code>) to unlock full OS control.
                  </p>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setActiveSubTab('laptop_files')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <FolderOpen className="w-4 h-4" />
                Browse Laptop Files Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: LAPTOP FILE & FOLDER NAVIGATOR */}
      {activeSubTab === 'laptop_files' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Directory Browser */}
          <div className="lg:col-span-5 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col space-y-3 min-h-[480px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-rose-400" />
                  Laptop File Navigator
                </h3>
                <p className="text-[11px] text-slate-400 truncate max-w-[260px]" title={currentFolderName}>
                  {currentFolderName}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handlePickLaptopFolder}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open Laptop Folder
                </button>
                {agentStatus.connected && (
                  <button
                    onClick={() => loadAgentDirectory('~')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-semibold cursor-pointer"
                    title="Browse entire laptop via Local Agent"
                  >
                    Home (~)
                  </button>
                )}
              </div>
            </div>

            {fsError && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                {fsError}
              </div>
            )}

            {/* Quick Navigation & Search */}
            <div className="flex items-center gap-2">
              {(dirHistory.length > 1 || (fsMode === 'agent' && parentPath)) && (
                <button
                  onClick={handleGoUpFolder}
                  className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white cursor-pointer"
                  title="Up one folder"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder="Filter files in folder..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {agentStatus.connected && (
              <div className="flex gap-1.5 flex-wrap">
                {['~', '~/Desktop', '~/Documents', '~/Downloads'].map((quickPath) => (
                  <button
                    key={quickPath}
                    onClick={() => loadAgentDirectory(quickPath)}
                    className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer ${
                      fsMode === 'agent' && currentPath.endsWith(quickPath.replace('~/', ''))
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {quickPath}
                  </button>
                ))}
              </div>
            )}

            {/* File List */}
            <div className="flex-1 overflow-y-auto space-y-1 max-h-[380px] pr-1">
              {filteredFiles.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-3">
                  <FolderOpen className="w-10 h-10 text-slate-700" />
                  <div>
                    <p className="text-xs font-semibold text-slate-300">No laptop folder opened yet</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Click <strong className="text-rose-400">"Open Laptop Folder"</strong> above to let Vampiee browse
                      your Documents, Downloads, Desktop, or code folders.
                    </p>
                  </div>
                </div>
              ) : (
                filteredFiles.map((entry) => (
                  <button
                    key={entry.path}
                    onClick={() => handleOpenEntry(entry)}
                    className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selectedFile?.path === entry.path
                        ? 'bg-rose-600/20 border-rose-500/50 text-white'
                        : 'bg-slate-950/60 hover:bg-slate-800/80 border-slate-800/80 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.isDirectory ? (
                        <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : entry.name.match(/\.(ts|tsx|js|jsx|py|json|md|csv)$/i) ? (
                        <FileCode className="w-4 h-4 text-indigo-400 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="text-xs font-medium truncate">{entry.name}</span>
                    </div>
                    {entry.isDirectory ? (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    ) : entry.size !== undefined ? (
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {(entry.size / 1024).toFixed(1)} KB
                      </span>
                    ) : null}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Right: File Inspector + Vampiee AI File Analysis */}
          <div className="lg:col-span-7 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col space-y-3 min-h-[480px]">
            {selectedFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-indigo-400" />
                      {selectedFile.name}
                    </h4>
                    <span className="text-[10px] font-mono text-slate-500">{selectedFile.path}</span>
                  </div>
                  {agentStatus.connected && fsMode === 'agent' && (
                    <button
                      onClick={() => handleLaunchNativeApp(selectedFile.path, selectedFile.name, 'open_path')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open on Laptop
                    </button>
                  )}
                </div>

                <pre className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-slate-300 overflow-auto max-h-56 whitespace-pre-wrap break-all">
                  {selectedFile.content || '[Empty or binary file]'}
                </pre>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={fileQuestion}
                    onChange={(e) => setFileQuestion(e.target.value)}
                    placeholder="Ask Vampiee about this laptop file (e.g., summarize, audit bugs, extract trade data)..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    onClick={handleAnalyzeSelectedFile}
                    disabled={isAnalyzingFile}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isAnalyzingFile ? 'Analyzing...' : 'Ask Vampiee'}
                  </button>
                </div>

                {fileAnalysis && (
                  <div className="p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-xs text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                    <span className="text-[10px] font-mono text-indigo-400 uppercase font-bold block mb-1">
                      Vampiee File Intelligence:
                    </span>
                    {fileAnalysis}
                  </div>
                )}
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
                <FileCode className="w-12 h-12 text-slate-700" />
                <h4 className="text-sm font-bold text-slate-300">Select any file from your laptop</h4>
                <p className="text-xs text-slate-500 max-w-md">
                  Vampiee can read code, trade CSV exports, notes, contracts, JSON configs, and markdown directly from
                  your laptop folders and give instant spoken or written insights.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SEE INSIDE OTHER APPS (SCREEN VISION SYNC) */}
      {activeSubTab === 'screen_vision' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-rose-400" />
                  Other-Apps Screen Vision (only when Mark shares screen)
                </h3>
                <p className="text-xs text-slate-400">
                  Share any open app on your laptop (TradingView, Binance, Excel, VS Code, Chrome) so Vampiee can see it and assist live.
                </p>
              </div>

              {!screenStream ? (
                <button
                  onClick={handleStartScreenShare}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <Play className="w-3.5 h-3.5" />
                  Share Other App / Screen
                </button>
              ) : (
                <button
                  onClick={handleStopScreenShare}
                  className="px-4 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop Sharing
                </button>
              )}
            </div>

            {screenError && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {screenError}
              </div>
            )}

            <div className="aspect-video w-full rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center relative">
              {screenStream ? (
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
              ) : (
                <div className="text-center p-6 space-y-2">
                  <Monitor className="w-12 h-12 text-slate-700 mx-auto" />
                  <p className="text-xs font-semibold text-slate-300">No app window shared yet</p>
                  <p className="text-[11px] text-slate-500 max-w-sm">
                    Click <strong>"Share Other App / Screen"</strong> above, pick any app window on your laptop, and Vampiee will read it with multimodal AI vision.
                  </p>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {screenStream && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={visionPrompt}
                    onChange={(e) => setVisionPrompt(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                    placeholder="What should Vampiee look at in this app?"
                  />
                  <button
                    onClick={() => handleCaptureAndAnalyzeApp()}
                    disabled={isAnalyzingScreen}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {isAnalyzingScreen ? 'Reading App...' : 'Analyze Frame'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Analyze this trading chart & suggest entry/TP/SL levels',
                    'Read this error or code and tell me how to fix it',
                    'Summarize the numbers & action items visible here',
                  ].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => {
                        setVisionPrompt(preset);
                        handleCaptureAndAnalyzeApp(preset);
                      }}
                      disabled={isAnalyzingScreen}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-slate-300 hover:text-white border border-slate-700 cursor-pointer"
                    >
                      ⚡ {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-800">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Vampiee App Insights (local/demo unless connected)
            </h4>

            {lastSnapshotUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-800 max-h-36 bg-slate-950">
                <img src={lastSnapshotUrl} alt="Captured app frame" className="w-full h-full object-cover opacity-80" />
              </div>
            )}

            <div className="flex-1 rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs text-slate-200 whitespace-pre-wrap overflow-y-auto leading-relaxed max-h-[340px]">
              {visionAnalysis ||
                'Share another app window and click "Analyze Frame" so Vampiee can read charts, emails, orderbooks, spreadsheets, or code running inside other apps on your laptop.'}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CONTROL NATIVE APPS & CLIPBOARD BRIDGE */}
      {activeSubTab === 'native_apps' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Native OS Apps Launcher via Local Laptop Agent */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-rose-400" />
                  Launch Native Apps Inside Your Laptop
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Powered by the Vampiee Local Laptop Bridge (http://127.0.0.1:3737).
                </p>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  agentStatus.connected
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                }`}
              >
                {agentStatus.connected ? 'READY' : 'NEEDS AGENT'}
              </span>
            </div>

            {launchFeedback && (
              <div className="p-2.5 rounded-xl bg-slate-950 border border-indigo-500/30 text-xs text-indigo-200">
                {launchFeedback}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'explorer', label: 'Files / Finder', emoji: '📁' },
                { id: 'terminal', label: 'Terminal / CMD', emoji: '⌨️' },
                { id: 'vscode', label: 'VS Code', emoji: '💻' },
                { id: 'spotify', label: 'Spotify App', emoji: '🎧' },
                { id: 'chrome', label: 'Chrome Browser', emoji: '🌐' },
                { id: 'calculator', label: 'Calculator', emoji: '🧮' },
              ].map((nativeApp) => (
                <button
                  key={nativeApp.id}
                  onClick={() => handleLaunchNativeApp(nativeApp.id, nativeApp.label)}
                  className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-rose-500/40 text-left flex items-center gap-2.5 cursor-pointer transition-all"
                >
                  <span className="text-lg">{nativeApp.emoji}</span>
                  <span className="text-xs font-bold text-slate-200">{nativeApp.label}</span>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-800">
              <h4 className="text-xs font-bold text-slate-300 mb-2">Launch Your Real Trading &amp; Web Apps</h4>
              <div className="flex flex-wrap gap-2">
                {connectedApps.slice(0, 8).map((app) => (
                  <a
                    key={app.id}
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-rose-600/20 border border-slate-800 hover:border-rose-500/40 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Globe className="w-3 h-3 text-rose-400" />
                    <span>{app.name}</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Cross-App Clipboard & Voice Bridge */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clipboard className="w-4 h-4 text-purple-400" />
                Cross-App Clipboard &amp; Voice Sync
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Copy any text, ticker, email, contract, or code snippet from any app on your laptop, then click below to pull it straight into Vampiee AI without switching windows manually.
              </p>

              <button
                onClick={handleReadClipboardForVampiee}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                Read Clipboard &amp; Ask Vampiee Now
              </button>

              {clipboardText && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono max-h-32 overflow-y-auto">
                  {clipboardText}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-white">Voice Command Always Ready</p>
                  <p className="text-[11px] text-slate-400">
                    {isListening ? 'Listening right now...' : 'Click Speak to command Vampiee hands-free'}
                  </p>
                </div>
              </div>
              <button
                onClick={onToggleMic}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {isListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                {isListening ? 'Listening' : 'Speak'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
