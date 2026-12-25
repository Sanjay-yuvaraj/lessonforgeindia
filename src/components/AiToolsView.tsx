import React, { useState } from 'react';
import { BookOpen, ListOrdered, Loader2, Sparkles, Type } from 'lucide-react';
import type { ChapterItem, ProjectWorkspaceData } from '../types/studio';
import { formatTimecode } from '../utils/time';

interface AiToolsViewProps {
  workspace: ProjectWorkspaceData | null;
  busyAction: string | null;
  aiError: string | null;
  onRunAnalysis: () => void;
  onRunChapters: () => void;
  onRunTitles: () => void;
  onRunDescription: () => void;
  onRunRevision: () => void;
  onUpdateChapters: (chapters: ChapterItem[]) => void;
  onUpdateAiContent: (patch: Partial<NonNullable<ProjectWorkspaceData['aiContent']>>) => void;
  onJumpToEditor: () => void;
}

export const AiToolsView: React.FC<AiToolsViewProps> = ({
  workspace,
  busyAction,
  aiError,
  onRunAnalysis,
  onRunChapters,
  onRunTitles,
  onRunDescription,
  onRunRevision,
  onUpdateChapters,
  onUpdateAiContent,
  onJumpToEditor,
}) => {
  const [tab, setTab] = useState<'analysis' | 'chapters' | 'publishing' | 'revision'>('analysis');

  if (!workspace) {
    return (
      <div className="mx-auto max-w-[960px] px-6 py-12 text-center">
        <Sparkles className="mx-auto h-8 w-8 text-[#6F7887] mb-3" />
        <h1 className="text-base font-semibold text-[#E8ECF2]">Open a lesson project first</h1>
        <p className="mt-1 text-xs text-[#9BA4B2]">
          Select a project with a transcript to run local on-device lesson analysis, chapters, titles, and revision questions.
        </p>
      </div>
    );
  }

  const hasTranscript = workspace.transcript.length > 0;
  const content = workspace.aiContent;

  return (
    <div className="mx-auto max-w-[1160px] px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262B34] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E8ECF2]">Local On-Device Content Tools</h1>
          <p className="text-xs text-[#9BA4B2] mt-1">
            Project: <span className="text-[#E8ECF2] font-medium">{workspace.project.name}</span>
            {' · '}
            {workspace.transcript.length} transcript segments · Zero cloud uploads
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToEditor}
          className="rounded border border-[#2A313D] px-3.5 py-1.5 text-xs font-medium text-[#E8ECF2] hover:bg-[#1B1F26]"
        >
          Back to Video Editor
        </button>
      </div>

      {!hasTranscript && (
        <div className="rounded-md border border-[#D99B26]/40 bg-[#D99B26]/10 p-4 text-xs text-[#F5DEAF]">
          This project does not have a transcript yet. Open the Video Editor → AI Tools or Transcript tab to generate or add transcript segments first.
        </div>
      )}

      {aiError && (
        <div className="rounded-md border border-[#E05252]/40 bg-[#E05252]/10 p-3.5 text-xs text-[#F3A5A5]">
          {aiError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 rounded bg-[#14171C] p-1 border border-[#262B34] w-fit">
        {[
          { id: 'analysis', label: 'Lesson Analysis', icon: Sparkles },
          { id: 'chapters', label: 'Chapters', icon: ListOrdered },
          { id: 'publishing', label: 'Titles & Description', icon: Type },
          { id: 'revision', label: 'Revision & Glossary', icon: BookOpen },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#232832] text-[#E8ECF2]'
                  : 'text-[#9BA4B2] hover:text-[#E8ECF2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Analysis Tab */}
      {tab === 'analysis' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#9BA4B2]">
              Identifies main topics, core concepts, key explanations, repeated statements, and possible speaking slips.
            </p>
            <button
              type="button"
              disabled={!hasTranscript || Boolean(busyAction)}
              onClick={onRunAnalysis}
              className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40 whitespace-nowrap"
            >
              {busyAction === 'analysis' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Analyze Lesson
            </button>
          </div>

          {workspace.analysis ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#E8ECF2]">Main Topics</h2>
                <ul className="space-y-1.5 text-xs text-[#B8C0CC] list-disc pl-4">
                  {workspace.analysis.mainTopics.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
                <h3 className="text-xs font-semibold text-[#9BA4B2] pt-2">Key Terminology</h3>
                <p className="text-xs text-[#B8C0CC]">{workspace.analysis.terminology.join(' · ') || 'None identified'}</p>
              </div>

              <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#E8ECF2]">Important Concepts</h2>
                <div className="space-y-2.5 text-xs">
                  {workspace.analysis.importantConcepts.map((c, i) => (
                    <div key={i} className="border-b border-[#20242C] pb-2 last:border-b-0">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#E8ECF2]">{c.term}</span>
                        <span className="font-mono text-[11px] text-[#E09F3E] tabular-nums">
                          {formatTimecode(c.timestampSec, false)}
                        </span>
                      </div>
                      <p className="text-[#9BA4B2] mt-0.5">{c.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-2">
                <h2 className="text-sm font-semibold text-[#E8ECF2]">Repeated Statements</h2>
                {workspace.analysis.repeatedStatements.length === 0 ? (
                  <p className="text-xs text-[#6F7887]">No repeated explanations flagged.</p>
                ) : (
                  workspace.analysis.repeatedStatements.map((r, i) => (
                    <div key={i} className="text-xs text-[#B8C0CC]">
                      <span className="font-mono text-[#E09F3E] tabular-nums">
                        {formatTimecode(r.start, false)}–{formatTimecode(r.end, false)}
                      </span>{' '}
                      · {r.note}
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-2">
                <h2 className="text-sm font-semibold text-[#E8ECF2]">Possible Speaking Mistakes</h2>
                {workspace.analysis.possibleMistakes.length === 0 ? (
                  <p className="text-xs text-[#6F7887]">No speaking slips flagged.</p>
                ) : (
                  workspace.analysis.possibleMistakes.map((m, i) => (
                    <div key={i} className="text-xs text-[#B8C0CC] border-b border-[#20242C] pb-2 last:border-b-0">
                      <span className="font-mono text-[#E09F3E] tabular-nums">
                        {formatTimecode(m.timestampSec, false)}
                      </span>{' '}
                      · &ldquo;{m.excerpt}&rdquo; — <span className="text-[#9BA4B2]">{m.note}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-[#2F3642] bg-[#14171C]/50 p-10 text-center text-xs text-[#6F7887]">
              Click &ldquo;Analyze Lesson&rdquo; to extract topics, key concepts, terminology, and potential slips.
            </div>
          )}
        </div>
      )}

      {/* Chapters Tab */}
      {tab === 'chapters' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#9BA4B2]">Generate editable chapter markers grounded in your transcript.</p>
            <button
              type="button"
              disabled={!hasTranscript || Boolean(busyAction)}
              onClick={onRunChapters}
              className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40 whitespace-nowrap"
            >
              {busyAction === 'chapters' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Generate Chapters
            </button>
          </div>

          <div className="space-y-2.5">
            {workspace.chapters.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#2F3642] bg-[#14171C]/50 p-10 text-center text-xs text-[#6F7887]">
                No chapters generated yet.
              </div>
            ) : (
              workspace.chapters.map((ch, idx) => (
                <div key={ch.id} className="rounded-md border border-[#262B34] bg-[#14171C] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] text-[#6F7887]">Start (sec)</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={ch.timestampSec}
                      onChange={(e) => {
                        const next = [...workspace.chapters];
                        next[idx] = { ...ch, timestampSec: Math.max(0, Number(e.target.value) || 0) };
                        onUpdateChapters(next);
                      }}
                      className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1.5 font-mono text-xs text-[#E8ECF2] tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="text-[11px] text-[#6F7887]">Chapter Title</label>
                    <input
                      type="text"
                      value={ch.title}
                      onChange={(e) => {
                        const next = [...workspace.chapters];
                        next[idx] = { ...ch, title: e.target.value };
                        onUpdateChapters(next);
                      }}
                      className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="text-[11px] text-[#6F7887]">Topic Description</label>
                    <input
                      type="text"
                      value={ch.description}
                      onChange={(e) => {
                        const next = [...workspace.chapters];
                        next[idx] = { ...ch, description: e.target.value };
                        onUpdateChapters(next);
                      }}
                      className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#B8C0CC]"
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Publishing Copy Tab */}
      {tab === 'publishing' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!hasTranscript || Boolean(busyAction)}
              onClick={onRunTitles}
              className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
            >
              {busyAction === 'titles' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Suggest Titles &amp; Thumbnail Text
            </button>
            <button
              type="button"
              disabled={!hasTranscript || Boolean(busyAction)}
              onClick={onRunDescription}
              className="inline-flex items-center gap-2 rounded border border-[#2A313D] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:bg-[#1B1F26] disabled:opacity-40"
            >
              {busyAction === 'description' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Generate Description &amp; Summary
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#E8ECF2]">YouTube Title Suggestions</h2>
              {(content?.titles || []).length === 0 ? (
                <p className="text-xs text-[#6F7887]">Generate titles from your transcript.</p>
              ) : (
                <ul className="space-y-2 text-xs text-[#E8ECF2]">
                  {(content?.titles || []).map((t, i) => (
                    <li key={i} className="border-b border-[#20242C] pb-2 last:border-b-0">
                      {t}
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="text-xs font-semibold text-[#9BA4B2] pt-2">Thumbnail Text Ideas</h3>
              <p className="text-xs text-[#B8C0CC]">
                {(content?.thumbnailIdeas || []).join(' · ') || 'None generated yet'}
              </p>
            </div>

            <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
              <label className="block text-sm font-semibold text-[#E8ECF2]">
                Video Description (Editable)
                <textarea
                  rows={5}
                  value={content?.description || ''}
                  onChange={(e) => onUpdateAiContent({ description: e.target.value })}
                  placeholder="Generated description will appear here..."
                  className="mt-2 w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-xs font-normal text-[#E8ECF2]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#9BA4B2]">
                Lesson Summary
                <textarea
                  rows={3}
                  value={content?.summary || ''}
                  onChange={(e) => onUpdateAiContent({ summary: e.target.value })}
                  className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-xs font-normal text-[#B8C0CC]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Revision & Glossary Tab */}
      {tab === 'revision' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#9BA4B2]">
              AI-drafted study aids. Always verify academic accuracy before sharing with students.
            </p>
            <button
              type="button"
              disabled={!hasTranscript || Boolean(busyAction)}
              onClick={onRunRevision}
              className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40 whitespace-nowrap"
            >
              {busyAction === 'revision' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Generate Revision Questions
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#E8ECF2]">Revision Questions</h2>
              {(content?.revisionQuestions || []).length === 0 ? (
                <p className="text-xs text-[#6F7887]">No questions drafted yet.</p>
              ) : (
                (content?.revisionQuestions || []).map((q, i) => (
                  <div key={i} className="border-b border-[#20242C] pb-2.5 last:border-b-0 text-xs">
                    <p className="font-medium text-[#E8ECF2]">
                      {i + 1}. {q.question}
                    </p>
                    <p className="text-[#9BA4B2] mt-1">Draft hint: {q.hint}</p>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#E8ECF2]">Important Terminology</h2>
              {(content?.glossary || []).length === 0 ? (
                <p className="text-xs text-[#6F7887]">No glossary entries drafted yet.</p>
              ) : (
                (content?.glossary || []).map((g, i) => (
                  <div key={i} className="border-b border-[#20242C] pb-2 last:border-b-0 text-xs">
                    <p className="font-medium text-[#E8ECF2]">{g.term}</p>
                    <p className="text-[#9BA4B2] mt-0.5">{g.definition}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
