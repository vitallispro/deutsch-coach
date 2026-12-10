import { GoogleGenAI, Type } from '@google/genai';
import type {
  CefrLevel,
  CoachMode,
  SessionReviewReport,
  TranscriptEntry,
  UiLang,
} from '../shared/types.ts';

export async function generateGermanReview(params: {
  apiKey: string;
  model: string;
  uiLang: UiLang;
  level: CefrLevel;
  mode: CoachMode;
  scenarioTitle: string;
  durationSeconds: number;
  transcript: TranscriptEntry[];
}): Promise<SessionReviewReport> {
  const { apiKey, model, uiLang, level, mode, scenarioTitle, durationSeconds, transcript } = params;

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
- Base corrections ONLY on actual sentences spoken by [LEARNER] in the transcript.
- If the transcript is very short or has few errors, still extract useful vocabulary and natural phrasing upgrades.
- Category values should be concise German/local tags like: "Artikel", "Wortstellung", "Kasus", "Verb / Zeitform", "Wortschatz", "Höflichkeit".
- Extract 3–6 useful German words or phrases from the dialogue (with articles for nouns, e.g. "die Rechnung", "der Termin").

TRANSCRIPT:
${formattedTranscript}`;

  const candidateModels = [
    model,
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  let lastError: unknown;
  for (const candidateModel of candidateModels) {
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
              overallScore: { type: Type.NUMBER },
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
      return JSON.parse(text) as SessionReviewReport;
    } catch (err) {
      lastError = err;
      console.warn(`[review fallback] ${candidateModel} failed:`, err);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to generate session review.');
}
