import { GoogleGenAI, Type } from '@google/genai';
import type {
  CefrLevel,
  CoachMode,
  PronunciationCheckResult,
  SessionReviewReport,
  TranscriptEntry,
  UiLang,
} from '../shared/types.ts';
import { comparePronunciationVerbatim } from '../shared/pronunciation.ts';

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
- overallScore MUST be an integer from 0 to 100 (percentage scale, e.g. 75, 85, 92 — NEVER use a 1–10 scale).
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
      const parsed = JSON.parse(text) as SessionReviewReport;
      if (typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)) {
        const normalized =
          parsed.overallScore > 0 && parsed.overallScore <= 10
            ? Math.round(parsed.overallScore * 10)
            : Math.round(parsed.overallScore);
        parsed.overallScore = Math.max(0, Math.min(100, normalized));
      }
      return parsed;
    } catch (err) {
      lastError = err;
      console.warn(`[review fallback] ${candidateModel} failed:`, err);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to generate session review.');
}

export async function summarizeSessionForHandoff(params: {
  apiKey: string;
  model: string;
  uiLang: UiLang;
  level: CefrLevel;
  scenarioTitle: string;
  transcript: TranscriptEntry[];
}): Promise<string> {
  const { apiKey, model, uiLang, level, scenarioTitle, transcript } = params;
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
    model,
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.8-flash',
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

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

export async function checkPronunciationServerSide(params: {
  apiKey: string;
  model: string;
  targetGerman: string;
  audioWavBase64: string;
  uiLang: UiLang;
}): Promise<PronunciationCheckResult> {
  const { apiKey, model, targetGerman, audioWavBase64, uiLang } = params;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const blindPrompt =
    'Listen carefully to this short German audio recording. Transcribe STRICTLY VERBATIM only the exact German words that were actually spoken aloud. Do NOT fix grammar, do NOT add omitted words, do NOT complete incomplete sentences, and do NOT output anything except the exact spoken words (or an empty string if silent).';

  const candidateModels = [
    'gemini-3.5-flash',
    model,
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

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
