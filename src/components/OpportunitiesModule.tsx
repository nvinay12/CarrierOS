import React, { useMemo, useState } from 'react';
import {
  Search,
  Users,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  StickyNote,
  ExternalLink,
  Plus,
} from 'lucide-react';
import type {
  CareerGraph,
  JobApplicationStatus,
  Opportunity,
  WorkMode,
} from '../types/careeros';
import { ScoreExplainerPopover } from './ui/ScoreExplainerPopover';
import { sanitizeSafeHttpUrl } from '../utils/storage';

interface OpportunitiesModuleProps {
  graph: CareerGraph;
  computeMatchScore: (requiredIds: string[]) => number;
  onUpdateOpportunity: (oppId: string, updates: Partial<Opportunity>, eventNote?: string) => void;
  onAddOpportunity: (opp: Opportunity) => void;
}

const PAGE_SIZE = 4;

const OPP_STATUSES: JobApplicationStatus[] = [
  'Not Started',
  'Saved',
  'Preparing',
  'Ready to Apply',
  'Applied',
  'Interview',
  'Rejected',
  'Archived',
];

export const OpportunitiesModule: React.FC<OpportunitiesModuleProps> = ({
  graph,
  computeMatchScore,
  onUpdateOpportunity,
  onAddOpportunity,
}) => {
  const [scope, setScope] = useState<'all' | 'live' | 'sample'>('all');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Hackathon' | 'Open Source' | 'Fellowship'>(
    'All'
  );
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'fit' | 'joined' | 'title'>('fit');
  const [page, setPage] = useState(1);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newOrg, setNewOrg] = useState('');
  const [newType, setNewType] = useState<Opportunity['type']>('Hackathon');
  const [newLocation, setNewLocation] = useState('Remote');
  const [newWorkMode, setNewWorkMode] = useState<WorkMode>('Remote');
  const [newDeadline, setNewDeadline] = useState('Dec 31, 2026');
  const [newUrl, setNewUrl] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);

  const liveCount = graph.opportunities.filter((o) => !o.isSample).length;
  const sampleCount = graph.opportunities.filter((o) => Boolean(o.isSample)).length;

  const filtered = useMemo(() => {
    return [...graph.opportunities]
      .filter((opp) => {
        if (scope === 'live' && opp.isSample) return false;
        if (scope === 'sample' && !opp.isSample) return false;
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
  }, [graph.opportunities, scope, typeFilter, query, sortBy, computeMatchScore]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleOpps = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleCreateOpportunity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newOrg.trim()) {
      setFormErr('Title and organizer are required.');
      return;
    }
    if (newUrl.trim() && !sanitizeSafeHttpUrl(newUrl)) {
      setFormErr('Application link must start with https:// or http://.');
      return;
    }
    setFormErr(null);

    onAddOpportunity({
      id: `opp-live-${Date.now()}`,
      title: newTitle.trim(),
      organizer: newOrg.trim(),
      type: newType,
      source: 'User Added',
      isSample: false,
      lastUpdated: new Date().toISOString().slice(0, 10),
      location: newLocation.trim() || 'Remote',
      workMode: newWorkMode,
      deadline: newDeadline.trim() || 'Rolling',
      applicationUrl: sanitizeSafeHttpUrl(newUrl),
      prizeOrOutcome: 'Portfolio Proof & Peer Collaboration',
      requiredSkills: graph.skills.slice(0, 2).map((s) => s.id),
      teamNeed: 'Open track / solo or team',
      matchedPeers: ['Your Career Graph team preferences'],
      joined: false,
      applicationStatus: 'Saved',
    });

    setNewTitle('');
    setNewOrg('');
    setNewUrl('');
    setShowAddForm(false);
    setScope('all');
  };

  return (
    <section className="max-w-5xl space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 5 · Signal-Matched Opportunities
          </p>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Opportunities &amp; Sprints
            </h2>
            <ScoreExplainerPopover
              compact
              title="How Graph Fit Works"
              summary="Graph Fit averages your tracked proficiency across the skills required for each hackathon, open-source sprint, or fellowship."
              improvementNote="Open the direct link to apply externally and update your status here only after you submit."
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Hackathons, open-source sprints, and fellowships separated cleanly into live tracked items
            and sample benchmark cohorts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Live Opportunity
        </button>
      </header>

      {showAddForm && (
        <form
          onSubmit={handleCreateOpportunity}
          noValidate
          className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Track a Live Hackathon, Sprint, or Fellowship
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Event or Fellowship Title *"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newOrg}
              onChange={(e) => setNewOrg(e.target.value)}
              placeholder="Organizer *"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as Opportunity['type'])}
              aria-label="Opportunity type"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            >
              <option value="Hackathon">Hackathon</option>
              <option value="Open Source">Open Source</option>
              <option value="Fellowship">Fellowship</option>
            </select>
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Location"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            />
            <select
              value={newWorkMode}
              onChange={(e) => setNewWorkMode(e.target.value as WorkMode)}
              aria-label="Opportunity work mode"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            >
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
            <input
              type="text"
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
              placeholder="Deadline"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
            />
          </div>
          <input
            type="url"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="Direct registration link (https://...)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
          />
          {formErr && <p className="text-xs text-red-600 dark:text-red-400">{formErr}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[36px] px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
            >
              Save Opportunity
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[36px] px-3 py-1.5 text-xs text-slate-500"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter, Scope, Search & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
            {(
              [
                ['all', `All (${graph.opportunities.length})`],
                ['live', `Live (${liveCount})`],
                ['sample', `Sample (${sampleCount})`],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setScope(val);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  scope === val
                    ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
            {(['All', 'Hackathon', 'Open Source', 'Fellowship'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setTypeFilter(tab);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab
                    ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-44 min-w-[140px]">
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
              setScope('all');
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
            const status = opp.applicationStatus ?? (opp.joined ? 'Applied' : 'Not Started');
            const safeUrl = sanitizeSafeHttpUrl(opp.applicationUrl);

            return (
              <article
                key={opp.id}
                className={`rounded-xl p-5 sm:p-6 space-y-4 border ${
                  opp.isSample
                    ? 'border-dashed border-amber-300/90 dark:border-amber-700/70 bg-amber-50/25 dark:bg-amber-950/15'
                    : 'bg-white dark:bg-[#11182B] border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {opp.isSample ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                          Sample
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                          Live Listing
                        </span>
                      )}
                      <span>{opp.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{opp.organizer}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {opp.location || 'Remote'} ({opp.workMode || 'Remote'})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Deadline: {opp.deadline}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono tabular-nums font-semibold ${readinessColor}`}>
                        {readiness}% Graph Fit
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {opp.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {opp.prizeOrOutcome} · Updated {opp.lastUpdated || '2026-12-01'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                    <select
                      aria-label={`Application status for ${opp.title}`}
                      value={status}
                      onChange={(e) => {
                        const next = e.target.value as JobApplicationStatus;
                        onUpdateOpportunity(
                          opp.id,
                          {
                            applicationStatus: next,
                            joined: next === 'Applied' || next === 'Interview',
                          },
                          `Updated ${opp.title} status to ${next}.`
                        );
                      }}
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1426] text-slate-800 dark:text-slate-200"
                    >
                      {OPP_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Apply Link
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const joining = !opp.joined;
                        onUpdateOpportunity(
                          opp.id,
                          {
                            joined: joining,
                            applicationStatus: joining ? 'Applied' : 'Saved',
                          },
                          joining
                            ? `Confirmed submission/registration for ${opp.title}.`
                            : `Updated ${opp.title} back to Saved.`
                        );
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        opp.joined
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-violet-600 hover:bg-violet-500 text-white'
                      }`}
                    >
                      {opp.joined ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmed Applied
                        </span>
                      ) : (
                        'Confirm Applied'
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      <strong className="font-medium text-slate-800 dark:text-slate-100">
                        Team Need:
                      </strong>{' '}
                      {opp.teamNeed}
                    </span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400">
                    Matched Peers: {opp.matchedPeers.join(' · ')}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <StickyNote className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={opp.notes ?? ''}
                    onChange={(e) => onUpdateOpportunity(opp.id, { notes: e.target.value })}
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
