
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AppState, TranscriptionItem, ApiKey } from './types';
import { IRISSounds } from './utils/audio';
import { liveBackend, BackendEvent } from './iris-brain';
import VoiceVisualizer from './components/VoiceVisualizer';
import Settings from './components/Settings';
import ErrorOverlay from './components/ErrorOverlay';
import FaceAuthenticator from './components/FaceAuthenticator';

const App: React.FC = () => {
  // UI State
  const [appState, setAppState] = useState<AppState>(AppState.LOCKED);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcriptions, setTranscriptions] = useState<TranscriptionItem[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  
  // Local Config
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [textInput, setTextInput] = useState('');
  const [soundsEnabled, setSoundsEnabled] = useState(true);

  // Refs for DOM
  const videoRef = useRef<HTMLVideoElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const apiKeysRef = useRef<ApiKey[]>([]);

  // Sync refs
  useEffect(() => { apiKeysRef.current = apiKeys; }, [apiKeys]);
  useEffect(() => { IRISSounds.setEnabled(soundsEnabled); }, [soundsEnabled]);

  // Initial Mount Log
  useEffect(() => {
    console.log("[IRIS-UI] App mounted. Current State:", AppState.LOCKED);
  }, []);

  // Backend Subscription
  useEffect(() => {
    const unsubscribe = liveBackend.subscribe((event: BackendEvent) => {
      switch (event.type) {
        case 'STATE_CHANGE':
          console.log("[IRIS-UI] Received State Change:", event.payload);
          setAppState(event.payload);
          break;
        case 'TRANSCRIPTION':
          const { user, ai } = event.payload;
          setTranscriptions(prev => {
             const newItems: TranscriptionItem[] = [];
             if (user) newItems.push({ type: 'user', text: user, timestamp: Date.now() });
             if (ai) newItems.push({ type: 'ai', text: ai, timestamp: Date.now() });
             return [...prev, ...newItems].slice(-10);
          });
          break;
        case 'ERROR':
          console.error("[IRIS-UI] Backend Error Report:", event.payload);
          setErrorMessage(event.payload);
          break;
        case 'AUDIO_LEVEL':
          // Optional: You could pass this to visualizer via a Ref if you want super accurate metering
          break;
      }
    });
    return unsubscribe;
  }, []);

  const isLive = useMemo(() => 
    [AppState.LISTENING, AppState.SPEAKING, AppState.THINKING, AppState.CONNECTING].includes(appState),
    [appState]
  );

  // Auto-scroll chat
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [transcriptions]);

  // Orb Colors
  useEffect(() => {
    const orb1 = document.getElementById('orb-1');
    const orb2 = document.getElementById('orb-2');
    if (!orb1 || !orb2) return;

    const colors = {
      [AppState.IDLE]: { o1: '#06b6d4', o2: '#1e1b4b', op: '0.25' },
      [AppState.LOCKED]: { o1: '#be123c', o2: '#000000', op: '0.6' },
      [AppState.LISTENING]: { o1: '#22d3ee', o2: '#0891b2', op: '0.4' },
      [AppState.CONNECTING]: { o1: '#22d3ee', o2: '#0891b2', op: '0.3' },
      [AppState.THINKING]: { o1: '#8b5cf6', o2: '#4c1d95', op: '0.4' },
      [AppState.SPEAKING]: { o1: '#f43f5e', o2: '#22d3ee', op: '0.45' },
      [AppState.ERROR]: { o1: '#991b1b', o2: '#000000', op: '0.5' }
    };
    const cfg = colors[appState] || colors[AppState.IDLE];
    orb1.style.backgroundColor = cfg.o1;
    orb1.style.opacity = cfg.op;
    orb2.style.backgroundColor = cfg.o2;
  }, [appState]);

  // Camera Logic
  const stopCamera = useCallback(() => {
    console.log("[IRIS-UI] Stopping optical sensors.");
    if (videoRef.current?.srcObject) (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    setIsCameraActive(false);
    IRISSounds.play('toggle');
  }, []);

  const startCamera = useCallback(async () => {
    console.log("[IRIS-UI] Activating optical sensors...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setIsCameraActive(true);
      if(appState !== AppState.LOCKED) IRISSounds.play('toggle');
      console.log("[IRIS-UI] Optical sensors active.");
    } catch (err) { 
        console.error("[IRIS-UI] Optical sensor failure:", err);
        if (appState !== AppState.LOCKED) {
           IRISSounds.play('error');
           setErrorMessage("OPTICAL_SENSOR_FAILURE");
        }
    }
  }, [appState]);

  // Auto-start camera if Locked
  useEffect(() => {
    if (appState === AppState.LOCKED && !isCameraActive) startCamera();
  }, [appState, isCameraActive, startCamera]);

  const captureFrame = useCallback((): string | null => {
      if (!videoRef.current || !isCameraActive) return null;
      if (videoRef.current.readyState < 2) return null;
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(videoRef.current, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
  }, [isCameraActive]);

  // Session Handlers
  const handleStartSession = () => {
     console.log("[IRIS-UI] Manual session engage trigger.");
     liveBackend.connect(process.env.API_KEY as string, apiKeysRef.current);
  };

  const handleStopSession = (target: AppState = AppState.IDLE) => {
     console.log("[IRIS-UI] Manual session abort trigger.");
     liveBackend.disconnect(target);
  };

  const handleSendText = () => {
    if (!textInput.trim()) return;
    IRISSounds.play('click');
    const text = textInput.trim();
    setTextInput('');
    liveBackend.sendText(text, process.env.API_KEY as string);
  };

  return (
    <div className="h-screen w-screen relative flex flex-col bg-transparent p-2 md:p-4 font-inter select-none z-10 overflow-hidden box-border">
      
      {/* HEADER PANELS */}
      <div className="w-full flex justify-between items-start z-50 pointer-events-none flex-shrink-0">
        <div className="w-[260px] p-3 bg-black/40 backdrop-blur-2xl border border-cyan-400/40 rounded-lg flex flex-col gap-1.5 pointer-events-auto border-glow-cyan">
          <div className="flex items-center gap-2">
             <div className={`w-2 h-2 rounded-full ${appState === AppState.IDLE ? 'bg-slate-500' : (appState === AppState.LOCKED ? 'bg-rose-500 animate-pulse' : 'bg-cyan-400 animate-pulse shadow-[0_0_12px_rgba(34,211,238,1)]')}`}></div>
             <span className={`font-orbitron text-[13px] tracking-[0.3em] uppercase font-bold text-glow-cyan ${appState === AppState.LOCKED ? 'text-rose-500' : 'text-cyan-400'}`}>{appState}</span>
          </div>
          <div className="flex flex-col gap-0.5 text-[8px] font-mono text-cyan-400/70 uppercase tracking-widest pt-1.5 border-t border-cyan-400/20">
            <div className="flex justify-between"><span>CORE_IDENT:</span><span className="text-cyan-400">IRIS-2.5-X</span></div>
            <div className="flex justify-between"><span>LINK_STAT:</span><span className={isLive ? "text-cyan-400 font-bold" : "text-slate-500"}>{isLive ? 'CONNECTED' : (appState === AppState.LOCKED ? 'LOCKED' : 'DORMANT')}</span></div>
          </div>
        </div>

        <div className="w-[260px] p-3 bg-black/40 backdrop-blur-2xl border border-cyan-400/40 rounded-lg text-right flex flex-col gap-1.5 pointer-events-auto border-glow-cyan">
           <span className="font-orbitron text-[11px] text-cyan-400 tracking-[0.2em] uppercase font-bold text-glow-cyan text-center w-full">Environmental_OS</span>
           <div className="flex flex-col gap-0.5 text-[8px] font-mono text-cyan-400/70 uppercase tracking-widest pt-1.5 border-t border-cyan-400/20">
              <div className="flex justify-between"><span className="text-left">OPTICAL:</span><span className={isCameraActive ? "text-cyan-400 font-bold" : "text-rose-900"}>{isCameraActive ? 'LOCKED' : 'OFF'}</span></div>
              <div className="flex justify-between"><span className="text-left">ACOUSTIC:</span><span className={!isMuted ? "text-cyan-400 font-bold" : "text-slate-500"}>{!isMuted ? 'LISTENING' : 'OFF'}</span></div>
           </div>
        </div>
      </div>

      {/* CENTER COMPONENT */}
      <div className="flex-grow flex items-center justify-center pointer-events-none relative -my-8">
        
        {/* Visualizer */}
        <div className={`w-full max-w-lg aspect-square scale-60 md:scale-75 transform translate-y-2 transition-all duration-500 ${appState === AppState.LOCKED ? 'opacity-0 blur-xl' : 'opacity-100'}`}>
          <VoiceVisualizer isActive={appState !== AppState.IDLE && appState !== AppState.LOCKED} isSpeaking={appState === AppState.SPEAKING} />
        </div>

        {/* LOCKED STATE UI */}
        {appState === AppState.LOCKED && (
           <FaceAuthenticator 
             isCameraActive={isCameraActive}
             captureFrame={captureFrame}
             onAuthenticated={() => {
                 setAppState(AppState.IDLE);
                 stopCamera();
             }}
             onError={(msg) => console.log(msg)}
           />
        )}
        
        {/* OPTICAL OVERLAY */}
        <div className={`absolute transition-all duration-700 ${
            appState === AppState.LOCKED 
            ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 md:w-80 md:h-80 opacity-40 mix-blend-overlay z-0 rounded-full overflow-hidden blur-sm' 
            : `top-4 right-0 w-48 h-32 md:w-56 md:h-36 ${isCameraActive ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'}`
        }`}>
           <div className={`w-full h-full bg-black/95 overflow-hidden relative shadow-2xl ${appState !== AppState.LOCKED ? 'rounded-xl border border-cyan-400/50' : ''}`}>
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover grayscale brightness-150 contrast-150 opacity-90 mix-blend-screen" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 to-transparent"></div>
           </div>
        </div>
      </div>

      {/* BOTTOM CONTROLS PANEL */}
      <div className={`w-full max-w-5xl mx-auto flex flex-col gap-2 z-50 flex-shrink-0 mb-2 px-1 transition-all ${appState === AppState.LOCKED ? 'opacity-20 pointer-events-none blur-sm' : 'opacity-100'}`}>
        
        {/* CHAT LOG */}
        <div className="w-full h-20 bg-black/50 backdrop-blur-3xl border border-cyan-400/30 rounded-lg p-2 relative overflow-hidden flex flex-col border-glow-cyan shadow-xl">
          <div ref={scrollRef} className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-1 mask-linear-gradient">
            {transcriptions.length === 0 ? (
              <div className="m-auto text-cyan-400/20 font-orbitron text-[10px] tracking-[2em] uppercase select-none">Standby</div>
            ) : (
              transcriptions.map((t, i) => (
                <div key={i} className={`flex flex-col ${t.type === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`text-[10px] px-2 py-0.5 rounded-md max-w-[90%] font-light tracking-wide border transition-all ${t.type === 'user' ? 'bg-cyan-400/20 border-cyan-400/60 text-cyan-50' : 'bg-white/5 border-white/20 text-slate-100'}`}>
                    {t.text}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* INPUT BAR */}
        <div className="w-full flex items-center gap-2 h-12">
            <div className="flex h-full gap-2">
                <button onClick={() => setShowSettings(true)} className="h-full w-12 flex items-center justify-center bg-black/70 border border-cyan-400/40 text-cyan-400/60 hover:text-cyan-400 transition-all rounded-lg pointer-events-auto">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path></svg>
                </button>
                <button onClick={() => handleStopSession(AppState.LOCKED)} className="h-full w-12 flex items-center justify-center bg-black/70 border border-rose-500/30 text-rose-500/60 hover:text-rose-500 transition-all rounded-lg pointer-events-auto">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                </button>
            </div>

            <div className={`flex-1 h-full flex items-center bg-black/80 border rounded-lg transition-all pointer-events-auto ${inputMode === 'text' ? 'border-cyan-400 border-glow-cyan' : 'border-white/20'}`}>
                <input 
                  ref={inputRef} type="text" value={textInput} 
                  onChange={(e) => setTextInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendText()}
                  placeholder={inputMode === 'voice' ? "Acoustic feed active..." : "Terminal override..."}
                  className="flex-1 bg-transparent py-2 px-4 text-[12px] font-mono tracking-widest text-white focus:outline-none placeholder-cyan-900/60"
                />
            </div>

            <div className="flex items-center gap-1.5 p-1 bg-black/70 border border-white/20 rounded-lg h-full pointer-events-auto">
                <button onClick={() => setIsMuted(!isMuted)} className={`h-full w-10 flex flex-col items-center justify-center gap-0.5 rounded border transition-all ${!isMuted ? 'bg-cyan-400/20 border-cyan-400 text-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.5)]' : 'bg-rose-500/10 border-rose-500/50 text-rose-500'}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={!isMuted ? "M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" : "M18.364 18.364L5.636 5.636" } /></svg>
                </button>

                <button onClick={() => setInputMode(inputMode === 'voice' ? 'text' : 'voice')} className={`h-full w-10 flex flex-col items-center justify-center gap-0.5 rounded border border-cyan-400/40 text-cyan-400/70 bg-cyan-400/10 hover:border-cyan-400 transition-all`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h10a2 2 0 012 2v14a2 2 0 01-2 2z" /></svg>
                </button>

                <button onClick={isCameraActive ? stopCamera : startCamera} className={`h-full w-10 flex flex-col items-center justify-center gap-0.5 rounded border transition-all ${isCameraActive ? 'bg-cyan-400/20 border-cyan-400 text-cyan-400' : 'bg-rose-500/10 border-rose-500/50 text-rose-500'}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                </button>

                <button onClick={isLive ? () => handleStopSession() : handleStartSession} disabled={appState === AppState.CONNECTING} className={`w-20 h-full rounded flex flex-col items-center justify-center transition-all border-2 relative overflow-hidden ${isLive ? 'bg-rose-500/30 border-rose-500 text-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.6)]' : 'bg-cyan-400/30 border-cyan-400 text-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.4)]'}`}>
                    <div className={`absolute inset-0 animate-pulse opacity-30 ${isLive ? 'bg-rose-500' : 'bg-cyan-400'}`}></div>
                    <span className="text-[7px] font-orbitron font-bold tracking-[0.2em] z-10 uppercase">{isLive ? 'ABORT' : 'ENGAGE'}</span>
                </button>
            </div>
        </div>
      </div>

      {/* FOOTER - COMPACT */}
      <div className="w-full flex justify-between items-center font-orbitron text-[8px] text-cyan-400/40 tracking-[1.2em] uppercase pointer-events-none pb-2 flex-shrink-0">
        <span>UPLINK: {isLive ? 'ACTIVE' : 'IDLE'}</span>
        <span className="animate-pulse">IRIS_OS_v2.5</span>
        <span>OPTICS: {isCameraActive ? 'LIVE' : 'IDLE'}</span>
      </div>

      {appState === AppState.ERROR && errorMessage && <ErrorOverlay message={errorMessage} onReset={() => { setAppState(AppState.IDLE); setErrorMessage(null); }} />}
      {showSettings && (
        <Settings 
          apiKeys={apiKeys} 
          onAddKey={(n, v) => setApiKeys(p => [...p, { id: crypto.randomUUID(), name: n, value: v, status: 'active' }])} 
          onRemoveKey={(id) => setApiKeys(p => p.filter(k => k.id !== id))} 
          onClose={() => setShowSettings(false)} 
          soundsEnabled={soundsEnabled} 
          onToggleSounds={() => setSoundsEnabled(!soundsEnabled)} 
          isCameraActive={isCameraActive}
          onToggleCamera={isCameraActive ? stopCamera : startCamera}
        />
      )}

      <style>{`
        .mask-linear-gradient {
          mask-image: linear-gradient(to bottom, transparent, black 15%, black 85%, transparent);
          -webkit-mask-image: linear-gradient(to bottom, transparent, black 15%, black 85%, transparent);
        }
      `}</style>
    </div>
  );
};

export default App;
