export type UiLang = 'uk' | 'ru';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2';

export type CoachMode = 'bilingual' | 'immersion';

export type VoiceOption = {
  id: string;
  label: string;
  gender: 'female' | 'male';
  toneUk: string;
  toneRu: string;
};

export interface LocalizedText {
  uk: string;
  ru: string;
}

export interface Scenario {
  id: string;
  icon: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  coachRoleDe: string;
  settingPrompt: string;
  openingDe: string;
  suggestedLevel: CefrLevel;
  tags: LocalizedText[];
}

export interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'coach';
  text: string;
  timestamp: number;
}

export interface ErrorCorrection {
  whatYouSaid: string;
  betterGerman: string;
  category: string;
  explanation: string;
}

export interface VocabItem {
  german: string;
  translation: string;
  example: string;
}

export interface PronunciationCheckResult {
  heardTranscript: string;
  isExactMatch: boolean;
  accuracyScore: number; // 0-100
  missingWords: string[];
  wrongWords: string[];
  feedback: string;
}

export interface SessionReviewReport {
  overallScore: number; // 0-100
  estimatedLevel: string;
  summary: string;
  strengths: string[];
  corrections: ErrorCorrection[];
  vocabulary: VocabItem[];
  nextStep: string;
}

export interface SavedSession {
  id: string;
  createdAt: string;
  uiLang: UiLang;
  level: CefrLevel;
  mode: CoachMode;
  voiceName: string;
  scenarioId: string;
  scenarioTitle: string;
  customTopic?: string;
  durationSeconds: number;
  transcript: TranscriptEntry[];
  report?: SessionReviewReport;
}

export type ExamFormat = 'telc-b1' | 'goethe-b1' | 'dtz';

export type ExamSkillType = 'lesen' | 'sprachbausteine' | 'schreiben';

export interface ExamMcqQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedExamTest {
  id: string;
  examFormat: ExamFormat;
  skillType: 'lesen' | 'sprachbausteine';
  title: string;
  instructions: string;
  timeLimitMinutes: number;
  passageDe: string;
  questions: ExamMcqQuestion[];
}

export interface WritingPromptTask {
  id: string;
  examFormat: ExamFormat;
  title: string;
  timeLimitMinutes: number;
  minWords: number;
  register: 'formal' | 'informal' | 'semi-formal';
  situationDe: string;
  bulletPointsDe: string[];
}

export interface WritingCriterionScore {
  criterion: string;
  grade: 'A' | 'B' | 'C' | 'D';
  points: number;
  maxPoints: number;
  comment: string;
}

export interface WritingEvaluationReport {
  examFormat: ExamFormat;
  totalPoints: number;
  maxPoints: number;
  passed: boolean;
  estimatedLevel: string;
  wordCount: number;
  summary: string;
  criteria: WritingCriterionScore[];
  corrections: ErrorCorrection[];
  improvedVersionDe: string;
  nextStep: string;
}

export interface FehlerEntry {
  id: string;
  category: string;
  wrongExample: string;
  correctGerman: string;
  explanation: string;
  count: number;
  consecutiveClean: number;
  mastered: boolean;
  lastSeenAt: string;
  nextReviewAt: string;
  source?: string;
}

export interface FehlerDrillItem {
  id: string;
  fehlerId: string;
  category: string;
  sentenceWithBlankDe: string;
  hintNative: string;
  expectedAnswerDe: string;
  fullCorrectSentenceDe: string;
  explanation: string;
}

export interface TutorLessonContext {
  topic: string;
  category?: string;
  wrongExample?: string;
  correctGerman?: string;
  explanation?: string;
}

export interface TutorMiniLesson {
  title: string;
  whyItHappened: string;
  ruleSummary: string;
  cheatTable: Array<{ label: string; pattern: string; exampleDe: string }>;
  examplesDe: Array<{ german: string; translation: string }>;
  commonTrap: string;
  quickCheckQuestionDe: string;
}

export interface TutorChatMessage {
  role: 'user' | 'tutor';
  text: string;
}

export interface HoerenDialogueTurn {
  speaker: 'A' | 'B';
  speakerName: string;
  textDe: string;
  style?: string;
}

export interface GeneratedHoerenTest {
  id: string;
  examFormat: ExamFormat;
  title: string;
  instructions: string;
  timeLimitMinutes: number;
  speakerAName: string;
  speakerBName: string;
  dialogue: HoerenDialogueTurn[];
  questions: ExamMcqQuestion[];
  audioBase64?: string;
  audioMimeType?: string;
  ttsModelUsed?: string;
}
