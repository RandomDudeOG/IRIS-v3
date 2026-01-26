
import React from 'react';

interface ErrorOverlayProps {
  message: string;
  onReset: () => void;
}

const ErrorOverlay: React.FC<ErrorOverlayProps> = ({ message, onReset }) => {
  const parts = message.split(': ');
  const code = parts[0] || 'UNKNOWN_FAULT';
  const detail = parts[1] || 'Neural sync interrupted due to unforeseen core exception.';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-6">
      <div className="w-full max-w-md bg-black/80 border-2 border-rose-500/40 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(244,63,94,0.2),inset_0_0_20px_rgba(244,63,94,0.1)] animate-[scaleIn_0.3s_ease-out]">
        
        {/* Header */}
        <div className="p-6 border-b border-rose-500/20 bg-rose-500/5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/40 text-rose-500 animate-pulse">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h2 className="font-orbitron text-[10px] text-rose-500 tracking-[0.4em] uppercase">Diagnostic Warning</h2>
            <p className="text-[14px] text-white font-bold tracking-tight mt-0.5">{code}</p>
          </div>
        </div>

        {/* Content */}
        <div className="p-8 space-y-6">
          <div className="p-4 bg-rose-500/5 rounded-2xl border border-rose-500/10">
            <p className="text-[11px] text-rose-100/70 leading-relaxed font-light font-mono tracking-tight italic">
              "{detail}"
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-[8px] font-orbitron text-rose-500/40 uppercase tracking-[0.2em] px-1">Suggested Protocols</h3>
            <ul className="space-y-2">
              <li className="flex items-center gap-3 text-[10px] text-slate-400 font-mono">
                <span className="text-rose-500/60 font-bold tracking-tighter">[01]</span>
                Verify hardware connectivity and permissions.
              </li>
              <li className="flex items-center gap-3 text-[10px] text-slate-400 font-mono">
                <span className="text-rose-500/60 font-bold tracking-tighter">[02]</span>
                Refresh browser neural cache.
              </li>
            </ul>
          </div>

          <button
            onClick={onReset}
            className="w-full bg-rose-500 hover:bg-rose-400 text-white font-orbitron py-4 rounded-2xl transition-all text-[10px] tracking-[0.4em] uppercase shadow-[0_4px_20px_rgba(244,63,94,0.4)] hover:scale-[1.02] active:scale-95"
          >
            Re-Initialize Core
          </button>
          
          <p className="text-center text-[7px] text-rose-500/30 font-mono uppercase tracking-[0.5em] mt-2">
            System status: Critical_Failure // Log ID: {Math.floor(Math.random() * 1000000)}
          </p>
        </div>
      </div>

      <style>{`
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.9) translateY(20px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default ErrorOverlay;
