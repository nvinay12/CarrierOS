import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  ArrowRight,
  AlertCircle,
  Copy,
  Check,
  Download,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ModuleId } from '../types/careeros';
import { FormattedAiText } from './ui/FormattedAiText';
import { SkeletonBlock } from './ui/SkeletonBlock';
import { Tooltip } from './ui/Tooltip';
import { safeJsonDownload } from '../utils/storage';

interface AgentDockProps {
  messages: ChatMessage[];
  chatInput: string;
  isThinking: boolean;
  mobileOpen: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onCloseMobile: () => void;
  onChatInputChange: (val: string) => void;
  onSendMessage: (
    overrideText?: string,
    opts?: { replaceErrorId?: string; isRegenerate?: boolean }
  ) => void;
  onRegenerateLast: () => void;
  onClearChat: () => void;
  onNavigate: (module: ModuleId) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const QUICK_PROMPTS = [
  'What should I build next?',
  'Audit my resume readiness',
  'Am I ready for Razorpay?',
  'Prioritize my top 2 gaps this week',
];

export const AgentDock: React.FC<AgentDockProps> = ({
  messages,
  chatInput,
  isThinking,
  mobileOpen,
  inputRef,
  onCloseMobile,
  onChatInputChange,
  onSendMessage,
  onRegenerateLast,
  onClearChat,
  onNavigate,
  onNotify,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isThinking]);

  useEffect(() => {
    if (mobileOpen) {
      const timer = setTimeout(() => inputRef?.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [mobileOpen, inputRef]);

  const handleCopyMessage = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      onNotify?.('Copied AI response to clipboard', 'success');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify?.('Clipboard blocked — copy text manually or download transcript.', 'warning');
    }
  };

  const handleDownloadTranscript = () => {
    const md = messages
      .map((m) => {
        const speaker = m.role === 'user' ? 'Student' : 'CareerOS AI Agent';
        const citations = m.citations?.length ? `\n_Sources: ${m.citations.join(', ')}_` : '';
        return `### ${speaker}\n\n${m.content}${citations}`;
      })
      .join('\n\n---\n\n');

    safeJsonDownload(
      `careeros-agent-transcript-${new Date().toISOString().slice(0, 10)}.md`,
      `# CareerOS AI Career Agent Transcript\n\n${md}\n`,
      'text/markdown;charset=utf-8'
    );
    onNotify?.('Downloaded AI Agent transcript');
  };

  const lastAgentIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'agent' && messages[i].id !== 'msg-welcome') {
        return i;
      }
    }
    return -1;
  })();

  return (
    <>
      {/* Mobile / Tablet Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#040711]/75 backdrop-blur-[1px] lg:hidden no-print"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="AI Career Agent"
        className={`${
          mobileOpen ? 'translate-x-0 visible' : 'translate-x-full invisible lg:visible lg:translate-x-0'
        } fixed inset-y-0 right-0 z-50 w-full max-w-md lg:max-w-none lg:static lg:w-80 xl:w-96 border-l border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B1120] flex flex-col h-full lg:h-screen lg:sticky lg:top-0 shrink-0 transition-all duration-200 ease-out no-print`}
      >
        {/* Agent Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-600/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  AI Career Agent
                </h2>
                <Tooltip
                  align="right"
                  content="Reads your live skill scores, roadmap milestones, verified repos, and job matches on the server via Gemini."
                  label="About AI Career Agent"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Live Career Graph · History saved
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTranscript}
              title="Download transcript (.md)"
              aria-label="Download AI transcript"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearChat}
              disabled={messages.length <= 1 || isThinking}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close AI Career Agent"
              className="lg:hidden p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div ref={scrollRef} className="flex-1 p-5 space-y-4 overflow-y-auto">
          {messages.map((m, index) => {
            const isLastAgent = index === lastAgentIdx;

            return (
              <div
                key={m.id}
                className={`text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-8 p-3.5 rounded-xl bg-violet-600 text-white'
                    : m.isError
                      ? 'mr-2 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/45 border border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-300'
                      : 'mr-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                {m.isError && (
                  <div className="flex items-center gap-1.5 font-semibold mb-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Agent Error</span>
                  </div>
                )}

                {m.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{m.content}</p>
                ) : (
                  <FormattedAiText text={m.content} />
                )}

                {/* Citations / Referenced Career Graph Signals */}
                {m.citations && m.citations.length > 0 && (
                  <p className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Graph signals:
                    </span>{' '}
                    {m.citations.join(' · ')}
                  </p>
                )}

                {/* Action Link + Message Controls */}
                {m.role === 'agent' && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {m.actionLabel && m.actionModule && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate(m.actionModule!);
                            onCloseMobile();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:text-violet-900 dark:hover:text-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                        >
                          <span>{m.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {m.isError && m.retryPrompt && (
                        <button
                          type="button"
                          disabled={isThinking}
                          onClick={() => onSendMessage(m.retryPrompt, { replaceErrorId: m.id })}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300 hover:underline disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      )}
                    </div>

                    {!m.isError && (
                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m.id, m.content)}
                          aria-label="Copy response"
                          title="Copy response"
                          className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>

                        {isLastAgent && (
                          <button
                            type="button"
                            disabled={isThinking}
                            onClick={onRegenerateLast}
                            title="Regenerate response"
                            className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Regenerate
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isThinking && (
            <div className="mr-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-medium text-violet-700 dark:text-violet-400">
                Analyzing live Career Graph...
              </p>
              <SkeletonBlock lines={2} label="AI Career Agent is generating guidance" />
            </div>
          )}
        </div>

        {/* Suggested Prompts + Input Composer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3 bg-slate-50/70 dark:bg-[#080D1A]">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isThinking}
                onClick={() => onSendMessage(prompt)}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={chatInput}
              onChange={(e) => onChatInputChange(e.target.value)}
              placeholder="Ask Career Agent (Ctrl+K)..."
              aria-label="Ask your Career Agent"
              maxLength={2000}
              className="flex-1 min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={isThinking || !chatInput.trim()}
              aria-label="Send message"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center p-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
};
