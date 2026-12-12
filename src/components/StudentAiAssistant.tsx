import React, { useState, useRef, useEffect, FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, Send, ChevronDown, 
  CheckCircle, FileText
} from 'lucide-react';
import AiLiveOrb, { AiOrbState } from './AiLiveOrb';

function RobotAvatar({ state = 'idle', size = 'md' }: { state?: AiOrbState; size?: 'sm' | 'md' | 'lg' }): JSX.Element {
  const isSm = size === 'sm';
  const dimClass = isSm ? 'w-8 h-8' : 'w-10 h-10';
  const imgScale = isSm ? 'scale-140 translate-y-0.5' : 'scale-135 translate-y-1';

  return (
    <div className={`relative ${dimClass} shrink-0 flex items-center justify-center`}>
      {/* 1. Reactive Status Aura / Ring */}
      {state === 'thinking' && (
        <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-cyan-300 lg-avatar-spin-ring opacity-85 blur-[2px]" />
      )}
      {state === 'responding' && (
        <div className="absolute -inset-1 rounded-full bg-emerald-400/60 animate-pulse blur-[3px]" />
      )}
      {state === 'idle' && (
        <div className="absolute -inset-0.5 rounded-full bg-cyan-400/30 blur-[2px]" />
      )}

      {/* 2. Glass Frame & Robot Portrait */}
      <div className={`relative w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-slate-800 to-slate-950 border ${
        state === 'thinking' 
          ? 'border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.5)]' 
          : state === 'responding'
          ? 'border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)]'
          : 'border-cyan-400/50 shadow-[0_0_8px_rgba(34,211,238,0.25)]'
      }`}>
        <img
          src="/student-ai-robot.webp"
          alt="EvaluX AI"
          width="32"
          height="32"
          loading="lazy"
          decoding="async"
          className={`w-full h-full object-cover object-top ${imgScale} select-none pointer-events-none`}
        />
      </div>

      {/* 3. Live Status Dot */}
      <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-slate-900 ${
        state === 'thinking'
          ? 'bg-cyan-400 animate-ping'
          : state === 'responding'
          ? 'bg-emerald-400 animate-pulse'
          : 'bg-emerald-500'
      }`} />
    </div>
  );
}

// Lightweight Markdown Formatter to render **bold**, `code`, *italic* cleanly
function renderInlineMarkdown(str: string): React.ReactNode {
  if (!str) return str;
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*.*?\*\*|`.*?`|\*.*?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(str)) !== null) {
    if (match.index > lastIndex) {
      parts.push(str.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={keyIdx++} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={keyIdx++} className="px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 font-mono text-[11px]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={keyIdx++} className="italic text-slate-300">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(token);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < str.length) {
    parts.push(str.slice(lastIndex));
  }
  return parts.length > 0 ? parts : str;
}

export interface AssistantMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  source_assignment?: string;
  activity_type?: string;
  timestamp: string;
}

export interface StudentAiAssistantProps {
  assignments?: any[];
  apiBase?: string;
}

export default function StudentAiAssistant({ 
  assignments = [], 
  apiBase = 'http://localhost:8000/api' 
}: StudentAiAssistantProps): JSX.Element | null {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedAsgId, setSelectedAsgId] = useState<string>('ALL');
  const [input, setInput] = useState<string>('');
  const [orbState, setOrbState] = useState<AiOrbState>('idle');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: "**Hello! I am your EvaluX Student AI Assistant.**\n\nI am grounded in your department's active ABL assignments, institutional report templates, 60:40 rubrics, and deadlines.\n\nAsk me anything or select one of the quick prompts below.",
      source_assignment: 'Institutional Guidelines',
      activity_type: 'DAIT Regulations',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const scrollToBottom = (): void => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages]);

  const quickPrompts = [
    { label: "Formatting Rules", query: "What are the mandatory formatting rules and sections for my report?" },
    { label: "Submission Deadline", query: "When is the submission deadline for this activity?" },
    { label: "60:40 Rubric Split", query: "Explain the 60:40 Continuous Assessment rubric and viva evaluation." },
    { label: "Format Penalty", query: "How does the automated format penalty scanner deduct marks?" },
    { label: "CO-PO Outcomes", query: "What are the Course and Program Outcomes (CO-PO) mapped to this activity?" }
  ];

  const handleSendMessage = async (queryText?: string): Promise<void> => {
    const query = (queryText || input).trim();
    if (!query || orbState === 'thinking') return;

    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setOrbState('thinking');

    try {
      const payload = {
        question: query,
        assignment_id: selectedAsgId === 'ALL' ? null : selectedAsgId
      };

      const cleanBase = apiBase.replace(/\/+$/, '');
      let res: Response;
      try {
        res = await fetch(`${cleanBase}/student/ai-assistant`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (err) {
        // Fallback to relative /api path
        res = await fetch('/api/student/ai-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      setOrbState('responding');

      const botMsg: AssistantMessage = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: data.answer || "I received your question but couldn't generate a specific response.",
        source_assignment: data.source_assignment || 'Active Assignment Context',
        activity_type: data.activity_type || 'Case Study Analysis',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, botMsg]);

      setTimeout(() => {
        setOrbState('idle');
      }, 1400);

    } catch (err: any) {
      console.error('[StudentAiAssistant] Query error:', err);
      setOrbState('idle');

      const errorMsg: AssistantMessage = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        text: "**Connection Error:** Unable to reach the assistant engine right now. Please verify your backend server is active on `http://localhost:8000`.",
        source_assignment: 'Network Diagnostic',
        activity_type: 'System Notice',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, errorMsg]);
    }
  };

  const renderFormattedMarkdown = (text: string): React.ReactNode => {
    return text.split('\n').map((line, idx) => {
      if (line.startsWith('### ')) {
        return <h4 key={idx} className="text-sm font-bold text-cyan-300 mt-2 mb-1">{renderInlineMarkdown(line.replace('### ', ''))}</h4>;
      }
      if (line.startsWith('#### ')) {
        return <h5 key={idx} className="text-xs font-bold text-white mt-2 mb-1">{renderInlineMarkdown(line.replace('#### ', ''))}</h5>;
      }
      if (line.startsWith('> ')) {
        return (
          <div key={idx} className="p-2.5 my-1.5 bg-cyan-950/40 border-l-2 border-cyan-400 rounded-r-lg text-xs text-cyan-200">
            {renderInlineMarkdown(line.replace('> ', ''))}
          </div>
        );
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <div key={idx} className="flex items-start gap-1.5 my-0.5 ml-1 text-slate-200">
            <span className="text-cyan-400 font-bold">•</span>
            <span>{renderInlineMarkdown(line.replace(/^[-*]\s+/, ''))}</span>
          </div>
        );
      }
      if (/^\d+\.\s/.test(line)) {
        const match = line.match(/^\d+\./);
        return (
          <div key={idx} className="flex items-start gap-1.5 my-0.5 ml-1 text-slate-200">
            <span className="text-indigo-400 font-semibold">{match ? match[0] : ''}</span>
            <span>{renderInlineMarkdown(line.replace(/^\d+\.\s+/, ''))}</span>
          </div>
        );
      }
      if (!line.trim()) {
        return <div key={idx} className="h-1.5" />;
      }
      return <p key={idx} className="leading-relaxed text-slate-200">{renderInlineMarkdown(line)}</p>;
    });
  };

  // Reusable Chat Drawer Interior
  const renderChatContent = () => (
    <>
      {/* Decorative Optical Edge Refraction Overlay */}
      <div className="liquid-rim-overlay pointer-events-none" />

      {/* Header */}
      <div className="relative p-4 pb-3 border-b border-white/10 flex items-center justify-between bg-black/20 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <RobotAvatar state={orbState} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white tracking-tight">EvaluX AI Assistant</h3>
              <span className="px-1.5 py-0.5 text-[9px] font-bold text-cyan-300 bg-cyan-950/70 border border-cyan-500/40 rounded-md">
                RAG Grounded
              </span>
            </div>
            <p className="text-[10px] text-slate-300 font-medium">
              {orbState === 'thinking' ? 'Consulting assignment ground truth...' : 'Rubrics, formatting and deadline guidance'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Close Assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Assignment Context Selector */}
      <div className="px-4 py-2 bg-black/30 border-b border-white/5 flex items-center justify-between text-xs shrink-0">
        <span className="text-slate-200 text-[11px] font-semibold shrink-0 flex items-center gap-1">
          <FileText className="w-3.5 h-3.5 text-cyan-400" /> Active Context:
        </span>
        <div className="relative w-2/3">
          <select
            value={selectedAsgId}
            onChange={(e) => setSelectedAsgId(e.target.value)}
            className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-2.5 py-1 text-[11px] text-cyan-300 font-semibold focus:outline-none focus:border-cyan-400 cursor-pointer appearance-none truncate pr-6"
          >
            <option value="ALL">All Active Activities (General)</option>
            {assignments.map(a => (
              <option key={a.id} value={a.id}>
                {a.assignment_number || a.activity_number}: {a.topic_title}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Quick-Prompt Chips Carousel */}
      <div className="px-3 py-2 bg-black/20 border-b border-white/5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {quickPrompts.map((chip, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(chip.query)}
            disabled={orbState === 'thinking'}
            className="shrink-0 px-3 py-1.5 rounded-full text-[10px] font-medium bg-white/5 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 border border-white/10 hover:border-cyan-400/40 transition-all duration-200 cursor-pointer disabled:opacity-50 active:scale-[0.96] transform-gpu"
            style={{ transitionTimingFunction: 'var(--ease-liquid)' }}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            {m.sender === 'user' ? (
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-cyan-500/80 via-indigo-600/80 to-purple-600/80 px-4 py-2.5 text-xs text-white shadow-md border border-cyan-400/30 font-medium">
                {m.text}
              </div>
            ) : (
              <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-black/40 border border-white/10 p-3.5 text-xs text-slate-100 shadow-lg backdrop-blur-md space-y-1.5">
                <div className="space-y-1">
                  {renderFormattedMarkdown(m.text)}
                </div>

                {/* Source Attribution Badge */}
                {m.source_assignment && (
                  <div className="pt-2 mt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-300">
                    <span className="flex items-center gap-1 text-cyan-400 font-semibold truncate max-w-[240px]">
                      <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                      {m.source_assignment}
                    </span>
                    <span className="font-mono text-slate-300 font-semibold shrink-0">{m.timestamp}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {/* Thinking / Typing Pulse Indicator */}
        {orbState === 'thinking' && (
          <div className="flex items-center gap-2 text-xs text-cyan-400 bg-black/40 border border-cyan-500/20 rounded-2xl p-3 w-fit backdrop-blur-md">
            <RobotAvatar state="thinking" size="sm" />
            <span className="font-medium animate-pulse">Evaluating assignment context & rubrics...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Prompt Input Bar */}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-3 bg-black/40 border-t border-white/10 backdrop-blur-xl flex items-center gap-2 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about rubrics, formatting rules, deadlines..."
          disabled={orbState === 'thinking'}
          className="flex-1 bg-slate-900/90 backdrop-blur-xl border border-white/15 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 shadow-[inset_0_1.5px_2px_rgba(0,0,0,0.4)] transition-all font-sans disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!input.trim() || orbState === 'thinking'}
          className="w-10 h-10 rounded-2xl liquid-btn bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white flex items-center justify-center cursor-pointer shadow-[0_4px_16px_rgba(6,182,212,0.4),inset_0_1px_1px_rgba(255,255,255,0.5)] border border-white/20 disabled:opacity-40 transition-all active:scale-[0.96] shrink-0"
          title="Send Query"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </>
  );

  // Portal to body to avoid containing-block bugs
  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* MOBILE BACKDROP (When Open on < 768px Screens) */}
      {isOpen && (
        <div 
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] z-[9998] md:hidden pointer-events-auto transition-opacity duration-200"
        />
      )}

      {/* MOBILE RESPONSIVE BOTTOM SHEET (< 768px Screens) */}
      {isOpen && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-3 bottom-3 h-[min(80dvh,600px)] z-[9999] md:hidden pointer-events-auto liquid-card-dark rounded-[2rem] flex flex-col overflow-hidden border border-white/20 shadow-[0_24px_70px_rgba(0,0,0,0.7),0_0_40px_rgba(6,182,212,0.2),inset_0_1.5px_2px_rgba(255,255,255,0.3)] font-sans animate-slide-up"
        >
          {renderChatContent()}
        </div>
      )}

      {/* UNIFIED DESKTOP & FLOATING LAUNCHER WRAPPER */}
      <div className="fixed bottom-5 right-6 z-[9999] flex items-end justify-end gap-4 pointer-events-none">
        {/* DESKTOP CHAT BOX POPOVER (Anchored Directly Beside the Robot to its immediate left) */}
        {isOpen && (
          <div 
            onClick={(e) => e.stopPropagation()}
            className="hidden md:flex w-[400px] lg:w-[430px] max-w-[calc(100vw-160px)] h-[min(580px,calc(100dvh-96px))] pointer-events-auto liquid-card-dark rounded-[2.2rem] flex-col overflow-hidden border border-white/20 shadow-[0_24px_70px_rgba(0,0,0,0.7),0_0_40px_rgba(6,182,212,0.2),inset_0_1.5px_2px_rgba(255,255,255,0.3)] origin-bottom-right lg-popover-enter font-sans"
          >
            {renderChatContent()}
          </div>
        )}

        {/* 3D STANDING ROBOT LAUNCHER */}
        {/* On mobile: tucked/hidden when sheet is open to prevent overlapping chat input; restored on close */}
        <div className={`pointer-events-auto shrink-0 flex flex-col items-center ${isOpen ? 'hidden md:flex' : 'flex'}`}>
          <button
            type="button"
            onClick={() => setIsOpen(prev => !prev)}
            className="group flex flex-col items-center cursor-pointer select-none focus:outline-none transition-all duration-300 active:scale-[0.96]"
            aria-label={isOpen ? "Close EvaluX Student AI Assistant" : "Open EvaluX Student AI Assistant"}
            title="EvaluX Student AI Assistant"
          >
            {/* Robot Figure + Aura + Shadow Wrapper */}
            <div 
              className="relative flex flex-col items-center transform-gpu transition-all duration-400 ease-out group-hover:scale-[1.06] group-hover:-translate-y-1.5"
              style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }}
            >
              {/* Ambient Radial Aura behind chest/head */}
              <div 
                className="absolute top-2 w-20 h-20 rounded-full pointer-events-none lg-student-aura-pulse blur-xl transition-all duration-300 group-hover:scale-125"
                style={{
                  background: 'radial-gradient(circle, rgba(34, 211, 238, 0.32) 0%, rgba(99, 102, 241, 0.20) 50%, transparent 75%)'
                }}
              />

              {/* 3D Standing Robot Asset with Floating Motion */}
              <div className="lg-student-robot-float transform-gpu relative z-10 flex flex-col items-center">
                <img
                  src="/student-ai-robot.webp"
                  alt="EvaluX AI Assistant"
                  width="74"
                  height="128"
                  loading="lazy"
                  decoding="async"
                  className="h-28 sm:h-32 w-auto object-contain drop-shadow-[0_12px_24px_rgba(37,99,235,0.22)] group-hover:drop-shadow-[0_16px_32px_rgba(6,182,212,0.45)] transition-all duration-300 select-none pointer-events-none"
                  draggable={false}
                />
              </div>

              {/* Floor Contact Shadow */}
              <div className="w-16 h-2 bg-black/40 blur-sm rounded-full -mt-1 lg-student-robot-shadow pointer-events-none" />
            </div>

            {/* EvaluX AI Frosted Liquid Glass Pill Badge */}
            <div 
              className="mt-1 px-3 py-1 rounded-full backdrop-blur-xl flex items-center gap-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.85)] border border-white/60 transition-all duration-300 group-hover:border-cyan-300/80 group-hover:shadow-[0_4px_20px_rgba(6,182,212,0.25)]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.72)'
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="text-[11px] font-bold text-[#090D16] tracking-tight whitespace-nowrap">
                EvaluX AI
              </span>
            </div>
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
