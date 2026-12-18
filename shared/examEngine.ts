import { GoogleGenAI, Type } from '@google/genai';
import {
  EXAM_FORMATS,
  buildFehlerDrillsPrompt,
  buildGenerateHoerenPrompt,
  buildGenerateMcqExamPrompt,
  buildGenerateWritingTaskPrompt,
  buildGradeWritingPrompt,
} from './b1Exams.ts';
import type {
  ExamFormat,
  FehlerDrillItem,
  FehlerEntry,
  GeneratedExamTest,
  GeneratedHoerenTest,
  HoerenDialogueTurn,
  TutorChatMessage,
  TutorLessonContext,
  TutorMiniLesson,
  UiLang,
  WritingEvaluationReport,
  WritingPromptTask,
} from './types.ts';

const CANDIDATE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
];

async function runStructuredJson<T>(
  apiKey: string,
  prompt: string,
  responseJsonSchema: Record<string, unknown>,
  temperature = 0.35,
): Promise<T> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  let lastError: unknown;
  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature,
          responseMimeType: 'application/json',
          responseJsonSchema,
        },
      });
      const text = response.text?.trim();
      if (!text) throw new Error('Empty JSON response from Gemini.');
      return JSON.parse(text) as T;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Gemini B1 exam request failed.');
}

export async function generateExamMcqTestWithGemini(params: {
  apiKey: string;
  examFormat: ExamFormat;
  skillType: 'lesen' | 'sprachbausteine';
  uiLang: UiLang;
  weakCategories?: string[];
}): Promise<GeneratedExamTest> {
  const info = EXAM_FORMATS[params.examFormat];
  const prompt = buildGenerateMcqExamPrompt(params);
  const schema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      instructions: { type: Type.STRING },
      passageDe: { type: Type.STRING },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            prompt: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['id', 'prompt', 'options', 'correctIndex', 'explanation'],
        },
      },
    },
    required: ['title', 'instructions', 'passageDe', 'questions'],
  };

  const data = await runStructuredJson<{
    title: string;
    instructions: string;
    passageDe: string;
    questions: GeneratedExamTest['questions'];
  }>(params.apiKey, prompt, schema, 0.45);

  return {
    id: `exam_${params.examFormat}_${params.skillType}_${Date.now()}`,
    examFormat: params.examFormat,
    skillType: params.skillType,
    timeLimitMinutes:
      params.skillType === 'lesen'
        ? info.lesenSpec.timeLimitMinutes
        : info.sprachbausteineSpec.timeLimitMinutes,
    title: data.title,
    instructions: data.instructions,
    passageDe: data.passageDe,
    questions: (data.questions || []).map((q, idx) => ({
      ...q,
      id: q.id || `q_${idx + 1}`,
      correctIndex: Math.max(0, Math.min((q.options?.length || 1) - 1, Number(q.correctIndex) || 0)),
    })),
  };
}

export async function generateWritingTaskWithGemini(params: {
  apiKey: string;
  examFormat: ExamFormat;
  uiLang: UiLang;
}): Promise<WritingPromptTask> {
  const info = EXAM_FORMATS[params.examFormat];
  const prompt = buildGenerateWritingTaskPrompt(params);
  const schema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      register: { type: Type.STRING },
      minWords: { type: Type.INTEGER },
      situationDe: { type: Type.STRING },
      bulletPointsDe: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['title', 'register', 'minWords', 'situationDe', 'bulletPointsDe'],
  };

  const data = await runStructuredJson<{
    title: string;
    register: string;
    minWords: number;
    situationDe: string;
    bulletPointsDe: string[];
  }>(params.apiKey, prompt, schema, 0.6);

  const register =
    data.register === 'formal' || data.register === 'informal' || data.register === 'semi-formal'
      ? data.register
      : 'semi-formal';

  return {
    id: `write_${params.examFormat}_${Date.now()}`,
    examFormat: params.examFormat,
    title: data.title,
    timeLimitMinutes: info.writingSpec.timeLimitMinutes,
    minWords: Math.max(40, Number(data.minWords) || info.writingSpec.minWords),
    register,
    situationDe: data.situationDe,
    bulletPointsDe: data.bulletPointsDe || [],
  };
}

export async function gradeWritingWithGemini(params: {
  apiKey: string;
  task: WritingPromptTask;
  submissionText: string;
  uiLang: UiLang;
}): Promise<WritingEvaluationReport> {
  const info = EXAM_FORMATS[params.task.examFormat];
  const wordCount = params.submissionText.trim().split(/\s+/).filter(Boolean).length;
  const prompt = buildGradeWritingPrompt(params);

  const schema = {
    type: Type.OBJECT,
    properties: {
      totalPoints: { type: Type.NUMBER },
      maxPoints: { type: Type.NUMBER },
      passed: { type: Type.BOOLEAN },
      estimatedLevel: { type: Type.STRING },
      summary: { type: Type.STRING },
      criteria: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            criterion: { type: Type.STRING },
            grade: { type: Type.STRING },
            points: { type: Type.NUMBER },
            maxPoints: { type: Type.NUMBER },
            comment: { type: Type.STRING },
          },
          required: ['criterion', 'grade', 'points', 'maxPoints', 'comment'],
        },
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
      improvedVersionDe: { type: Type.STRING },
      nextStep: { type: Type.STRING },
    },
    required: [
      'totalPoints',
      'maxPoints',
      'passed',
      'estimatedLevel',
      'summary',
      'criteria',
      'corrections',
      'improvedVersionDe',
      'nextStep',
    ],
  };

  const data = await runStructuredJson<Omit<WritingEvaluationReport, 'examFormat' | 'wordCount'>>(
    params.apiKey,
    prompt,
    schema,
    0.2,
  );

  const maxPoints = Number(data.maxPoints) || info.writingSpec.maxPoints;
  const totalPoints = Math.max(0, Math.min(maxPoints, Math.round(Number(data.totalPoints) || 0)));

  return {
    ...data,
    examFormat: params.task.examFormat,
    wordCount,
    maxPoints,
    totalPoints,
    passed: totalPoints >= info.writingSpec.passPoints,
  };
}

export async function generateFehlerDrillsWithGemini(params: {
  apiKey: string;
  entries: FehlerEntry[];
  uiLang: UiLang;
}): Promise<FehlerDrillItem[]> {
  const prompt = buildFehlerDrillsPrompt(params);
  const schema = {
    type: Type.OBJECT,
    properties: {
      drills: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            fehlerId: { type: Type.STRING },
            category: { type: Type.STRING },
            sentenceWithBlankDe: { type: Type.STRING },
            hintNative: { type: Type.STRING },
            expectedAnswerDe: { type: Type.STRING },
            fullCorrectSentenceDe: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: [
            'id',
            'fehlerId',
            'category',
            'sentenceWithBlankDe',
            'hintNative',
            'expectedAnswerDe',
            'fullCorrectSentenceDe',
            'explanation',
          ],
        },
      },
    },
    required: ['drills'],
  };

  const data = await runStructuredJson<{ drills: FehlerDrillItem[] }>(
    params.apiKey,
    prompt,
    schema,
    0.45,
  );

  return (data.drills || []).map((d, idx) => ({
    ...d,
    id: d.id || `drill_${Date.now()}_${idx}`,
  }));
}

export async function generateTutorLessonWithGemini(params: {
  apiKey: string;
  context: TutorLessonContext;
  uiLang: UiLang;
}): Promise<TutorMiniLesson> {
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const mistakeBlock = params.context.wrongExample
    ? `\nLEARNER'S SPECIFIC MISTAKE:\n- Category: ${params.context.category || 'Grammatik'}\n- Learner said/wrote: "${params.context.wrongExample}"\n- Correct German: "${params.context.correctGerman || ''}"\n- Brief note: ${params.context.explanation || ''}\n`
    : '';

  const prompt = `You are a warm, crystal-clear German B1 grammar tutor (DaF) explaining a grammar topic to a learner.
Write all explanations, ruleSummary, whyItHappened, translations, commonTrap, and labels strictly ${langLabel}.
Keep all German patterns, examples, and quickCheckQuestionDe in clean, natural B1 Hochdeutsch.

TOPIC: ${params.context.topic}${mistakeBlock}

REQUIREMENTS:
- whyItHappened: If there was a specific mistake, explain directly and kindly WHY that mistake happened and how to think about it; otherwise explain why this topic is crucial for the German B1 exam.
- ruleSummary: Short, clear, practical explanation (3–5 sentences max, zero academic jargon).
- cheatTable: 3–5 compact rows ({ label, pattern, exampleDe }) forming an easy visual cheat-sheet (e.g. case endings, preposition triggers, word order positions).
- examplesDe: 3 everyday B1 German sentences with ${langLabel} translations.
- commonTrap: 1–2 sentences highlighting the #1 trap learners fall into on B1 exams.
- quickCheckQuestionDe: 1 short interactive German prompt/mini-exercise asking the learner to reply in the chat below to test their understanding right now.

Return strictly valid JSON matching the schema.`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      whyItHappened: { type: Type.STRING },
      ruleSummary: { type: Type.STRING },
      cheatTable: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING },
            pattern: { type: Type.STRING },
            exampleDe: { type: Type.STRING },
          },
          required: ['label', 'pattern', 'exampleDe'],
        },
      },
      examplesDe: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            german: { type: Type.STRING },
            translation: { type: Type.STRING },
          },
          required: ['german', 'translation'],
        },
      },
      commonTrap: { type: Type.STRING },
      quickCheckQuestionDe: { type: Type.STRING },
    },
    required: [
      'title',
      'whyItHappened',
      'ruleSummary',
      'cheatTable',
      'examplesDe',
      'commonTrap',
      'quickCheckQuestionDe',
    ],
  };

  return runStructuredJson<TutorMiniLesson>(params.apiKey, prompt, schema, 0.35);
}

export async function replyTutorChatWithGemini(params: {
  apiKey: string;
  context: TutorLessonContext;
  lesson?: TutorMiniLesson | null;
  history: TutorChatMessage[];
  userMessage: string;
  uiLang: UiLang;
}): Promise<string> {
  const langLabel = params.uiLang === 'uk' ? 'українською мовою' : 'на русском языке';
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const historyText = params.history
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'LEARNER' : 'TUTOR'}: ${m.text}`)
    .join('\n');

  const prompt = `You are a friendly, sharp German B1 grammar tutor (DaF) in an interactive text chat inside the learner's study app.
Reply primarily ${langLabel}, keeping German examples in clean Hochdeutsch.
Be concise, clear, encouraging, and directly answer the learner's question. If they answered a practice exercise, immediately tell them if it's right, gently correct any mistake with a short "why", and optionally offer 1 quick follow-up sentence to practice.

CURRENT TOPIC: ${params.context.topic}
${params.context.wrongExample ? `ORIGINAL MISTAKE: "${params.context.wrongExample}" -> "${params.context.correctGerman || ''}"` : ''}
${params.lesson ? `LESSON SUMMARY: ${params.lesson.ruleSummary}\nQUICK CHECK ASKED: ${params.lesson.quickCheckQuestionDe}` : ''}

CHAT HISTORY:
${historyText || '(start of chat)'}

LEARNER'S NEW MESSAGE:
${params.userMessage}

Write your helpful tutor reply directly (plain readable text, short paragraphs or bullet points).`;

  let lastError: unknown;
  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { temperature: 0.35 },
      });
      const text = response.text?.trim();
      if (text) return text;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Tutor chat failed.');
}

function extractAudioBlock(node: unknown): { data: string; mimeType: string } | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = extractAudioBlock(item);
      if (found) return found;
    }
    return null;
  }
  const rec = node as Record<string, unknown>;
  if (rec.type === 'audio' && typeof rec.data === 'string' && rec.data.length > 100) {
    return {
      data: rec.data,
      mimeType: typeof rec.mime_type === 'string' && rec.mime_type ? rec.mime_type : 'audio/mp3',
    };
  }
  if (
    rec.output_audio &&
    typeof rec.output_audio === 'object' &&
    typeof (rec.output_audio as Record<string, unknown>).data === 'string'
  ) {
    const oa = rec.output_audio as Record<string, unknown>;
    return {
      data: oa.data as string,
      mimeType: typeof oa.mime_type === 'string' && oa.mime_type ? oa.mime_type : 'audio/mp3',
    };
  }
  for (const key of ['steps', 'outputs', 'content', 'parts']) {
    if (key in rec) {
      const found = extractAudioBlock(rec[key]);
      if (found) return found;
    }
  }
  return null;
}

export async function synthesizeHoerenAudioWithGemini(params: {
  apiKey: string;
  speakerAName: string;
  speakerBName: string;
  dialogue: HoerenDialogueTurn[];
}): Promise<{ audioBase64: string; audioMimeType: string; ttsModelUsed: string; error?: string } | null> {
  // Put fast low-latency lite TTS first, studio flash TTS as fallback
  const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  const spkA = 'SpeakerA';
  const spkB = 'SpeakerB';
  const contentItems = params.dialogue.map((turn) => ({
    type: 'text',
    text: turn.textDe,
    annotations: [
      {
        type: 'speech_metadata',
        speaker: turn.speaker === 'A' ? spkA : spkB,
        style: turn.style || 'clear natural German B1 speaker',
      },
    ],
  }));

  let lastReason = '';
  for (const ttsModel of ttsModels) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 35000);
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'x-goog-api-key': params.apiKey,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: ttsModel,
          input: [
            {
              type: 'user_input',
              content: contentItems,
            },
          ],
          response_format: {
            type: 'audio',
            mime_type: 'audio/mp3',
            delivery: 'inline',
          },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: spkA, voice: 'Kore' },
                { speaker: spkB, voice: 'Puck' },
              ],
            },
          },
        }),
      }).finally(() => clearTimeout(timeoutId));

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        lastReason = `${ttsModel} HTTP ${res.status}: ${errText.slice(0, 140)}`;
        console.warn('[Hoeren TTS error]', lastReason);
        continue;
      }

      const data = (await res.json()) as unknown;
      const extracted = extractAudioBlock(data);
      if (extracted) {
        return {
          audioBase64: extracted.data,
          audioMimeType: extracted.mimeType,
          ttsModelUsed: ttsModel,
        };
      }
      lastReason = `${ttsModel}: response contained no inline audio block`;
      console.warn('[Hoeren TTS empty]', lastReason);
    } catch (err) {
      lastReason = `${ttsModel}: ${err instanceof Error ? err.message : String(err)}`;
      console.warn('[Hoeren TTS exception]', lastReason);
    }
  }
  return lastReason ? { audioBase64: '', audioMimeType: '', ttsModelUsed: '', error: lastReason } : null;
}

export async function generateHoerenScriptWithGemini(params: {
  apiKey: string;
  examFormat: ExamFormat;
  uiLang: UiLang;
}): Promise<GeneratedHoerenTest> {
  const prompt = buildGenerateHoerenPrompt(params);
  const schema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      instructions: { type: Type.STRING },
      speakerAName: { type: Type.STRING },
      speakerBName: { type: Type.STRING },
      dialogue: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speaker: { type: Type.STRING },
            speakerName: { type: Type.STRING },
            textDe: { type: Type.STRING },
            style: { type: Type.STRING },
          },
          required: ['speaker', 'speakerName', 'textDe'],
        },
      },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            prompt: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['id', 'prompt', 'options', 'correctIndex', 'explanation'],
        },
      },
    },
    required: ['title', 'instructions', 'speakerAName', 'speakerBName', 'dialogue', 'questions'],
  };

  const data = await runStructuredJson<{
    title: string;
    instructions: string;
    speakerAName: string;
    speakerBName: string;
    dialogue: HoerenDialogueTurn[];
    questions: GeneratedHoerenTest['questions'];
  }>(params.apiKey, prompt, schema, 0.5);

  const speakerAName = data.speakerAName?.trim() || 'Anna';
  const speakerBName = data.speakerBName?.trim() || 'Markus';
  const dialogue: HoerenDialogueTurn[] = (data.dialogue || [])
    .map((t, idx) => {
      const spk: 'A' | 'B' = t.speaker === 'B' || idx % 2 === 1 ? 'B' : 'A';
      return {
        speaker: spk,
        speakerName: t.speakerName?.trim() || (spk === 'A' ? speakerAName : speakerBName),
        textDe: t.textDe?.trim() || '',
        style: t.style?.trim(),
      };
    })
    .filter((t) => t.textDe.length > 0);

  return {
    id: `hoeren_${params.examFormat}_${Date.now()}`,
    examFormat: params.examFormat,
    title: data.title,
    instructions: data.instructions,
    timeLimitMinutes: 15,
    speakerAName,
    speakerBName,
    dialogue,
    questions: (data.questions || []).map((q, idx) => ({
      ...q,
      id: q.id || `hq_${idx + 1}`,
      correctIndex: Math.max(0, Math.min((q.options?.length || 1) - 1, Number(q.correctIndex) || 0)),
    })),
  };
}

export async function generateHoerenTestWithGemini(params: {
  apiKey: string;
  examFormat: ExamFormat;
  uiLang: UiLang;
}): Promise<GeneratedHoerenTest> {
  const script = await generateHoerenScriptWithGemini(params);
  const audio = await synthesizeHoerenAudioWithGemini({
    apiKey: params.apiKey,
    speakerAName: script.speakerAName,
    speakerBName: script.speakerBName,
    dialogue: script.dialogue,
  });
  return {
    ...script,
    audioBase64: audio?.audioBase64,
    audioMimeType: audio?.audioMimeType,
    ttsModelUsed: audio?.ttsModelUsed,
  };
}
