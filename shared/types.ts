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
