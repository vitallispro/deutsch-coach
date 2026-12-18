import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import type {
  CefrLevel,
  CoachMode,
  ExamFormat,
  FehlerEntry,
  SavedSession,
  TranscriptEntry,
  TutorChatMessage,
  TutorLessonContext,
  TutorMiniLesson,
  UiLang,
  WritingPromptTask,
} from '../shared/types.ts';
import {
  generateExamMcqTestWithGemini,
  generateFehlerDrillsWithGemini,
  generateHoerenScriptWithGemini,
  generateHoerenTestWithGemini,
  generateTutorLessonWithGemini,
  generateWritingTaskWithGemini,
  gradeWritingWithGemini,
  replyTutorChatWithGemini,
  synthesizeHoerenAudioWithGemini,
} from '../shared/examEngine.ts';
import {
  checkPronunciationServerSide,
  generateGermanReview,
  summarizeSessionForHandoff,
} from './reviewer.ts';
import { deleteSession, listSessions, saveSession } from './storage.ts';

function readEnvConfig() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: true });
  }
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    port: Number(process.env.PORT || 3002),
    liveModel: (process.env.GEMINI_LIVE_MODEL || 'gemini-4-live').trim(),
    reviewModel: (process.env.GEMINI_REVIEW_MODEL || 'gemini-4-hydrogen').trim(),
  };
}

const app = express();
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  const cfg = readEnvConfig();
  res.json({
    ok: true,
    hasApiKey: cfg.apiKey.length > 0,
    liveModel: cfg.liveModel,
    reviewModel: cfg.reviewModel,
    envPath: path.resolve(process.cwd(), '.env'),
  });
});

app.post('/api/live-token', async (_req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({
      error: 'GEMINI_API_KEY не налаштований у файлі .env.',
    });
    return;
  }

  try {
    const client = new GoogleGenAI({
      apiKey: cfg.apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    if (!token.name) {
      throw new Error('API не повернув ефемерний токен.');
    }

    res.json({
      token: token.name,
      model: cfg.liveModel,
      expiresAt: expireTime,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка створення ефемерного токена.';
    console.error('[live-token error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/review', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }

  const {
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
  } = req.body as {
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
  };

  if (!Array.isArray(transcript) || transcript.length === 0) {
    res.status(400).json({ error: 'Транскрипт порожній.' });
    return;
  }

  try {
    const report = await generateGermanReview({
      apiKey: cfg.apiKey,
      model: cfg.reviewModel,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
      level: level || 'A2',
      mode: mode || 'bilingual',
      scenarioTitle: scenarioTitle || 'Deutsch Practice',
      durationSeconds: Number(durationSeconds) || 60,
      transcript,
    });

    const session: SavedSession = {
      id: sessionId || `session_${Date.now()}`,
      createdAt: createdAt || new Date().toISOString(),
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
      level: level || 'A2',
      mode: mode || 'bilingual',
      voiceName: voiceName || 'Kore',
      scenarioId: scenarioId || 'free',
      scenarioTitle: scenarioTitle || 'Deutsch Practice',
      customTopic,
      durationSeconds: Number(durationSeconds) || 60,
      transcript,
      report,
    };

    saveSession(session);
    res.json({ session, report });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка аналізу сесії.';
    console.error('[review error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/summarize-handoff', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }

  const { uiLang, level, scenarioTitle, transcript } = req.body as {
    uiLang: UiLang;
    level: CefrLevel;
    scenarioTitle: string;
    transcript: TranscriptEntry[];
  };

  if (!Array.isArray(transcript) || transcript.length === 0) {
    res.status(400).json({ error: 'Транскрипт порожній.' });
    return;
  }

  try {
    const summary = await summarizeSessionForHandoff({
      apiKey: cfg.apiKey,
      model: cfg.reviewModel,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
      level: level || 'A2',
      scenarioTitle: scenarioTitle || 'Deutsch Practice',
      transcript,
    });
    res.json({ summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка стиснення контексту.';
    console.error('[summarize-handoff error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/check-pronunciation', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }

  const { targetGerman, audioWavBase64, uiLang } = req.body as {
    targetGerman: string;
    audioWavBase64: string;
    uiLang: UiLang;
  };

  if (!targetGerman?.trim() || !audioWavBase64?.trim()) {
    res.status(400).json({ error: 'Потрібна цільова фраза та аудіо.' });
    return;
  }

  try {
    const result = await checkPronunciationServerSide({
      apiKey: cfg.apiKey,
      model: cfg.reviewModel,
      targetGerman,
      audioWavBase64,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка перевірки вимови.';
    console.error('[check-pronunciation error]', err);
    res.status(500).json({ error: message });
  }
});

app.get('/api/sessions', (_req, res) => {
  res.json({ sessions: listSessions() });
});

app.post('/api/sessions', (req, res) => {
  const session = req.body as SavedSession;
  if (!session?.id) {
    res.status(400).json({ error: 'Invalid session payload' });
    return;
  }
  saveSession(session);
  res.json({ ok: true, session });
});

app.delete('/api/sessions/:id', (req, res) => {
  deleteSession(req.params.id);
  res.json({ ok: true });
});

app.post('/api/exam/generate-mcq', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { examFormat, skillType, uiLang, weakCategories } = req.body as {
    examFormat: ExamFormat;
    skillType: 'lesen' | 'sprachbausteine';
    uiLang: UiLang;
    weakCategories?: string[];
  };
  try {
    const test = await generateExamMcqTestWithGemini({
      apiKey: cfg.apiKey,
      examFormat: examFormat || 'telc-b1',
      skillType: skillType === 'sprachbausteine' ? 'sprachbausteine' : 'lesen',
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
      weakCategories,
    });
    res.json({ test });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка генерації тесту.';
    console.error('[exam/generate-mcq error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/generate-writing', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { examFormat, uiLang } = req.body as { examFormat: ExamFormat; uiLang: UiLang };
  try {
    const task = await generateWritingTaskWithGemini({
      apiKey: cfg.apiKey,
      examFormat: examFormat || 'telc-b1',
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ task });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка генерації завдання Schreiben.';
    console.error('[exam/generate-writing error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/grade-writing', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { task, submissionText, uiLang } = req.body as {
    task: WritingPromptTask;
    submissionText: string;
    uiLang: UiLang;
  };
  if (!task || !submissionText?.trim()) {
    res.status(400).json({ error: 'Потрібне завдання та текст листа.' });
    return;
  }
  try {
    const report = await gradeWritingWithGemini({
      apiKey: cfg.apiKey,
      task,
      submissionText,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ report });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка перевірки листа.';
    console.error('[exam/grade-writing error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/fehler-drills', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { entries, uiLang } = req.body as { entries: FehlerEntry[]; uiLang: UiLang };
  if (!Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({ error: 'Немає помилок для тренування.' });
    return;
  }
  try {
    const drills = await generateFehlerDrillsWithGemini({
      apiKey: cfg.apiKey,
      entries,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ drills });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка генерації дрілів.';
    console.error('[exam/fehler-drills error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/tutor-lesson', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { context, uiLang } = req.body as { context: TutorLessonContext; uiLang: UiLang };
  if (!context?.topic?.trim()) {
    res.status(400).json({ error: 'Потрібна тема для міні-уроку.' });
    return;
  }
  try {
    const lesson = await generateTutorLessonWithGemini({
      apiKey: cfg.apiKey,
      context,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ lesson });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка створення міні-уроку.';
    console.error('[exam/tutor-lesson error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/tutor-chat', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { context, lesson, history, userMessage, uiLang } = req.body as {
    context: TutorLessonContext;
    lesson?: TutorMiniLesson | null;
    history: TutorChatMessage[];
    userMessage: string;
    uiLang: UiLang;
  };
  if (!userMessage?.trim()) {
    res.status(400).json({ error: 'Порожнє повідомлення.' });
    return;
  }
  try {
    const reply = await replyTutorChatWithGemini({
      apiKey: cfg.apiKey,
      context: context || { topic: 'Deutsch B1 Grammatik' },
      lesson,
      history: Array.isArray(history) ? history : [],
      userMessage,
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ reply });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка відповіді репетитора.';
    console.error('[exam/tutor-chat error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/generate-hoeren', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { examFormat, uiLang } = req.body as { examFormat: ExamFormat; uiLang: UiLang };
  try {
    const test = await generateHoerenTestWithGemini({
      apiKey: cfg.apiKey,
      examFormat: examFormat || 'telc-b1',
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ test });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка генерації Hörverstehen.';
    console.error('[exam/generate-hoeren error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/hoeren-script', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { examFormat, uiLang } = req.body as { examFormat: ExamFormat; uiLang: UiLang };
  try {
    const test = await generateHoerenScriptWithGemini({
      apiKey: cfg.apiKey,
      examFormat: examFormat || 'telc-b1',
      uiLang: uiLang === 'ru' ? 'ru' : 'uk',
    });
    res.json({ test });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка генерації сценарію Hörverstehen.';
    console.error('[exam/hoeren-script error]', err);
    res.status(500).json({ error: message });
  }
});

app.post('/api/exam/hoeren-audio', async (req, res) => {
  const cfg = readEnvConfig();
  if (!cfg.apiKey) {
    res.status(400).json({ error: 'GEMINI_API_KEY не налаштований у файлі .env.' });
    return;
  }
  const { speakerAName, speakerBName, dialogue } = req.body as {
    speakerAName: string;
    speakerBName: string;
    dialogue: Array<{ speaker: 'A' | 'B'; speakerName: string; textDe: string; style?: string }>;
  };
  try {
    const audio = await synthesizeHoerenAudioWithGemini({
      apiKey: cfg.apiKey,
      speakerAName: speakerAName || 'Anna',
      speakerBName: speakerBName || 'Markus',
      dialogue: Array.isArray(dialogue) ? dialogue : [],
    });
    res.json({ audio });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Помилка синтезу аудіо.';
    console.error('[exam/hoeren-audio error]', err);
    res.status(500).json({ error: message });
  }
});

// Serve production web build if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const cfg = readEnvConfig();
app.listen(cfg.port, () => {
  console.log(`[deutsch-coach server] http://localhost:${cfg.port} (liveModel=${cfg.liveModel})`);
});
