import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, FolderOpen } from 'lucide-react';
import { SUBJECT_OPTIONS, type Project } from '../types/studio';
import { formatRelativeDate } from '../utils/time';

interface ProjectsViewProps {
  projects: Project[];
  onNewProject: () => void;
  onOpenProject: (projectId: string) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  onNewProject,
  onOpenProject,
  onEditProject,
  onDeleteProject,
}) => {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesSubject = subjectFilter === 'All' || p.subject === subjectFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.teacherName.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q);
      return matchesSubject && matchesQuery;
    });
  }, [projects, query, subjectFilter]);

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262B34] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E8ECF2]">My Projects</h1>
          <p className="text-xs text-[#9BA4B2] mt-1">
            All project data and original media blobs are stored locally inside this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          New Project
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded bg-[#14171C] p-1 border border-[#262B34]">
          {['All', ...SUBJECT_OPTIONS].map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectFilter(subj)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                subjectFilter === subj
                  ? 'bg-[#232832] text-[#E8ECF2]'
                  : 'text-[#9BA4B2] hover:text-[#E8ECF2]'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6F7887]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title or teacher..."
            aria-label="Search projects"
            className="w-full rounded border border-[#262B34] bg-[#14171C] pl-8 pr-3 py-1.5 text-xs text-[#E8ECF2] placeholder:text-[#6F7887] focus:border-[#E09F3E] focus:outline-none"
          />
        </div>
      </div>

      {/* Project Table */}
      {filtered.length === 0 ? (
        <div className="rounded-md border border-[#262B34] bg-[#14171C] px-6 py-12 text-center">
          <p className="text-sm text-[#E8ECF2]">No matching projects found</p>
          <p className="text-xs text-[#9BA4B2] mt-1">
            {projects.length === 0
              ? 'Create a lesson project to begin editing.'
              : 'Adjust your search or subject filter.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#262B34] bg-[#14171C]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#262B34] text-[#9BA4B2]">
                <th className="px-4 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Subject</th>
                <th className="px-4 py-3 font-medium">Teacher</th>
                <th className="px-4 py-3 font-medium">Language</th>
                <th className="px-4 py-3 font-medium text-right">Last Edited</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#20242C]">
              {filtered.map((proj) => (
                <tr key={proj.id} className="hover:bg-[#1B1F26] transition-colors">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="font-medium text-[#E8ECF2] hover:text-[#E09F3E] transition-colors text-left"
                    >
                      {proj.name}
                    </button>
                    <div className="text-[11px] text-[#6F7887]">{proj.gradeLevel || 'All levels'}</div>
                  </td>
                  <td className="px-4 py-3 text-[#B8C0CC]">{proj.subject}</td>
                  <td className="px-4 py-3 text-[#B8C0CC]">{proj.teacherName}</td>
                  <td className="px-4 py-3 text-[#9BA4B2] font-mono uppercase">{proj.preferredLanguage}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9BA4B2]">
                    {formatRelativeDate(proj.updatedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id)}
                        aria-label={`Open ${proj.name} in editor`}
                        className="inline-flex items-center gap-1 rounded border border-[#2A313D] px-2.5 py-1 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#232832] whitespace-nowrap"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProject(proj)}
                        aria-label={`Edit details for ${proj.name}`}
                        className="rounded p-1.5 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === proj.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded bg-[#E05252] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#C94444] whitespace-nowrap"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.id)}
                          aria-label={`Delete ${proj.name}`}
                          className="rounded p-1.5 text-[#9BA4B2] hover:bg-[#E05252]/15 hover:text-[#E05252]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
