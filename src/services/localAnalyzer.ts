import type {
  AiAnalysisResult,
  AiContentPack,
  ChapterItem,
  EditDecision,
  SilenceRegion,
  TranscriptSegment,
} from '../types/studio';
import { createId } from '../utils/time';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for', 'with',
  'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further', 'once',
  'here', 'there', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'can', 'will', 'just', 'should', 'now', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'this', 'that', 'these', 'those', 'it', 'its', 'we',
  'our', 'you', 'your', 'they', 'them', 'their', 'he', 'him', 'his', 'she', 'her', 'i', 'me', 'my',
  'okay', 'ok', 'right', 'well', 'let', 'us', 'going', 'today', 'also', 'like', 'know', 'see',
  'one', 'two', 'first', 'second', 'third', 'next', 'something', 'thing', 'things', 'really',
  'actually', 'basically', 'simply', 'means', 'mean', 'called', 'talk', 'look', 'take', 'make',
]);

const FILLER_PATTERNS = [
  /\b(um+|uh+|er+|ah+)\b/gi,
  /\b(let me repeat|sorry|my bad|scratch that|start again|take two|wait a second|hold on)\b/gi,
  /\b(\w+)\s+\1\b/gi,
];

const DEFINITION_PATTERNS = [
  /\b([A-Za-z][A-Za-z0-9\s-]{2,32})\s+(?:is defined as|means|is equal to|equals|refers to|states that|describes|is the)\s+([^.?!]{10,140})/i,
];

const INTRO_CHATTER_PATTERNS = [
  /\b(can you hear me|is my mic|testing testing|wait let me share|share my screen|recording started|okay let me adjust)\b/i,
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }
  const union = setA.size + setB.size - overlap;
  return union > 0 ? overlap / union : 0;
}

function titleCase(str: string): string {
  return str
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function getSegText(seg: TranscriptSegment): string {
  return (seg.editedText ?? seg.text).trim();
}

/**
 * 100% browser-local deterministic transcript analysis.
 * Zero network calls, zero external APIs.
 */
export function analyzeTranscriptLocally(
  segments: TranscriptSegment[],
  subject: string
): AiAnalysisResult {
  const termCounts = new Map<string, number>();
  const bigrams = new Map<string, number>();
  const importantConcepts: AiAnalysisResult['importantConcepts'] = [];
  const keyExplanations: string[] = [];
  const repeatedStatements: AiAnalysisResult['repeatedStatements'] = [];
  const possibleMistakes: AiAnalysisResult['possibleMistakes'] = [];

  const tokenizedSegs = segments.map((s) => tokenize(getSegText(s)));

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const text = getSegText(seg);
    const tokens = tokenizedSegs[i];

    for (let t = 0; t < tokens.length; t++) {
      termCounts.set(tokens[t], (termCounts.get(tokens[t]) || 0) + 1);
      if (t < tokens.length - 1) {
        const bg = `${tokens[t]} ${tokens[t + 1]}`;
        bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
      }
    }

    // Extract definitions / key explanations
    for (const pat of DEFINITION_PATTERNS) {
      const m = text.match(pat);
      if (m && importantConcepts.length < 8) {
        importantConcepts.push({
          term: titleCase(m[1].trim()),
          explanation: text,
          timestampSec: Number(seg.start.toFixed(1)),
        });
        break;
      }
    }

    if (
      keyExplanations.length < 6 &&
      text.length >= 45 &&
      /\b(because|therefore|formula|equation|law|example|calculate|implies|results in)\b/i.test(text)
    ) {
      keyExplanations.push(text);
    }

    // Check filler / restart / duplicate-word slips
    const fillerHits: string[] = [];
    for (const pat of FILLER_PATTERNS) {
      pat.lastIndex = 0;
      const matches = text.match(pat);
      if (matches) fillerHits.push(...matches.slice(0, 2));
    }
    if (fillerHits.length > 0 && possibleMistakes.length < 10) {
      possibleMistakes.push({
        timestampSec: Number(seg.start.toFixed(1)),
        excerpt: text.slice(0, 90),
        note: `Possible verbal restart or filler phrase detected (${Array.from(new Set(fillerHits)).join(', ')}).`,
      });
    }

    // Compare against prior segments for possible repetitions/retakes
    if (tokens.length >= 4) {
      for (let j = Math.max(0, i - 4); j < i; j++) {
        const sim = jaccardSimilarity(tokens, tokenizedSegs[j]);
        if (sim >= 0.55) {
          repeatedStatements.push({
            start: Number(seg.start.toFixed(2)),
            end: Number(seg.end.toFixed(2)),
            note: `High wording overlap (${Math.round(sim * 100)}%) with earlier line at ${segments[j].start.toFixed(1)}s. Review for possible retake.`,
          });
          break;
        }
      }
    }
  }

  const topTerms = Array.from(termCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([term]) => titleCase(term));

  const topBigrams = Array.from(bigrams.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([bg]) => titleCase(bg));

  const mainTopics =
    topBigrams.length > 0
      ? topBigrams
      : topTerms.length > 0
      ? topTerms.slice(0, 5)
      : [subject];

  return {
    mainTopics,
    importantConcepts,
    keyExplanations,
    repeatedStatements,
    possibleMistakes,
    terminology: topTerms,
    modelUsed: 'Local On-Device Analyzer',
    generatedAt: Date.now(),
  };
}

/**
 * Generates non-destructive teacher-reviewable edit proposals entirely locally.
 */
export function generateLocalEditSuggestions(
  projectId: string,
  segments: TranscriptSegment[],
  pauses: SilenceRegion[],
  durationSec: number
): EditDecision[] {
  const suggestions: EditDecision[] = [];
  const tokenizedSegs = segments.map((s) => tokenize(getSegText(s)));

  // 1. Flag unapproved long pauses >= 1.8s
  for (const p of pauses) {
    if (p.status === 'suggested' && p.duration >= 1.8) {
      suggestions.push({
        id: createId('ed'),
        projectId,
        sourceIn: p.start,
        sourceOut: p.end,
        action: 'remove',
        approvalState: 'suggested',
        category: 'long-pause',
        reason: `Long pause (${p.duration.toFixed(1)}s at ${p.avgDb} dB)`,
        uncertaintyNote: 'Verify this is not an intentional thinking pause before approving cut.',
        createdAt: Date.now(),
      });
    }
  }

  // 2. Flag intro chatter, restarts, and repeated sentences
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const text = getSegText(seg);
    const end = Math.min(durationSec > 0 ? durationSec : seg.end, seg.end);
    if (end <= seg.start + 0.25) continue;

    if (i <= 2 && INTRO_CHATTER_PATTERNS.some((p) => p.test(text))) {
      suggestions.push({
        id: createId('ed'),
        projectId,
        sourceIn: seg.start,
        sourceOut: end,
        action: 'remove',
        approvalState: 'suggested',
        category: 'intro-chatter',
        reason: 'Possible setup or microphone check at start of recording',
        uncertaintyNote: 'Generated locally by phrase matching. Review audio before cutting.',
        createdAt: Date.now(),
      });
      continue;
    }

    if (/\b(let me repeat|sorry|scratch that|start again|take two)\b/i.test(text)) {
      suggestions.push({
        id: createId('ed'),
        projectId,
        sourceIn: seg.start,
        sourceOut: end,
        action: 'remove',
        approvalState: 'suggested',
        category: 'retake',
        reason: 'Possible speaking restart or retake marker',
        uncertaintyNote: 'Confirm whether this correction should remain visible.',
        createdAt: Date.now(),
      });
      continue;
    }

    if (tokenizedSegs[i].length >= 4) {
      for (let j = Math.max(0, i - 3); j < i; j++) {
        const sim = jaccardSimilarity(tokenizedSegs[i], tokenizedSegs[j]);
        if (sim >= 0.6) {
          suggestions.push({
            id: createId('ed'),
            projectId,
            sourceIn: seg.start,
            sourceOut: end,
            action: 'remove',
            approvalState: 'suggested',
            category: 'repetition',
            reason: `Possible repeated explanation (${Math.round(sim * 100)}% overlap with ${segments[j].start.toFixed(1)}s)`,
            uncertaintyNote: 'Teachers sometimes repeat for emphasis—keep if intentional.',
            createdAt: Date.now(),
          });
          break;
        }
      }
    }
  }

  return suggestions;
}

/**
 * Splits transcript into natural chapters locally using lexical shift detection.
 */
export function generateLocalChapters(
  projectId: string,
  segments: TranscriptSegment[],
  subject: string,
  title: string
): ChapterItem[] {
  if (segments.length === 0) return [];
  const chapters: ChapterItem[] = [];
  const firstTokens = tokenize(getSegText(segments[0]));
  chapters.push({
    id: createId('ch'),
    projectId,
    timestampSec: 0,
    title: `Introduction: ${title}`,
    description: getSegText(segments[0]).slice(0, 120),
    keyConcepts: firstTokens.slice(0, 3).map(titleCase),
  });

  if (segments.length < 4) return chapters;

  const minGapSec = Math.max(15, (segments[segments.length - 1].end - segments[0].start) / 6);
  let lastChapterStart = 0;

  for (let i = 2; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.start - lastChapterStart < minGapSec) continue;
    const prevTokens = tokenize(
      segments
        .slice(Math.max(0, i - 2), i)
        .map(getSegText)
        .join(' ')
    );
    const currTokens = tokenize(getSegText(seg));
    const sim = jaccardSimilarity(prevTokens, currTokens);
    if (sim < 0.2 && currTokens.length >= 2) {
      chapters.push({
        id: createId('ch'),
        projectId,
        timestampSec: Number(seg.start.toFixed(1)),
        title: titleCase(currTokens.slice(0, 3).join(' ')) || `${subject} Topic`,
        description: getSegText(seg).slice(0, 120),
        keyConcepts: currTokens.slice(0, 4).map(titleCase),
      });
      lastChapterStart = seg.start;
    }
  }

  return chapters;
}

/**
 * Generates editable YouTube metadata, lesson summary, revision questions, and glossary locally.
 */
export function generateLocalContentPack(
  segments: TranscriptSegment[],
  subject: string,
  gradeLevel: string,
  title: string,
  teacherName: string
): AiContentPack {
  const analysis = analyzeTranscriptLocally(segments, subject);
  const topTopic = analysis.mainTopics[0] || title;
  const levelLabel = gradeLevel || 'Students';

  const titles = [
    `${title} — ${subject} Explained for ${levelLabel}`,
    `${topTopic}: Clear Step-by-Step ${subject} Lesson`,
    `Understanding ${title} (${levelLabel} Study Guide)`,
    `${subject} Made Simple: ${topTopic}`,
  ];

  const thumbnailIdeas = analysis.terminology.slice(0, 4).map((t) => t.toUpperCase()).concat(
    `${subject} Essentials`
  ).slice(0, 4);

  const summarySentences = segments
    .slice(0, 3)
    .map(getSegText)
    .join(' ')
    .slice(0, 320);

  const keyTakeaways =
    analysis.keyExplanations.length > 0
      ? analysis.keyExplanations.slice(0, 4)
      : segments.slice(0, 3).map(getSegText);

  const description = [
    `${title} — taught by ${teacherName || 'Educator'} (${subject}, ${levelLabel}).`,
    '',
    `Summary: ${summarySentences || 'Review the edited lesson transcript for details.'}`,
    '',
    `Key Terms: ${analysis.terminology.slice(0, 6).join(', ') || subject}`,
    '',
    'Draft generated locally inside LessonForge AI. Review before publishing.',
  ].join('\n');

  const revisionQuestions = analysis.importantConcepts.slice(0, 4).map((c) => ({
    question: `In your own words, explain "${c.term}" as presented in this lesson.`,
    hint: c.explanation.slice(0, 120),
  }));

  if (revisionQuestions.length === 0 && analysis.terminology.length > 0) {
    for (const term of analysis.terminology.slice(0, 3)) {
      revisionQuestions.push({
        question: `How does "${term}" relate to the main goal of ${title}?`,
        hint: 'Draft question generated locally from key transcript terminology — verify academically.',
      });
    }
  }

  const glossary = analysis.importantConcepts.map((c) => ({
    term: c.term,
    definition: c.explanation,
  }));

  return {
    titles,
    thumbnailIdeas,
    description,
    summary: summarySentences,
    keyTakeaways,
    revisionQuestions,
    glossary,
    updatedAt: Date.now(),
  };
}
