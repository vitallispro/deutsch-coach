import { Capacitor } from '@capacitor/core';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  CefrLevel,
  CoachMode,
  PronunciationCheckResult,
  SavedSession,
  SessionReviewReport,
  TranscriptEntry,
  UiLang,
} from '../../shared/types.ts';
import { comparePronunciationVerbatim } from '../../shared/pronunciation.ts';

const API_KEY_STORAGE = 'deutsch_coach_gemini_api_key_v1';
const SESSIONS_STORAGE = 'deutsch_coach_sessions_v1';
const LANG_STORAGE = 'deutsch_coach_ui_lang_v1';
const VOICE_STORAGE = 'deutsch_coach_voice_v1';

export const DEFAULT_LIVE_MODEL = 'gemini-4-live';
export const DEFAULT_REVIEW_MODEL = 'gemini-3.5-flash-lite';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export function getStoredUiLang(): UiLang {
  try {
    const val = localStorage.getItem(LANG_STORAGE);
    return val === 'ru' ? 'ru' : 'uk';
  } catch {
    return 'uk';
  }
}

export function setStoredUiLang(lang: UiLang): void {
  try {
    localStorage.setItem(LANG_STORAGE, lang);
  } catch {
    // ignore
  }
}

export function getStoredVoice(): string {
  try {
    return localStorage.getItem(VOICE_STORAGE) || 'Kore';
  } catch {
    return 'Kore';
  }
}

export function setStoredVoice(voice: string): void {
  try {
    localStorage.setItem(VOICE_STORAGE, voice);
  } catch {
    // ignore
  }
}

export function getLocalApiKey(): string {
  try {
    return (localStorage.getItem(API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function setLocalApiKey(key: string): void {
  const cleaned = key.trim();
  if (cleaned) {
    localStorage.setItem(API_KEY_STORAGE, cleaned);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
}

export function listLocalSessions(): SavedSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE);
    return raw ? (JSON.parse(raw) as SavedSession[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalSession(session: SavedSession): SavedSession {
  const existing = listLocalSessions();
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 100);
  localStorage.setItem(SESSIONS_STORAGE, JSON.stringify(next));
  return session;
}

export function deleteLocalSession(id: string): void {
  const next = listLocalSessions().filter((s) => s.id !== id);
  localStorage.setItem(SESSIONS_STORAGE, JSON.stringify(next));
}

export async function generateGermanReviewClientSide(params: {
  apiKey: string;
  sessionId?: string;
  createdAt?: string;
  uiLang: UiLang;
  level: CefrLevel;
  mode: CoachMode;
  voiceName: string;
  scenarioId: string;
  scenarioTitle: string;
  customTopic?: string;
  durationSeconds: number;
  transcript: TranscriptEntry[];
}): Promise<{ session: SavedSession; report: SessionReviewReport }> {
  const {
    apiKey,
    sessionId,
    createdAt,
    uiLang,
    level,
    mode,
    voiceName,
    scenarioId,
    scenarioTitle,
    customTopic,
    durationSeconds,
    transcript,
  } = params;

  const langLabel = uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const formattedTranscript = transcript
    .map((entry, idx) => `${idx + 1}. [${entry.speaker === 'user' ? 'LEARNER' : 'COACH'}]: ${entry.text}`)
    .join('\n');

  const prompt = `You are a friendly, sharp German language teacher (DaF — Deutsch als Fremdsprache).
Analyze the following voice practice session transcript and return a structured JSON review report.
Write all explanations, summary, strengths, translations, and nextStep strictly ${langLabel}.
Keep all German examples and corrections in clean, natural Standard German (Hochdeutsch).

SESSION CONTEXT:
- Target CEFR level: ${level}
- Mode: ${mode === 'immersion' ? 'Immersion (German only)' : 'Bilingual coach'}
- Scenario: ${scenarioTitle}
- Duration: ${Math.max(1, Math.round(durationSeconds / 60))} min

RULES:
- overallScore MUST be an integer from 0 to 100 (percentage scale, e.g. 75, 85, 92 — NEVER use a 1–10 scale).
- Base corrections ONLY on actual sentences spoken by [LEARNER] in the transcript.
- Category values should be concise tags like: "Artikel", "Wortstellung", "Kasus", "Verb / Zeitform", "Wortschatz", "Höflichkeit".
- Extract 3–6 useful German words or phrases from the dialogue (with articles for nouns).

TRANSCRIPT:
${formattedTranscript}`;

  const candidateModels = [
    DEFAULT_REVIEW_MODEL,
    'gemini-3.5-flash',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
  ];

  // Brief pause if called immediately after closing WebSocket/foreground service on Android
  await new Promise((r) => setTimeout(r, 350));

  let lastError: unknown;
  for (const candidateModel of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents: prompt,
          config: {
            temperature: 0.25,
            responseMimeType: 'application/json',
            responseJsonSchema: {
              type: Type.OBJECT,
              properties: {
                overallScore: {
                  type: Type.NUMBER,
                  description: 'Integer score from 0 to 100 (percentage scale, e.g. 78, 88, 94).',
                },
                estimatedLevel: { type: Type.STRING },
                summary: { type: Type.STRING },
                strengths: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                corrections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      whatYouSaid: { type: Type.STRING },
                      betterGerman: { type: Type.STRING },
                      category: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ['whatYouSaid', 'betterGerman', 'category', 'explanation'],
                  },
                },
                vocabulary: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      german: { type: Type.STRING },
                      translation: { type: Type.STRING },
                      example: { type: Type.STRING },
                    },
                    required: ['german', 'translation', 'example'],
                  },
                },
                nextStep: { type: Type.STRING },
              },
              required: [
                'overallScore',
                'estimatedLevel',
                'summary',
                'strengths',
                'corrections',
                'vocabulary',
                'nextStep',
              ],
            },
          },
        });

        const text = response.text?.trim();
        if (!text) throw new Error('Empty JSON response from Gemini.');
        const report = JSON.parse(text) as SessionReviewReport;
        if (typeof report.overallScore === 'number' && Number.isFinite(report.overallScore)) {
          const normalized =
            report.overallScore > 0 && report.overallScore <= 10
              ? Math.round(report.overallScore * 10)
              : Math.round(report.overallScore);
          report.overallScore = Math.max(0, Math.min(100, normalized));
        }
        const session: SavedSession = {
          id: sessionId || `session_${Date.now()}`,
          createdAt: createdAt || new Date().toISOString(),
          uiLang,
          level,
          mode,
          voiceName,
          scenarioId,
          scenarioTitle,
          customTopic,
          durationSeconds,
          transcript,
          report,
        };
        saveLocalSession(session);
        return { session, report };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt === 0 && /failed to fetch|network|load failed/i.test(msg)) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to generate session review.');
}

export async function summarizeSessionForHandoffClientSide(params: {
  apiKey: string;
  uiLang: UiLang;
  level: CefrLevel;
  scenarioTitle: string;
  transcript: TranscriptEntry[];
}): Promise<string> {
  const { apiKey, uiLang, level, scenarioTitle, transcript } = params;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const formattedTranscript = transcript
    .slice(-80)
    .map((entry, idx) => `${idx + 1}. [${entry.speaker === 'user' ? 'LEARNER' : 'COACH'}]: ${entry.text}`)
    .join('\n');

  const prompt = `Summarize this German voice coaching session into a compact handoff memory (max 10 short bullet points) so a fresh Live voice session can continue smoothly without losing progress.
Keep German phrases exact. Write notes in ${uiLang === 'uk' ? 'Ukrainian' : 'Russian'}.
Include:
1. Topic & preferred practice style/rules agreed with the learner.
2. German phrases/words already practiced well.
3. German phrases/words still being drilled or needing attention.
4. Exact point where we stopped so the coach can continue immediately.

LEVEL: ${level}
SCENARIO: ${scenarioTitle}

TRANSCRIPT:
${formattedTranscript}`;

  const candidateModels = [
    DEFAULT_REVIEW_MODEL,
    'gemini-3.5-flash',
    'gemini-3.8-flash',
  ];

  let lastError: unknown;
  for (const candidateModel of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: prompt,
        config: { temperature: 0.2 },
      });
      const text = response.text?.trim();
      if (text) return text;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to summarize session.');
}

/**
 * Blind verbatim transcription of a single German phrase audio clip (WAV base64).
 * Intentionally does NOT pass the target phrase to the ASR model so it cannot auto-complete skipped words.
 */
export async function checkPronunciationClientSide(params: {
  apiKey: string;
  targetGerman: string;
  audioWavBase64: string;
  uiLang: UiLang;
}): Promise<PronunciationCheckResult> {
  const { apiKey, targetGerman, audioWavBase64, uiLang } = params;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const blindPrompt =
    'Listen carefully to this short German audio recording. Transcribe STRICTLY VERBATIM only the exact German words that were actually spoken aloud. Do NOT fix grammar, do NOT add omitted words, do NOT complete incomplete sentences, and do NOT output anything except the exact spoken words (or an empty string if silent).';

  const candidateModels = ['gemini-3.5-flash', 'gemini-3.8-flash', DEFAULT_REVIEW_MODEL];

  let lastError: unknown;
  for (const candidateModel of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: [
          {
            role: 'user',
            parts: [
              { text: blindPrompt },
              {
                inlineData: {
                  mimeType: 'audio/wav',
                  data: audioWavBase64,
                },
              },
            ],
          },
        ],
        config: { temperature: 0.0 },
      });

      const heard = (response.text || '').trim();
      return comparePronunciationVerbatim(targetGerman, heard, uiLang);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to check pronunciation.');
}
