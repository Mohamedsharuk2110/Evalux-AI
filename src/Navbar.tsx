import React from 'react';

interface NavbarProps {
  currentUser?: {
    name: string;
    role: string;
  } | null;
  onLogout?: () => void;
}

export default function Navbar({ currentUser, onLogout }: NavbarProps): JSX.Element {
  return (
    <header className="sticky top-0 z-40 bg-slate-950 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center">
          <img 
            src="/evalux-final-logo.png" 
            alt="EVALUX AI" 
            className="w-10 h-10 object-contain rounded-xl drop-shadow-[0_0_12px_rgba(0,245,255,0.4)]" 
          />
        </div>
        <div>
          <div className="flex items-center">
            <span className="text-xl font-black tracking-tight text-white">EVALU</span>
            <span className="text-xl font-black text-cyan-400 drop-shadow-[0_0_10px_rgba(0,245,255,0.7)]">X</span>
            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold text-indigo-400 bg-indigo-950/70 border border-indigo-800/60 rounded-md">AI</span>
          </div>
          <p className="text-[9px] font-bold tracking-[0.18em] text-slate-400 uppercase">
            Autonomous ABL Evaluation & Continuous Assessment Grading
          </p>
        </div>
      </div>

      {currentUser && (
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <div className="text-xs font-bold text-slate-100">{currentUser.name}</div>
              <div className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                Role: <strong className="text-cyan-400 font-mono">{currentUser.role}</strong>
              </div>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                className="p-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-rose-400 hover:border-rose-900/50 hover:bg-rose-950/20 transition-all text-xs font-bold cursor-pointer"
                title="Sign Out"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
