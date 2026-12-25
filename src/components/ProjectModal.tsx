import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  SUBJECT_OPTIONS,
  type LanguageCode,
  type Project,
  type SubjectOption,
} from '../types/studio';

interface ProjectModalProps {
  open: boolean;
  initialProject?: Project | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    subject: SubjectOption;
    gradeLevel: string;
    teacherName: string;
    preferredLanguage: LanguageCode;
    description: string;
  }) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  initialProject,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [subject, setSubject] = useState<SubjectOption>('Physics');
  const [gradeLevel, setGradeLevel] = useState('Grade 12');
  const [teacherName, setTeacherName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialProject) {
      setName(initialProject.name);
      setSubject(initialProject.subject);
      setGradeLevel(initialProject.gradeLevel);
      setTeacherName(initialProject.teacherName);
      setPreferredLanguage(initialProject.preferredLanguage);
      setDescription(initialProject.description);
    } else {
      setName('');
      setSubject('Physics');
      setGradeLevel('Grade 12');
      setTeacherName('');
      setPreferredLanguage('en');
      setDescription('');
    }
    setError('');
  }, [open, initialProject]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a project title.');
      return;
    }
    if (!teacherName.trim()) {
      setError('Please enter the teacher or educator name.');
      return;
    }
    onSubmit({
      name: trimmed,
      subject,
      gradeLevel: gradeLevel.trim(),
      teacherName: teacherName.trim(),
      preferredLanguage,
      description: description.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="w-full max-w-lg rounded-md border border-[#2A313D] bg-[#14171C] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#262B34] px-6 py-4">
          <h2 id="project-modal-title" className="text-base font-semibold text-[#E8ECF2]">
            {initialProject ? 'Edit Project Details' : 'Create Lesson Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1.5 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="proj-title" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
              Project title *
            </label>
            <input
              id="proj-title"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Wave Interference & Double-Slit Experiment"
              className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#5E6775] focus:border-[#E09F3E] focus:outline-none"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-subject" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
                Subject
              </label>
              <select
                id="proj-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value as SubjectOption)}
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#E09F3E] focus:outline-none"
              >
                {SUBJECT_OPTIONS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="proj-grade" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
                Grade or education level
              </label>
              <input
                id="proj-grade"
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="e.g., Grade 12 / Undergraduate"
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#5E6775] focus:border-[#E09F3E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-teacher" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
                Teacher name *
              </label>
              <input
                id="proj-teacher"
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="e.g., Dr. Kavitha Nair"
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#5E6775] focus:border-[#E09F3E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-lang" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
                Preferred language
              </label>
              <select
                id="proj-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#E09F3E] focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="proj-desc" className="block text-xs font-medium text-[#9BA4B2] mb-1.5">
              Description (optional)
            </label>
            <textarea
              id="proj-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Learning objectives or lesson notes..."
              className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#5E6775] focus:border-[#E09F3E] focus:outline-none resize-none"
            />
          </div>

          {error && (
            <p className="rounded border border-[#E05252]/40 bg-[#E05252]/10 px-3 py-2 text-xs text-[#F3A5A5]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#262B34] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#2A313D] px-4 py-2 text-xs font-medium text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] transition-colors whitespace-nowrap shrink-0"
            >
              {initialProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
