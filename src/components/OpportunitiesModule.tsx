import React, { useMemo, useState } from 'react';
import {
  Search,
  Users,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  StickyNote,
} from 'lucide-react';
import type { CareerGraph } from '../types/careeros';
import { Tooltip } from './ui/Tooltip';

interface OpportunitiesModuleProps {
  graph: CareerGraph;
  computeMatchScore: (requiredIds: string[]) => number;
  onToggleJoin: (oppId: string) => void;
  onUpdateNotes: (oppId: string, notes: string) => void;
}

const PAGE_SIZE = 4;

export const OpportunitiesModule: React.FC<OpportunitiesModuleProps> = ({
  graph,
  computeMatchScore,
  onToggleJoin,
  onUpdateNotes,
}) => {
  const [typeFilter, setTypeFilter] = useState<'All' | 'Hackathon' | 'Open Source' | 'Fellowship'>(
    'All'
  );
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'fit' | 'joined' | 'title'>('fit');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    return [...graph.opportunities]
      .filter((opp) => {
        if (typeFilter !== 'All' && opp.type !== typeFilter) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            opp.title.toLowerCase().includes(q) ||
            opp.organizer.toLowerCase().includes(q) ||
            opp.teamNeed.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'joined') return Number(b.joined) - Number(a.joined);
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return computeMatchScore(b.requiredSkills) - computeMatchScore(a.requiredSkills);
      });
  }, [graph.opportunities, typeFilter, query, sortBy, computeMatchScore]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleOpps = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <section className="max-w-5xl space-y-7">
      <header className="space-y-1.5">
        <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
          Block 5 · Signal-Matched Opportunities
        </p>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Where can I participate?
          </h2>
          <Tooltip
            content="Graph Fit is computed from your live skill percentages required by each hackathon, sprint, or fellowship."
            label="About Graph Fit"
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
          Hackathons, open-source sprints, and fellowships ranked automatically by your live
          Career Graph readiness and peer skill complementarity.
          {graph.isSampleData && (
            <span className="text-amber-700 dark:text-amber-400">
              {' '}
              (Preloaded cohorts and peer matches are demo benchmarks.)
            </span>
          )}
        </p>
      </header>

      {/* Filter, Search & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
          {(['All', 'Hackathon', 'Open Source', 'Fellowship'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setTypeFilter(tab);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === tab
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Title or organizer..."
              aria-label="Filter opportunities"
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <select
            aria-label="Sort opportunities"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'fit' | 'joined' | 'title');
              setPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="fit">Sort: Highest Graph Fit</option>
            <option value="joined">Sort: Registered First</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>
      </div>

      {visibleOpps.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching opportunities found.
          </p>
          <button
            type="button"
            onClick={() => {
              setTypeFilter('All');
              setQuery('');
              setPage(1);
            }}
            className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
          >
            Clear search &amp; filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOpps.map((opp) => {
            const readiness = computeMatchScore(opp.requiredSkills);
            const readinessColor =
              readiness >= 70
                ? 'text-emerald-700 dark:text-emerald-400'
                : readiness >= 50
                  ? 'text-violet-700 dark:text-violet-400'
                  : 'text-amber-700 dark:text-amber-400';

            return (
              <article
                key={opp.id}
                className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {opp.type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{opp.organizer}</span>
                      <span aria-hidden="true">·</span>
                      <span>{opp.deadline}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono tabular-nums font-semibold ${readinessColor}`}>
                        {readiness}% Graph Fit
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {opp.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {opp.prizeOrOutcome}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleJoin(opp.id)}
                    className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start ${
                      opp.joined
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/80'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {opp.joined ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Registered · Matching Team
                      </span>
                    ) : (
                      'Participate & Find Team'
                    )}
                  </button>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      <strong className="font-medium text-slate-800 dark:text-slate-100">
                        Team Matchmaker:
                      </strong>{' '}
                      {opp.teamNeed}
                    </span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400">
                    Matched Peers: {opp.matchedPeers.join(' · ')}
                  </span>
                </div>

                {/* Personal Participation Note */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <StickyNote className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={opp.notes ?? ''}
                    onChange={(e) => onUpdateNotes(opp.id, e.target.value)}
                    placeholder="Add team idea, pitch link, or submission reminder (auto-saved)..."
                    aria-label={`Personal note for ${opp.title}`}
                    className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-violet-500 bg-slate-50/70 dark:bg-[#0D1426] text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-[#0D1426] focus:outline-none transition-colors"
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
