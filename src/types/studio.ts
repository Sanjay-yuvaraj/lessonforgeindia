export type SubjectOption =
  | 'Mathematics'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Computer Science'
  | 'Electronics'
  | 'Other';

export const SUBJECT_OPTIONS: SubjectOption[] = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Electronics',
  'Other',
];

export type LanguageCode = 'auto' | 'en' | 'ta' | 'hi';

export const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil' },
  { code: 'hi', label: 'Hindi' },
  { code: 'auto', label: 'Auto-detect' },
];

export type AspectRatioPreset = 'original' | '16:9' | '9:16' | '4:5';
export type ExportResolution = 'original' | '720p' | '1080p';
export type ExportQuality = 'draft' | 'standard' | 'high';
export type EditorMode = 'simple' | 'advanced';

export interface Project {
  id: string;
  name: string;
  subject: SubjectOption;
  gradeLevel: string;
  teacherName: string;
  preferredLanguage: LanguageCode;
  description: string;
  thumbnailDataUrl?: string;
  activeMediaId?: string;
  createdAt: number;
  updatedAt: number;
  aspectRatio: AspectRatioPreset;
  brandWatermark?: string;
  brandLogoDataUrl?: string;
  brandColor?: string;
  aiConsentGivenAt?: number;
}

export interface MediaAsset {
  id: string;
  projectId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  resolutionLabel: string;
  hasAudio: boolean;
  frameRateEstimate?: number;
  thumbnailDataUrl?: string;
  filmstripDataUrls?: string[];
  waveformPeaks?: number[];
  createdAt: number;
  // Stored separately in IndexedDB blob store so React state never holds large blobs
}

export interface TranscriptSegment {
  id: string;
  projectId: string;
  start: number; // source time (seconds)
  end: number;   // source time (seconds)
  text: string;
  editedText?: string;
  language: string;
  uncertain?: boolean;
  approximateTimestamps?: boolean;
  selectedForRemoval?: boolean;
}

export type EditApprovalState = 'suggested' | 'approved' | 'rejected';

export type EditCategory =
  | 'manual-cut'
  | 'transcript-cut'
  | 'long-pause'
  | 'retake'
  | 'repetition'
  | 'intro-chatter'
  | 'tangential'
  | 'structure';

export interface EditDecision {
  id: string;
  projectId: string;
  sourceIn: number;
  sourceOut: number;
  action: 'remove' | 'keep';
  approvalState: EditApprovalState;
  category: EditCategory;
  reason: string;
  uncertaintyNote?: string;
  createdAt: number;
}

export interface SilenceConfig {
  minPauseSec: number;
  thresholdDb: number;
  prePadSec: number;
  postPadSec: number;
}

export const DEFAULT_SILENCE_CONFIG: SilenceConfig = {
  minPauseSec: 1.2,
  thresholdDb: -34,
  prePadSec: 0.12,
  postPadSec: 0.12,
};

export interface SilenceRegion {
  id: string;
  start: number;
  end: number;
  duration: number;
  avgDb: number;
  status: 'suggested' | 'approved' | 'rejected';
}

export interface SubtitleStyle {
  fontFamily: string;
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  outline: boolean;
  shadow: boolean;
  position: 'bottom' | 'middle' | 'top';
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  fontFamily: 'Plus Jakarta Sans',
  fontSize: 24,
  textColor: '#F5F7FA',
  bgColor: '#0E1013',
  bgOpacity: 0.78,
  outline: true,
  shadow: true,
  position: 'bottom',
};

export type SubtitleTemplateId = 'studio-clean' | 'high-contrast' | 'chalkboard' | 'minimal-outline';

export interface SubtitleCue {
  id: string;
  projectId: string;
  start: number; // source time (seconds)
  end: number;
  text: string;
  style?: Partial<SubtitleStyle>;
}

export type OverlayKind =
  | 'title-card'
  | 'chapter-heading'
  | 'terminology'
  | 'formula'
  | 'teacher-name'
  | 'subject-label'
  | 'watermark'
  | 'logo'
  | 'intro-screen'
  | 'outro-screen';

export interface OverlayItem {
  id: string;
  projectId: string;
  kind: OverlayKind;
  text: string;
  subtext?: string;
  start: number; // source time
  end: number;
  position: 'top-left' | 'top-center' | 'top-right' | 'center' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  animation: 'none' | 'fade' | 'slide-up';
  imageDataUrl?: string;
}

export interface ChapterItem {
  id: string;
  projectId: string;
  timestampSec: number;
  title: string;
  description: string;
  keyConcepts: string[];
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
}

export interface AiAnalysisResult {
  mainTopics: string[];
  importantConcepts: Array<{ term: string; explanation: string; timestampSec: number }>;
  keyExplanations: string[];
  repeatedStatements: Array<{ start: number; end: number; note: string }>;
  possibleMistakes: Array<{ timestampSec: number; excerpt: string; note: string }>;
  terminology: string[];
  modelUsed?: string;
  generatedAt: number;
}

export interface AiContentPack {
  titles?: string[];
  thumbnailIdeas?: string[];
  description?: string;
  summary?: string;
  keyTakeaways?: string[];
  revisionQuestions?: Array<{ question: string; hint: string }>;
  glossary?: Array<{ term: string; definition: string }>;
  updatedAt: number;
}

export interface ExportSettings {
  format: 'mp4';
  resolution: ExportResolution;
  quality: ExportQuality;
  aspectRatio: AspectRatioPreset;
  includeSubtitlesBurnIn: boolean;
  includeOverlaysBurnIn: boolean;
  alsoDownloadSrt: boolean;
}

export interface ExportRecord {
  id: string;
  projectId: string;
  filename: string;
  settings: ExportSettings;
  status: 'completed' | 'failed' | 'cancelled';
  outputSizeBytes?: number;
  verifiedDurationSec?: number;
  verifiedWidth?: number;
  verifiedHeight?: number;
  notes?: string;
  createdAt: number;
}

export interface ProjectWorkspaceData {
  project: Project;
  mediaAssets: MediaAsset[];
  transcript: TranscriptSegment[];
  editDecisions: EditDecision[];
  pauses: SilenceRegion[];
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
  overlays: OverlayItem[];
  chapters: ChapterItem[];
  markers: TimelineMarker[];
  analysis: AiAnalysisResult | null;
  aiContent: AiContentPack | null;
  exports: ExportRecord[];
  silenceConfig: SilenceConfig;
}

export interface TimeRange {
  start: number;
  end: number;
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  supported: boolean;
  opfsSupported: boolean;
}
