import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, ChevronDown, CheckCircle, FileText, AlertCircle } from 'lucide-react';

function RobotAvatar({ state = 'idle', size = 'md' }) {
  const isSm = size === 'sm';
  const dimClass = isSm ? 'w-8 h-8' : 'w-10 h-10';
  const imgScale = isSm ? 'scale-140 translate-y-0.5' : 'scale-135 translate-y-1';

  return (
    <div className={`relative ${dimClass} shrink-0 flex items-center justify-center pointer-events-none`}>
      {state === 'thinking' && (
        <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-cyan-400 via-indigo-500 to-sky-300 lg-avatar-spin-ring opacity-75 blur-[2px]" />
      )}
      {state === 'responding' && (
        <div className="absolute -inset-1 rounded-full bg-emerald-400/50 animate-pulse blur-[3px]" />
      )}
      {state === 'idle' && (
        <div className="absolute -inset-0.5 rounded-full bg-sky-300/35 blur-[2px]" />
      )}

      <div
        className={`relative w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-slate-100 to-indigo-50 border ${
          state === 'thinking'
            ? 'border-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.35)]'
            : state === 'responding'
            ? 'border-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.32)]'
            : 'border-white/90 shadow-sm'
        }`}
      >
        <img
          src="/student-ai-robot.webp"
          alt="EvaluX AI"
          width="32"
          height="32"
          loading="lazy"
          decoding="async"
          className={`w-full h-full object-cover object-top ${imgScale} select-none pointer-events-none`}
          draggable={false}
        />
      </div>

      <span
        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
          state === 'thinking'
            ? 'bg-indigo-500 animate-ping'
            : state === 'responding'
            ? 'bg-emerald-500 animate-pulse'
            : 'bg-emerald-500'
        }`}
      />
    </div>
  );
}

// Lightweight Markdown Formatter to render **bold**, `code`, *italic* cleanly on light ink
function renderInlineMarkdown(str) {
  if (!str) return str;
  const parts = [];
  const regex = /(\*\*.*?\*\*|`.*?`|\*.*?\*)/g;
  let lastIndex = 0;
  let match;
  let keyIdx = 0;

  while ((match = regex.exec(str)) !== null) {
    if (match.index > lastIndex) {
      parts.push(str.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={keyIdx++} className="font-bold text-[#090D16]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200/80 text-indigo-800 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={keyIdx++} className="italic text-[#334155]">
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

export default function StudentAiAssistant({
  assignments = [],
  apiBase = 'http://localhost:8000/api',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedAsgId, setSelectedAsgId] = useState('ALL');
  const [input, setInput] = useState('');
  const [orbState, setOrbState] = useState('idle'); // 'idle' | 'thinking' | 'responding'
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: "**Hello! I am your EvaluX Student AI Assistant.**\n\nI am grounded in your department's active ABL assignments, institutional report templates, 60:40 rubrics, and deadlines.\n\nAsk me anything or select one of the quick prompts below.",
      source_assignment: 'Institutional Guidelines',
      activity_type: 'DAIT Regulations',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const launcherBtnRef = useRef(null);
  const drawerRef = useRef(null);
  const wasOpenRef = useRef(false);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => setIsMobileViewport(mq.matches);
    syncViewport();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', syncViewport);
      return () => mq.removeEventListener('change', syncViewport);
    }
    mq.addListener(syncViewport);
    return () => mq.removeListener(syncViewport);
  }, []);

  // Lock page scroll only while mobile modal sheet is open; restore cleanly on close, unmount, or >=768px resize
  useEffect(() => {
    if (typeof document === 'undefined' || !isOpen || !isMobileViewport) {
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, isMobileViewport]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [isOpen, messages]);

  // Focus management: move focus into drawer on open, return to launcher on close
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const timer = setTimeout(() => {
        if (inputRef.current && !inputRef.current.disabled) {
          inputRef.current.focus();
        } else {
          const closeBtn = drawerRef.current?.querySelector('button');
          closeBtn?.focus();
        }
      }, 60);
      return () => clearTimeout(timer);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      requestAnimationFrame(() => {
        launcherBtnRef.current?.focus();
      });
    }
    return undefined;
  }, [isOpen]);

  // Escape dismissal + mobile modal Tab focus trap
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }
      if (e.key === 'Tab' && isMobileViewport && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!drawerRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isMobileViewport, handleClose]);

  const quickPrompts = [
    { label: 'Formatting Rules', query: 'What are the mandatory formatting rules and sections for my report?' },
    { label: 'Submission Deadline', query: 'When is the submission deadline for this activity?' },
    { label: '60:40 Rubric Split', query: 'Explain the 60:40 Continuous Assessment rubric and viva evaluation.' },
    { label: 'Format Penalty', query: 'How does the automated format penalty scanner deduct marks?' },
    { label: 'CO-PO Outcomes', query: 'What are the Course and Program Outcomes (CO-PO) mapped to this activity?' },
  ];

  const handleSendMessage = async (queryText) => {
    const query = (queryText || input).trim();
    if (!query || orbState === 'thinking') return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setOrbState('thinking');

    try {
      const payload = {
        question: query,
        assignment_id: selectedAsgId === 'ALL' ? null : selectedAsgId,
      };

      const cleanBase = apiBase.replace(/\/+$/, '');
      let res;
      try {
        res = await fetch(`${cleanBase}/student/ai-assistant`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        res = await fetch('/api/student/ai-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      setOrbState('responding');

      const botMsg = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: data.answer || "I received your question but couldn't generate a specific response.",
        source_assignment: data.source_assignment || 'Active Assignment Context',
        activity_type: data.activity_type || 'Case Study Analysis',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, botMsg]);

      setTimeout(() => {
        setOrbState('idle');
      }, 1400);
    } catch (err) {
      console.error('[StudentAiAssistant] Query error:', err);
      setOrbState('idle');

      const errorMsg = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        isError: true,
        text: '**Connection Error:** Unable to reach the assistant engine right now. Please verify your backend server is active on `http://localhost:8000`.',
        source_assignment: 'Network Diagnostic',
        activity_type: 'System Notice',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, errorMsg]);
    }
  };

  const renderFormattedMarkdown = (text) => {
    if (!text) return null;
    return text.split('\n').map((line, idx) => {
      if (line.startsWith('### ')) {
        return (
          <h4 key={idx} className="text-sm font-bold text-[#090D16] mt-2 mb-1">
            {renderInlineMarkdown(line.replace('### ', ''))}
          </h4>
        );
      }
      if (line.startsWith('#### ')) {
        return (
          <h5 key={idx} className="text-xs font-bold text-[#090D16] mt-2 mb-1">
            {renderInlineMarkdown(line.replace('#### ', ''))}
          </h5>
        );
      }
      if (line.startsWith('> ')) {
        return (
          <div
            key={idx}
            className="p-2.5 my-1.5 bg-indigo-50/75 border-l-2 border-indigo-500 rounded-r-lg text-xs text-indigo-950"
          >
            {renderInlineMarkdown(line.replace('> ', ''))}
          </div>
        );
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <div key={idx} className="flex items-start gap-2 my-0.5 ml-1 text-[#1E293B]">
            <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
            <span>{renderInlineMarkdown(line.replace(/^[-*]\s+/, ''))}</span>
          </div>
        );
      }
      if (/^\d+\.\s/.test(line)) {
        return (
          <div key={idx} className="flex items-start gap-1.5 my-0.5 ml-1 text-[#1E293B]">
            <span className="text-indigo-700 font-semibold">{line.match(/^\d+\./)[0]}</span>
            <span>{renderInlineMarkdown(line.replace(/^\d+\.\s+/, ''))}</span>
          </div>
        );
      }
      if (!line.trim()) {
        return <div key={idx} className="h-1.5" />;
      }
      return (
        <p key={idx} className="leading-relaxed text-[#1E293B]">
          {renderInlineMarkdown(line)}
        </p>
      );
    });
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={handleClose}
          className="fixed inset-0 z-[99998] md:hidden bg-slate-900/20 backdrop-blur-[2px] pointer-events-auto transition-opacity duration-200"
        />
      )}

      <div
        className={
          isOpen
            ? 'fixed left-[calc(12px+env(safe-area-inset-left))] right-[calc(12px+env(safe-area-inset-right))] bottom-[calc(12px+env(safe-area-inset-bottom))] z-[99999] flex flex-col items-stretch md:left-auto md:bottom-5 md:right-6 md:z-[99999] md:flex-row md:items-end md:justify-end md:gap-4 pointer-events-none'
            : 'fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-[calc(16px+env(safe-area-inset-right))] z-[99990] flex items-end justify-end md:bottom-5 md:right-6 md:gap-4 pointer-events-none'
        }
      >
        {isOpen && (
          <div
            ref={drawerRef}
            id="evalux-ai-assistant-drawer"
            role="dialog"
            aria-modal={isMobileViewport ? 'true' : undefined}
            aria-label="EvaluX AI Assistant"
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto glass-assistant evalux-assistant-sheet w-full rounded-3xl flex flex-col overflow-hidden md:w-[400px] lg:w-[430px] md:max-w-[calc(100vw-168px)] md:h-[min(580px,calc(100dvh-96px))] md:rounded-[28px] origin-bottom md:origin-bottom-right lg-popover-enter font-sans text-[#1E293B]"
          >
            {/* Header */}
            <div className="relative px-4 py-3.5 border-b border-slate-200/75 flex items-center justify-between bg-white/55 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <RobotAvatar state={orbState} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[#090D16] tracking-tight">EvaluX AI Assistant</h3>
                    <span className="px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 bg-indigo-50/90 border border-indigo-200/85 rounded-md">
                      RAG Grounded
                    </span>
                  </div>
                  <p className="text-[11px] text-[#334155] font-medium truncate">
                    {orbState === 'thinking'
                      ? 'Consulting assignment ground truth...'
                      : 'Rubrics, formatting and deadline guidance'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#334155] hover:text-[#090D16] hover:bg-white/80 border border-transparent hover:border-slate-200/80 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                aria-label="Close EvaluX AI Assistant"
                title="Close Assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Assignment Context Selector */}
            <div className="px-4 py-2.5 bg-white/45 border-b border-slate-200/70 flex items-center justify-between gap-2 text-xs shrink-0">
              <label
                htmlFor="evalux-assistant-context"
                className="text-[#334155] text-[11px] font-semibold shrink-0 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                <span>Active Context:</span>
              </label>
              <div className="relative flex-1 max-w-[240px] min-w-0">
                <select
                  id="evalux-assistant-context"
                  value={selectedAsgId}
                  onChange={(e) => setSelectedAsgId(e.target.value)}
                  className="w-full min-h-[36px] bg-white/85 border border-slate-200/90 rounded-xl px-2.5 py-1 text-xs text-[#090D16] font-semibold focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 cursor-pointer appearance-none truncate pr-7 shadow-xs"
                >
                  <option value="ALL">All Active Activities (General)</option>
                  {assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assignment_number || a.activity_number}: {a.topic_title}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#334155] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Quick-Prompt Chips Carousel */}
            <div className="px-3 py-2 bg-white/35 border-b border-slate-200/65 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {quickPrompts.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(chip.query)}
                  disabled={orbState === 'thinking'}
                  className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-full text-[11px] font-semibold bg-white/80 hover:bg-indigo-50/90 text-[#1E293B] hover:text-indigo-800 border border-slate-200/85 hover:border-indigo-300 shadow-xs transition-all duration-200 cursor-pointer disabled:opacity-50 active:scale-[0.97] transform-gpu focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  style={{ transitionTimingFunction: 'var(--ease-liquid)' }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Messages Feed */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {m.sender === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-100/90 border border-indigo-200/90 px-4 py-2.5 text-xs text-[#090D16] shadow-xs font-medium break-words">
                      {m.text}
                    </div>
                  ) : (
                    <div
                      className={`max-w-[92%] rounded-2xl rounded-tl-sm p-3.5 text-xs shadow-sm space-y-1.5 break-words ${
                        m.isError
                          ? 'bg-rose-50/90 border border-rose-200/90 text-rose-950'
                          : 'bg-white/88 border border-slate-200/85 text-[#1E293B]'
                      }`}
                    >
                      <div className="space-y-1">{renderFormattedMarkdown(m.text)}</div>

                      {m.source_assignment && (
                        <div className="pt-2 mt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[10px] text-[#334155]">
                          <span
                            className={`flex items-center gap-1 font-semibold truncate max-w-[230px] ${
                              m.isError ? 'text-rose-700' : 'text-indigo-700'
                            }`}
                          >
                            {m.isError ? (
                              <AlertCircle className="w-3 h-3 text-rose-600 shrink-0" />
                            ) : (
                              <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                            )}
                            {m.source_assignment}
                          </span>
                          <span className="font-mono text-[#334155] font-semibold shrink-0">{m.timestamp}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {orbState === 'thinking' && (
                <div className="flex items-center gap-2 text-xs text-indigo-800 bg-white/88 border border-indigo-200/85 rounded-2xl p-3 w-fit shadow-xs">
                  <RobotAvatar state="thinking" size="sm" />
                  <span className="font-semibold animate-pulse">Evaluating assignment context & rubrics...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Prompt Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3 bg-white/60 border-t border-slate-200/75 flex items-center gap-2 shrink-0"
            >
              <label htmlFor="evalux-assistant-input" className="sr-only">
                Ask EvaluX AI Assistant
              </label>
              <input
                ref={inputRef}
                id="evalux-assistant-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about rubrics, formatting rules, deadlines..."
                disabled={orbState === 'thinking'}
                className="flex-1 min-w-0 min-h-[44px] bg-white/92 border border-slate-200/90 rounded-2xl px-4 py-2.5 text-base md:text-sm text-[#090D16] placeholder-[#64748B] focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] transition-all font-sans disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || orbState === 'thinking'}
                className="min-w-[44px] min-h-[44px] rounded-2xl btn-indigo flex items-center justify-center cursor-pointer shadow-sm disabled:opacity-40 transition-all active:scale-[0.96] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
                aria-label="Send Query"
                title="Send Query"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* Single 3D Standing Robot Launcher (Hidden on <768px only when mobile sheet is open) */}
        <div className={`shrink-0 flex-col items-center ${isOpen ? 'hidden md:flex' : 'flex'}`}>
          <button
            ref={launcherBtnRef}
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="pointer-events-auto cursor-pointer touch-manipulation select-none min-w-[44px] min-h-[44px] group flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded-2xl transition-all duration-300 active:scale-[0.96]"
            aria-label={isOpen ? 'Close EvaluX AI Assistant' : 'Open EvaluX AI Assistant'}
            aria-expanded={isOpen}
            aria-controls="evalux-ai-assistant-drawer"
            title="EvaluX AI Assistant"
          >
            <div
              className="pointer-events-none relative flex flex-col items-center transform-gpu transition-all duration-400 ease-out group-hover:scale-[1.06] group-hover:-translate-y-1.5"
              style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }}
            >
              <div
                className="pointer-events-none absolute top-2 w-20 h-20 rounded-full lg-student-aura-pulse blur-xl transition-all duration-300 group-hover:scale-125"
                style={{
                  background:
                    'radial-gradient(circle, rgba(34, 211, 238, 0.32) 0%, rgba(99, 102, 241, 0.20) 50%, transparent 75%)',
                }}
              />

              <div className="pointer-events-none lg-student-robot-float transform-gpu relative z-10 flex flex-col items-center">
                <img
                  src="/student-ai-robot.webp"
                  alt="EvaluX AI Assistant"
                  width="74"
                  height="128"
                  loading="lazy"
                  decoding="async"
                  className="pointer-events-none h-24 md:h-28 lg:h-32 w-auto object-contain drop-shadow-[0_12px_24px_rgba(37,99,235,0.22)] group-hover:drop-shadow-[0_16px_32px_rgba(6,182,212,0.45)] transition-all duration-300 select-none"
                  draggable={false}
                />
              </div>

              <div className="pointer-events-none w-16 h-2 bg-slate-900/25 blur-sm rounded-full -mt-1 lg-student-robot-shadow" />
            </div>

            <div
              className="pointer-events-none mt-1 px-3 py-1 rounded-full backdrop-blur-xl flex items-center gap-1.5 shadow-[0_4px_16px_rgba(15,23,42,0.08),inset_0_1px_1px_rgba(255,255,255,0.9)] border border-white/80 transition-all duration-300 group-hover:border-cyan-300/80 group-hover:shadow-[0_4px_20px_rgba(6,182,212,0.25)]"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.78)' }}
            >
              <span className="pointer-events-none w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="pointer-events-none text-[11px] font-bold text-[#090D16] tracking-tight whitespace-nowrap">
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
