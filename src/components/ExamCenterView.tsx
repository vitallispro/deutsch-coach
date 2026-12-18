import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Dna,
  FileEdit,
  GraduationCap,
  Headphones,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { EXAM_FORMATS } from '../../shared/b1Exams.ts';
import type {
  ExamFormat,
  FehlerDrillItem,
  FehlerEntry,
  GeneratedExamTest,
  GeneratedHoerenTest,
  TutorLessonContext,
  UiLang,
  WritingEvaluationReport,
  WritingPromptTask,
} from '../../shared/types.ts';
import {
  requestExamMcqTest,
  requestFehlerDrills,
  requestGradeWriting,
  requestHoerenAudio,
  requestHoerenScript,
  requestWritingTask,
} from '../lib/api.ts';
import { speakGermanText } from '../lib/vocabStore.ts';
import {
  deleteFehlerEntry,
  getTopWeakCategories,
  listDueFehler,
  mergeFehlerFromCorrections,
  recordFehlerDrillResult,
  toggleFehlerMastered,
} from '../lib/fehlerStore.ts';
import { t } from '../lib/i18n.ts';

type ExamSubTab = 'hoeren' | 'lesen' | 'sprachbausteine' | 'schreiben' | 'fehler';

interface ExamCenterViewProps {
  uiLang: UiLang;
  fehlerEntries: FehlerEntry[];
  onFehlerChange: (next: FehlerEntry[]) => void;
  onStartOralExam: (format: ExamFormat) => void;
  onPracticeFehlerByVoice: (entries: FehlerEntry[]) => void;
  onOpenTutor: (ctx: TutorLessonContext) => void;
  onMissingApiKey: () => void;
}

const B1_GRAMMAR_TOPICS = [
  'Kasus (Nominativ, Akkusativ, Dativ, Genitiv)',
  'Wechselpräpositionen (wo? Dativ / wohin? Akkusativ)',
  'Konnektoren (weil, obwohl, trotzdem, deshalb, damit)',
  'Wortstellung (TeKaMoLo & Nebensatz)',
  'Konjunktiv II (würde, hätte, wäre, könnte)',
  'Passiv & Relativsätze (B1)',
  'Adjektivendungen (der/ein/ohne Artikel)',
];

const FORMAT_LIST: ExamFormat[] = ['telc-b1', 'goethe-b1', 'dtz'];

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'„“]/g, '')
    .replace(/\s+/g, ' ');
}

export function ExamCenterView({
  uiLang,
  fehlerEntries,
  onFehlerChange,
  onStartOralExam,
  onPracticeFehlerByVoice,
  onOpenTutor,
  onMissingApiKey,
}: ExamCenterViewProps) {
  const dict = t(uiLang);
  const isUk = uiLang === 'uk';

  const [examFormat, setExamFormat] = useState<ExamFormat>('telc-b1');
  const [subTab, setSubTab] = useState<ExamSubTab>('schreiben');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Hören (2-speaker Gemini 3.8 Flash TTS) state
  const [hoerenLoading, setHoerenLoading] = useState(false);
  const [hoerenAudioLoading, setHoerenAudioLoading] = useState(false);
  const [hoerenAudioError, setHoerenAudioError] = useState<string | null>(null);
  const [hoerenTest, setHoerenTest] = useState<GeneratedHoerenTest | null>(null);
  const [hoerenAudioUrl, setHoerenAudioUrl] = useState<string | null>(null);
  const [hoerenAnswers, setHoerenAnswers] = useState<Record<string, number>>({});
  const [hoerenSubmitted, setHoerenSubmitted] = useState(false);
  const [showHoerenTranscript, setShowHoerenTranscript] = useState(false);
  const [hoerenPlaybackRate, setHoerenPlaybackRate] = useState<number>(1);

  // MCQ (Lesen / Sprachbausteine) state
  const [mcqLoading, setMcqLoading] = useState(false);
  const [mcqTest, setMcqTest] = useState<GeneratedExamTest | null>(null);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [mcqSubmitted, setMcqSubmitted] = useState(false);
  const [mcqRemainingSec, setMcqRemainingSec] = useState<number>(0);

  // Schreiben state
  const [writingLoading, setWritingLoading] = useState(false);
  const [writingGrading, setWritingGrading] = useState(false);
  const [writingTask, setWritingTask] = useState<WritingPromptTask | null>(null);
  const [writingDraft, setWritingDraft] = useState('');
  const [writingReport, setWritingReport] = useState<WritingEvaluationReport | null>(null);
  const [writingRemainingSec, setWritingRemainingSec] = useState<number>(0);

  // FehlerDNA drills state
  const [drillsLoading, setDrillsLoading] = useState(false);
  const [drills, setDrills] = useState<FehlerDrillItem[]>([]);
  const [drillInputs, setDrillInputs] = useState<Record<string, string>>({});
  const [drillChecked, setDrillChecked] = useState<Record<string, boolean>>({});
  const [customTutorTopic, setCustomTutorTopic] = useState('');

  const formatInfo = EXAM_FORMATS[examFormat];
  const dueFehler = useMemo(() => listDueFehler(fehlerEntries), [fehlerEntries]);
  const weakCategories = useMemo(() => getTopWeakCategories(fehlerEntries, 3), [fehlerEntries]);

  // Convert base64 WAV audio into a clean Blob URL (reliable & fast on Android WebView)
  useEffect(() => {
    const b64 = hoerenTest?.audioBase64;
    if (!b64) {
      setHoerenAudioUrl(null);
      return;
    }
    try {
      const binStr = atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: hoerenTest?.audioMimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      setHoerenAudioUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } catch {
      setHoerenAudioUrl(null);
    }
  }, [hoerenTest?.id, hoerenTest?.audioBase64, hoerenTest?.audioMimeType]);

  // Countdown timer for active MCQ test
  useEffect(() => {
    if (!mcqTest || mcqSubmitted || mcqRemainingSec <= 0) return;
    const id = window.setInterval(() => {
      setMcqRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mcqTest, mcqSubmitted, mcqRemainingSec]);

  // Countdown timer for active Schreiben task
  useEffect(() => {
    if (!writingTask || writingReport || writingRemainingSec <= 0) return;
    const id = window.setInterval(() => {
      setWritingRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [writingTask, writingReport, writingRemainingSec]);

  const handleError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Request failed';
    if (msg === 'NO_API_KEY') {
      setErrorMsg(dict.noApiKeyError);
      onMissingApiKey();
      return;
    }
    setErrorMsg(msg);
  };

  const synthesizeAudioForTest = async (target: GeneratedHoerenTest) => {
    setHoerenAudioLoading(true);
    setHoerenAudioError(null);
    try {
      const audio = await requestHoerenAudio({
        speakerAName: target.speakerAName,
        speakerBName: target.speakerBName,
        dialogue: target.dialogue,
      });
      if (audio?.audioBase64) {
        setHoerenTest((prev) =>
          prev && prev.id === target.id
            ? {
                ...prev,
                audioBase64: audio.audioBase64,
                audioMimeType: audio.audioMimeType,
                ttsModelUsed: audio.ttsModelUsed,
              }
            : prev,
        );
      } else if (audio?.error) {
        setHoerenAudioError(audio.error);
      }
    } catch (err) {
      handleError(err);
    } finally {
      setHoerenAudioLoading(false);
    }
  };

  const handleGenerateHoeren = async () => {
    setErrorMsg(null);
    setHoerenLoading(true);
    setHoerenAudioLoading(false);
    setHoerenAudioError(null);
    setHoerenSubmitted(false);
    setHoerenAnswers({});
    setShowHoerenTranscript(false);
    try {
      // Stage 1: fast script + 5 questions (shows immediately so learner can read questions first!)
      const scriptTest = await requestHoerenScript({ examFormat, uiLang });
      setHoerenTest(scriptTest);
      setHoerenLoading(false);

      // Stage 2: synthesize 2-speaker German audio in background
      await synthesizeAudioForTest(scriptTest);
    } catch (err) {
      handleError(err);
    } finally {
      setHoerenLoading(false);
      setHoerenAudioLoading(false);
    }
  };

  const handleGenerateMcq = async (skillType: 'lesen' | 'sprachbausteine') => {
    setErrorMsg(null);
    setMcqLoading(true);
    setMcqSubmitted(false);
    setMcqAnswers({});
    try {
      const test = await requestExamMcqTest({
        examFormat,
        skillType,
        uiLang,
        weakCategories,
      });
      setMcqTest(test);
      setMcqRemainingSec(test.timeLimitMinutes * 60);
    } catch (err) {
      handleError(err);
    } finally {
      setMcqLoading(false);
    }
  };

  const handleGenerateWriting = async () => {
    setErrorMsg(null);
    setWritingLoading(true);
    setWritingReport(null);
    setWritingDraft('');
    try {
      const task = await requestWritingTask({ examFormat, uiLang });
      setWritingTask(task);
      setWritingRemainingSec(task.timeLimitMinutes * 60);
    } catch (err) {
      handleError(err);
    } finally {
      setWritingLoading(false);
    }
  };

  const handleGradeWriting = async () => {
    if (!writingTask || !writingDraft.trim()) return;
    setErrorMsg(null);
    setWritingGrading(true);
    try {
      const report = await requestGradeWriting({
        task: writingTask,
        submissionText: writingDraft,
        uiLang,
      });
      setWritingReport(report);
      if (report.corrections?.length) {
        const nextFehler = mergeFehlerFromCorrections(
          report.corrections,
          `${formatInfo.label} Schreiben: ${writingTask.title}`,
        );
        onFehlerChange(nextFehler);
      }
    } catch (err) {
      handleError(err);
    } finally {
      setWritingGrading(false);
    }
  };

  const handleGenerateFehlerDrills = async () => {
    const targetPool = dueFehler.length > 0 ? dueFehler : fehlerEntries.filter((f) => !f.mastered);
    if (targetPool.length === 0) return;
    setErrorMsg(null);
    setDrillsLoading(true);
    setDrillInputs({});
    setDrillChecked({});
    try {
      const generated = await requestFehlerDrills({
        entries: targetPool.slice(0, 6),
        uiLang,
      });
      setDrills(generated);
    } catch (err) {
      handleError(err);
    } finally {
      setDrillsLoading(false);
    }
  };

  const handleCheckDrill = (drill: FehlerDrillItem) => {
    const userVal = normalizeAnswer(drillInputs[drill.id] || '');
    const expected = normalizeAnswer(drill.expectedAnswerDe);
    const passed = userVal.length > 0 && userVal === expected;
    setDrillChecked((prev) => ({ ...prev, [drill.id]: true }));
    if (drill.fehlerId) {
      const next = recordFehlerDrillResult(drill.fehlerId, passed);
      onFehlerChange(next);
    }
  };

  const wordCount = useMemo(
    () => writingDraft.trim().split(/\s+/).filter(Boolean).length,
    [writingDraft],
  );

  const hoerenScore = useMemo(() => {
    if (!hoerenTest || !hoerenSubmitted) return null;
    const total = hoerenTest.questions.length;
    const correct = hoerenTest.questions.reduce(
      (acc, q) => acc + (hoerenAnswers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { correct, total, pct, passed: pct >= 60 };
  }, [hoerenTest, hoerenSubmitted, hoerenAnswers]);

  const mcqScore = useMemo(() => {
    if (!mcqTest || !mcqSubmitted) return null;
    const total = mcqTest.questions.length;
    const correct = mcqTest.questions.reduce(
      (acc, q) => acc + (mcqAnswers[q.id] === q.correctIndex ? 1 : 0),
      0,
    );
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { correct, total, pct, passed: pct >= 60 };
  }, [mcqTest, mcqSubmitted, mcqAnswers]);

  return (
    <div>
      {/* Exam format switcher + Oral exam CTA */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <div>
            <p className="section-label" style={{ marginBottom: 4 }}>
              {isUk ? 'Формат іспиту B1' : 'Формат экзамена B1'}
            </p>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {formatInfo.fullName} · {formatInfo.passThresholdText[uiLang]}
            </div>
          </div>

          <div className="lang-toggle" role="group" aria-label="Exam format">
            {FORMAT_LIST.map((fmt) => (
              <button
                key={fmt}
                type="button"
                className={examFormat === fmt ? 'active' : ''}
                onClick={() => {
                  setExamFormat(fmt);
                  setMcqTest(null);
                  setMcqSubmitted(false);
                  setHoerenTest(null);
                  setHoerenSubmitted(false);
                  setWritingTask(null);
                  setWritingReport(null);
                }}
              >
                {EXAM_FORMATS[fmt].label}
              </button>
            ))}
          </div>
        </div>

        {/* One-click Sprechen launch */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent)',
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--accent)' }}>
              🎙️ {isUk ? `Усний іспит ${formatInfo.label}: Sprechen (3 частини)` : `Устный экзамен ${formatInfo.label}: Sprechen (3 части)`}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {isUk
                ? 'Запусти реалістичну симуляцію усного іспиту в Gemini 4 Live із голосом екзаменатора'
                : 'Запусти реалистичную симуляцию устного экзамена в Gemini 4 Live с голосом экзаменатора'}
            </div>
          </div>
          <button
            type="button"
            className="pill-btn active"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}
            onClick={() => onStartOralExam(examFormat)}
          >
            <Mic size={15} />
            {isUk ? 'Почати Sprechen' : 'Начать Sprechen'}
          </button>
        </div>
      </div>

      {errorMsg && <div className="error-banner">{errorMsg}</div>}

      {/* Sub-navigation */}
      <div className="nav-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`nav-tab ${subTab === 'hoeren' ? 'active' : ''}`}
          onClick={() => setSubTab('hoeren')}
        >
          <Headphones size={15} />
          Hören
        </button>
        <button
          type="button"
          className={`nav-tab ${subTab === 'schreiben' ? 'active' : ''}`}
          onClick={() => setSubTab('schreiben')}
        >
          <FileEdit size={15} />
          Schreiben
        </button>
        <button
          type="button"
          className={`nav-tab ${subTab === 'lesen' ? 'active' : ''}`}
          onClick={() => setSubTab('lesen')}
        >
          <BookOpen size={15} />
          Lesen
        </button>
        <button
          type="button"
          className={`nav-tab ${subTab === 'sprachbausteine' ? 'active' : ''}`}
          onClick={() => setSubTab('sprachbausteine')}
        >
          <Sparkles size={15} />
          Sprachbausteine
        </button>
        <button
          type="button"
          className={`nav-tab ${subTab === 'fehler' ? 'active' : ''}`}
          onClick={() => setSubTab('fehler')}
        >
          <Dna size={15} />
          FehlerDNA ({dueFehler.length})
        </button>
      </div>

      {/* HÖREN TAB (2-Speaker Gemini 3.8 Flash TTS) */}
      {subTab === 'hoeren' && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <div>
              <p className="section-label" style={{ marginBottom: 4 }}>
                {formatInfo.label} · Hörverstehen (2 живі голоси)
              </p>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {isUk
                  ? 'Аудіодіалог двох носіїв (Gemini 3.8 Flash TTS) + 5 питань як на реальному іспиті B1'
                  : 'Аудиодиалог двух носителей (Gemini 3.8 Flash TTS) + 5 вопросов как на реальном экзамене B1'}
              </div>
            </div>
            <button
              type="button"
              className="pill-btn active"
              disabled={hoerenLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}
              onClick={() => void handleGenerateHoeren()}
            >
              {hoerenLoading ? <Loader2 size={15} className="spin-icon" /> : <Headphones size={15} />}
              {hoerenLoading
                ? isUk
                  ? 'Генеруємо діалог і аудіо...'
                  : 'Генерируем диалог и аудио...'
                : hoerenTest
                  ? isUk
                    ? 'Новий аудіотест'
                    : 'Новый аудиотест'
                  : isUk
                    ? 'Згенерувати аудіотест'
                    : 'Сгенерировать аудиотест'}
            </button>
          </div>

          {hoerenTest && (
            <>
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginBottom: 8,
                  }}
                >
                  <strong style={{ fontSize: 15.5 }}>{hoerenTest.title}</strong>
                  <span className="level-tag">
                    {hoerenTest.speakerAName} &amp; {hoerenTest.speakerBName}
                  </span>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-muted)' }}>
                  {hoerenTest.instructions}
                </p>

                {hoerenAudioLoading ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      fontSize: 13.5,
                      fontWeight: 600,
                    }}
                  >
                    <Loader2 size={16} className="spin-icon" />
                    {isUk
                      ? 'Озвучуємо діалог на 2 голоси (10–20 сек) — поки що прочитай питання нижче!'
                      : 'Озвучиваем диалог на 2 голоса (10–20 сек) — пока прочитай вопросы ниже!'}
                  </div>
                ) : hoerenAudioUrl ? (
                  <div>
                    <audio
                      key={hoerenAudioUrl}
                      controls
                      style={{ width: '100%', marginBottom: 8 }}
                      src={hoerenAudioUrl}
                      onLoadedMetadata={(e) => {
                        e.currentTarget.playbackRate = hoerenPlaybackRate;
                      }}
                      ref={(el) => {
                        if (el) el.playbackRate = hoerenPlaybackRate;
                      }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div className="lang-toggle">
                        {[0.85, 1, 1.15].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            className={hoerenPlaybackRate === rate ? 'active' : ''}
                            onClick={() => setHoerenPlaybackRate(rate)}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ height: 30, fontSize: 12.5 }}
                        onClick={() => setShowHoerenTranscript((v) => !v)}
                      >
                        {showHoerenTranscript
                          ? isUk
                            ? 'Сховати транскрипт'
                            : 'Скрыть транскрипт'
                          : isUk
                            ? 'Показати транскрипт'
                            : 'Показать транскрипт'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {hoerenAudioError && (
                      <div style={{ fontSize: 12, color: 'var(--amber)', marginBottom: 8 }}>
                        Gemini TTS: {hoerenAudioError}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="pill-btn active"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px' }}
                      onClick={() => void synthesizeAudioForTest(hoerenTest)}
                    >
                      <RefreshCw size={15} />
                      {isUk ? 'Повторити озвучку Gemini' : 'Повторить озвучку Gemini'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 32, fontSize: 12.5 }}
                      onClick={() =>
                        speakGermanText(hoerenTest.dialogue.map((d) => d.textDe).join(' '))
                      }
                    >
                      <Volume2 size={14} />
                      {isUk ? 'TTS пристрою' : 'TTS устройства'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 32, fontSize: 12.5 }}
                      onClick={() => setShowHoerenTranscript((v) => !v)}
                    >
                      {showHoerenTranscript
                        ? isUk
                          ? 'Сховати транскрипт'
                          : 'Скрыть транскрипт'
                        : isUk
                          ? 'Показати транскрипт'
                          : 'Показать транскрипт'}
                    </button>
                    </div>
                  </div>
                )}

                {showHoerenTranscript && (
                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                      display: 'grid',
                      gap: 6,
                      fontSize: 13.5,
                    }}
                  >
                    {hoerenTest.dialogue.map((turn, idx) => (
                      <div key={idx}>
                        <strong style={{ color: turn.speaker === 'A' ? 'var(--accent)' : 'var(--amber)' }}>
                          {turn.speakerName}:
                        </strong>{' '}
                        {turn.textDe}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: 12 }}>
                {hoerenTest.questions.map((q, qIdx) => {
                  const picked = hoerenAnswers[q.id];
                  const isCorrect = picked === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
                        {qIdx + 1}. {q.prompt}
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {q.options.map((opt, optIdx) => {
                          const selected = picked === optIdx;
                          let bg = 'var(--bg)';
                          let borderColor = 'var(--border)';
                          if (hoerenSubmitted) {
                            if (optIdx === q.correctIndex) {
                              bg = 'var(--accent-soft)';
                              borderColor = 'var(--accent)';
                            } else if (selected && !isCorrect) {
                              bg = 'var(--danger-soft)';
                              borderColor = 'var(--danger)';
                            }
                          } else if (selected) {
                            bg = 'var(--accent-soft)';
                            borderColor = 'var(--accent)';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={hoerenSubmitted}
                              onClick={() =>
                                setHoerenAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                              }
                              style={{
                                textAlign: 'left',
                                padding: '9px 12px',
                                borderRadius: 9,
                                border: `1.5px solid ${borderColor}`,
                                background: bg,
                                color: 'var(--text)',
                                cursor: hoerenSubmitted ? 'default' : 'pointer',
                                fontSize: 13.5,
                                fontWeight: selected ? 600 : 400,
                              }}
                            >
                              {String.fromCharCode(65 + optIdx)}) {opt}
                            </button>
                          );
                        })}
                      </div>
                      {hoerenSubmitted && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 12.5,
                            color: isCorrect ? 'var(--accent)' : 'var(--danger)',
                          }}
                        >
                          {isCorrect ? '✓ ' : '✗ '}
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!hoerenSubmitted ? (
                <button
                  type="button"
                  className="primary-cta"
                  style={{ marginTop: 16 }}
                  onClick={() => {
                    setHoerenSubmitted(true);
                    setShowHoerenTranscript(true);
                  }}
                >
                  <GraduationCap size={18} />
                  {isUk ? 'Перевірити відповіді' : 'Проверить ответы'}
                </button>
              ) : (
                hoerenScore && (
                  <div
                    style={{
                      marginTop: 16,
                      padding: 14,
                      borderRadius: 12,
                      background: hoerenScore.passed ? 'var(--accent-soft)' : 'var(--danger-soft)',
                      fontWeight: 700,
                      color: hoerenScore.passed ? 'var(--accent)' : 'var(--danger)',
                    }}
                  >
                    {isUk ? 'Результат' : 'Результат'}: {hoerenScore.correct} / {hoerenScore.total} (
                    {hoerenScore.pct}%) —{' '}
                    {hoerenScore.passed
                      ? isUk
                        ? 'Складено (≥60%)'
                        : 'Сдано (≥60%)'
                      : isUk
                        ? 'Потрібно ≥60%'
                        : 'Нужно ≥60%'}
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {/* SCHREIBEN TAB */}
      {subTab === 'schreiben' && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <div>
              <p className="section-label" style={{ marginBottom: 4 }}>
                {formatInfo.label} · Schreiben
              </p>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {isUk ? formatInfo.writingSpec.summaryUk : formatInfo.writingSpec.summaryRu}
              </div>
            </div>
            <button
              type="button"
              className="pill-btn active"
              disabled={writingLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}
              onClick={() => void handleGenerateWriting()}
            >
              {writingLoading ? <Loader2 size={15} className="spin-icon" /> : <RefreshCw size={15} />}
              {writingTask
                ? isUk
                  ? 'Нове завдання'
                  : 'Новое задание'
                : isUk
                  ? 'Згенерувати завдання'
                  : 'Сгенерировать задание'}
            </button>
          </div>

          {writingTask && (
            <>
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    marginBottom: 8,
                  }}
                >
                  <strong style={{ fontSize: 15 }}>{writingTask.title}</strong>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                    <span className="level-tag">{writingTask.register}</span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 700,
                        color: writingRemainingSec < 300 ? 'var(--danger)' : 'var(--accent)',
                      }}
                    >
                      <Clock size={14} />
                      {formatTimer(writingRemainingSec)}
                    </span>
                  </div>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 14 }}>{writingTask.situationDe}</p>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                  {isUk ? 'Обовʼязкові пункти (Leitpunkte):' : 'Обязательные пункты (Leitpunkte):'}
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                  {writingTask.bulletPointsDe.map((pt, i) => (
                    <li key={i} style={{ marginBottom: 3 }}>
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>

              <textarea
                className="text-input"
                rows={9}
                style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
                value={writingDraft}
                onChange={(e) => setWritingDraft(e.target.value)}
                disabled={writingGrading}
                placeholder={
                  isUk
                    ? 'Напиши лист німецькою без підказок (як на реальному іспиті)...'
                    : 'Напиши письмо по-немецки без подсказок (как на реальном экзамене)...'
                }
              />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginTop: 10,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    color: wordCount >= writingTask.minWords ? 'var(--accent)' : 'var(--amber)',
                    fontWeight: 600,
                  }}
                >
                  {isUk ? 'Слів' : 'Слов'}: {wordCount} / {writingTask.minWords}+
                </span>
                <button
                  type="button"
                  className="pill-btn active"
                  disabled={writingGrading || wordCount < 15}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 16px' }}
                  onClick={() => void handleGradeWriting()}
                >
                  {writingGrading ? <Loader2 size={15} className="spin-icon" /> : <Send size={15} />}
                  {writingGrading
                    ? isUk
                      ? 'Екзаменатор перевіряє...'
                      : 'Экзаменатор проверяет...'
                    : isUk
                      ? 'Здати на перевірку (Abgeben)'
                      : 'Сдать на проверку (Abgeben)'}
                </button>
              </div>
            </>
          )}

          {writingReport && (
            <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: 14,
                  borderRadius: 12,
                  background: writingReport.passed ? 'var(--accent-soft)' : 'var(--danger-soft)',
                  marginBottom: 14,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: writingReport.passed ? 'var(--accent)' : 'var(--danger)',
                    }}
                  >
                    {writingReport.passed
                      ? isUk
                        ? '✅ Іспит складено (Bestanden)'
                        : '✅ Экзамен сдан (Bestanden)'
                      : isUk
                        ? '❌ Поки не складено (Nicht bestanden)'
                        : '❌ Пока не сдан (Nicht bestanden)'}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 3 }}>
                    {writingReport.summary}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>
                    {writingReport.totalPoints} / {writingReport.maxPoints}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {writingReport.estimatedLevel} · {writingReport.wordCount}{' '}
                    {isUk ? 'слів' : 'слов'}
                  </div>
                </div>
              </div>

              {/* Official criteria breakdown */}
              <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
                {writingReport.criteria.map((c, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 700,
                        fontSize: 13.5,
                      }}
                    >
                      <span>{c.criterion}</span>
                      <span>
                        {c.grade} · {c.points}/{c.maxPoints}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
                      {c.comment}
                    </div>
                  </div>
                ))}
              </div>

              {/* Corrections (also auto-saved to FehlerDNA) */}
              {writingReport.corrections.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <p className="section-label">
                    {isUk
                      ? `Помилки (автоматично додано в FehlerDNA: ${writingReport.corrections.length})`
                      : `Ошибки (автоматически добавлено в FehlerDNA: ${writingReport.corrections.length})`}
                  </p>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {writingReport.corrections.map((c, i) => (
                      <div
                        key={i}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          fontSize: 13.5,
                        }}
                      >
                        <span className="level-tag" style={{ marginBottom: 4, display: 'inline-block' }}>
                          {c.category}
                        </span>
                        <div style={{ color: 'var(--danger)', textDecoration: 'line-through' }}>
                          {c.whatYouSaid}
                        </div>
                        <div style={{ color: 'var(--accent)', fontWeight: 700 }}>{c.betterGerman}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 12.5, marginTop: 2 }}>
                          {c.explanation}
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ marginTop: 6, height: 28, fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}
                          onClick={() =>
                            onOpenTutor({
                              topic: c.category || 'Deutsch B1 Schreiben Grammatik',
                              category: c.category,
                              wrongExample: c.whatYouSaid,
                              correctGerman: c.betterGerman,
                              explanation: c.explanation,
                            })
                          }
                        >
                          <GraduationCap size={14} />
                          {isUk ? 'Розібрати з репетитором' : 'Разобрать с репетитором'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Model B1 version */}
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                }}
              >
                <p className="section-label" style={{ marginBottom: 6 }}>
                  {isUk ? 'Еталонний варіант рівня B1' : 'Эталонный вариант уровня B1'}
                </p>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.55 }}>
                  {writingReport.improvedVersionDe}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* LESEN & SPRACHBAUSTEINE TABS */}
      {(subTab === 'lesen' || subTab === 'sprachbausteine') && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <div>
              <p className="section-label" style={{ marginBottom: 4 }}>
                {formatInfo.label} · {subTab === 'lesen' ? 'Leseverstehen' : 'Sprachbausteine'}
              </p>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {subTab === 'lesen'
                  ? isUk
                    ? formatInfo.lesenSpec.summaryUk
                    : formatInfo.lesenSpec.summaryRu
                  : isUk
                    ? formatInfo.sprachbausteineSpec.summaryUk
                    : formatInfo.sprachbausteineSpec.summaryRu}
              </div>
            </div>
            <button
              type="button"
              className="pill-btn active"
              disabled={mcqLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px' }}
              onClick={() => void handleGenerateMcq(subTab)}
            >
              {mcqLoading ? <Loader2 size={15} className="spin-icon" /> : <Play size={15} />}
              {mcqTest && mcqTest.skillType === subTab
                ? isUk
                  ? 'Новий тест'
                  : 'Новый тест'
                : isUk
                  ? 'Згенерувати тест'
                  : 'Сгенерировать тест'}
            </button>
          </div>

          {mcqTest && mcqTest.skillType === subTab && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  flexWrap: 'wrap',
                }}
              >
                <strong style={{ fontSize: 15.5 }}>{mcqTest.title}</strong>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontWeight: 700,
                    fontSize: 13,
                    color: mcqRemainingSec < 120 ? 'var(--danger)' : 'var(--accent)',
                  }}
                >
                  <Clock size={14} />
                  {formatTimer(mcqRemainingSec)}
                </span>
              </div>

              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
                {mcqTest.instructions}
              </p>

              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  whiteSpace: 'pre-wrap',
                  fontSize: 14.5,
                  lineHeight: 1.6,
                  marginBottom: 16,
                }}
              >
                {mcqTest.passageDe}
              </div>

              <div style={{ display: 'grid', gap: 12 }}>
                {mcqTest.questions.map((q, qIdx) => {
                  const picked = mcqAnswers[q.id];
                  const isCorrect = picked === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
                        {qIdx + 1}. {q.prompt}
                      </div>
                      <div style={{ display: 'grid', gap: 6 }}>
                        {q.options.map((opt, optIdx) => {
                          const selected = picked === optIdx;
                          let bg = 'var(--bg)';
                          let borderColor = 'var(--border)';
                          if (mcqSubmitted) {
                            if (optIdx === q.correctIndex) {
                              bg = 'var(--accent-soft)';
                              borderColor = 'var(--accent)';
                            } else if (selected && !isCorrect) {
                              bg = 'var(--danger-soft)';
                              borderColor = 'var(--danger)';
                            }
                          } else if (selected) {
                            bg = 'var(--accent-soft)';
                            borderColor = 'var(--accent)';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={mcqSubmitted}
                              onClick={() =>
                                setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                              }
                              style={{
                                textAlign: 'left',
                                padding: '9px 12px',
                                borderRadius: 9,
                                border: `1.5px solid ${borderColor}`,
                                background: bg,
                                color: 'var(--text)',
                                cursor: mcqSubmitted ? 'default' : 'pointer',
                                fontSize: 13.5,
                                fontWeight: selected ? 600 : 400,
                              }}
                            >
                              {String.fromCharCode(65 + optIdx)}) {opt}
                            </button>
                          );
                        })}
                      </div>
                      {mcqSubmitted && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 12.5,
                            color: isCorrect ? 'var(--accent)' : 'var(--danger)',
                          }}
                        >
                          {isCorrect ? '✓ ' : '✗ '}
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!mcqSubmitted ? (
                <button
                  type="button"
                  className="primary-cta"
                  style={{ marginTop: 16 }}
                  onClick={() => setMcqSubmitted(true)}
                >
                  <GraduationCap size={18} />
                  {isUk ? 'Перевірити відповіді' : 'Проверить ответы'}
                </button>
              ) : (
                mcqScore && (
                  <div
                    style={{
                      marginTop: 16,
                      padding: 14,
                      borderRadius: 12,
                      background: mcqScore.passed ? 'var(--accent-soft)' : 'var(--danger-soft)',
                      fontWeight: 700,
                      color: mcqScore.passed ? 'var(--accent)' : 'var(--danger)',
                    }}
                  >
                    {isUk ? 'Результат' : 'Результат'}: {mcqScore.correct} / {mcqScore.total} (
                    {mcqScore.pct}%) —{' '}
                    {mcqScore.passed
                      ? isUk
                        ? 'Складено (≥60%)'
                        : 'Сдано (≥60%)'
                      : isUk
                        ? 'Потрібно ≥60%'
                        : 'Нужно ≥60%'}
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {/* FEHLERDNA TAB */}
      {subTab === 'fehler' && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <div>
              <p className="section-label" style={{ marginBottom: 4 }}>
                FehlerDNA — {isUk ? 'памʼять твоїх помилок' : 'память твоих ошибок'}
              </p>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                {isUk
                  ? `Усього зафіксовано: ${fehlerEntries.length} · Потребують дрілу: ${dueFehler.length}`
                  : `Всего зафиксировано: ${fehlerEntries.length} · Требуют дрилла: ${dueFehler.length}`}
                {weakCategories.length > 0 &&
                  ` · ${isUk ? 'Слабкі зони' : 'Слабые зоны'}: ${weakCategories.join(', ')}`}
              </div>
            </div>

            {fehlerEntries.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="pill-btn active"
                  disabled={drillsLoading || dueFehler.length === 0}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px' }}
                  onClick={() => void handleGenerateFehlerDrills()}
                >
                  {drillsLoading ? <Loader2 size={15} className="spin-icon" /> : <Dna size={15} />}
                  {isUk ? 'Запустити FehlerDNA-дріл' : 'Запустить FehlerDNA-дрилл'}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() =>
                    onPracticeFehlerByVoice(
                      (dueFehler.length > 0 ? dueFehler : fehlerEntries).slice(0, 6),
                    )
                  }
                >
                  <Mic size={15} />
                  {isUk ? 'Відпрацювати голосом' : 'Отработать голосом'}
                </button>
              </div>
            )}
          </div>

          {/* Active generated drills */}
          {drills.length > 0 && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent)',
                marginBottom: 16,
              }}
            >
              <p className="section-label" style={{ color: 'var(--accent)', marginBottom: 10 }}>
                {isUk
                  ? 'Цільові речення на твої реальні помилки (2 чисті відповіді = помилка закрита)'
                  : 'Целевые предложения на твои реальные ошибки (2 чистых ответа = ошибка закрыта)'}
              </p>
              <div style={{ display: 'grid', gap: 10 }}>
                {drills.map((d) => {
                  const isChecked = Boolean(drillChecked[d.id]);
                  const userAns = drillInputs[d.id] || '';
                  const isOk = normalizeAnswer(userAns) === normalizeAnswer(d.expectedAnswerDe);
                  return (
                    <div
                      key={d.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <span className="level-tag">{d.category}</span>
                      <div style={{ fontSize: 15, fontWeight: 700, margin: '6px 0 4px' }}>
                        {d.sentenceWithBlankDe}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                        💡 {d.hintNative}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="text"
                          className="text-input"
                          style={{ flex: 1 }}
                          disabled={isChecked}
                          value={userAns}
                          onChange={(e) =>
                            setDrillInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder={isUk ? 'Впиши пропущене...' : 'Впиши пропущенное...'}
                        />
                        {!isChecked && (
                          <button
                            type="button"
                            className="pill-btn active"
                            onClick={() => handleCheckDrill(d)}
                          >
                            {isUk ? 'Перевірити' : 'Проверить'}
                          </button>
                        )}
                      </div>
                      {isChecked && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 13,
                            color: isOk ? 'var(--accent)' : 'var(--danger)',
                          }}
                        >
                          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                            {isOk ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                            {d.fullCorrectSentenceDe}
                          </div>
                          <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{d.explanation}</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick B1 Grammar Tutor topics */}
          <div
            style={{
              padding: 12,
              borderRadius: 12,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
          >
            <p className="section-label" style={{ marginBottom: 8 }}>
              🎓 {isUk ? 'Швидкий міні-урок з репетитором по темі B1' : 'Быстрый мини-урок с репетитором по теме B1'}
            </p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {B1_GRAMMAR_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  className="icon-btn"
                  style={{ height: 'auto', padding: '6px 10px', fontSize: 12.5 }}
                  onClick={() => onOpenTutor({ topic })}
                >
                  {topic}
                </button>
              ))}
            </div>
            <form
              style={{ display: 'flex', gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!customTutorTopic.trim()) return;
                onOpenTutor({ topic: customTutorTopic.trim() });
                setCustomTutorTopic('');
              }}
            >
              <input
                type="text"
                className="text-input"
                style={{ flex: 1 }}
                value={customTutorTopic}
                onChange={(e) => setCustomTutorTopic(e.target.value)}
                placeholder={
                  isUk
                    ? 'Або запитай будь-що: «коли ставити zu перед дієсловом?»...'
                    : 'Или спроси что угодно: «когда ставить zu перед глаголом?»...'
                }
              />
              <button
                type="submit"
                className="pill-btn active"
                disabled={!customTutorTopic.trim()}
                style={{ padding: '0 14px' }}
              >
                {isUk ? 'Урок' : 'Урок'}
              </button>
            </form>
          </div>

          {/* Fehler list */}
          {fehlerEntries.length === 0 ? (
            <div style={{ fontSize: 14, color: 'var(--text-muted)', display: 'flex', gap: 8, alignItems: 'center' }}>
              <AlertCircle size={16} />
              {isUk
                ? 'Поки помилок немає. Вони додаватимуться сюди автоматично після розбору голосових сесій та перевірки листів Schreiben!'
                : 'Пока ошибок нет. Они будут добавляться сюда автоматически после разбора голосовых сессий и проверки писем Schreiben!'}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {fehlerEntries.map((f) => (
                <div
                  key={f.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    opacity: f.mastered ? 0.65 : 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    alignItems: 'flex-start',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className="level-tag">{f.category}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        ×{f.count} · {isUk ? 'чисто' : 'чисто'}: {f.consecutiveClean}/2
                      </span>
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--danger)', textDecoration: 'line-through' }}>
                      {f.wrongExample}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>
                      {f.correctGerman}
                    </div>
                    {f.explanation && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        {f.explanation}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ color: 'var(--accent)', fontWeight: 600 }}
                      onClick={() =>
                        onOpenTutor({
                          topic: f.category || 'Deutsch B1 Grammatik',
                          category: f.category,
                          wrongExample: f.wrongExample,
                          correctGerman: f.correctGerman,
                          explanation: f.explanation,
                        })
                      }
                      title={isUk ? 'Розібрати з репетитором' : 'Разобрать с репетитором'}
                    >
                      <GraduationCap size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onFehlerChange(toggleFehlerMastered(f.id))}
                      title={isUk ? 'Позначити закритою' : 'Отметить закрытой'}
                    >
                      <CheckCircle2 size={15} color={f.mastered ? 'var(--accent)' : undefined} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onFehlerChange(deleteFehlerEntry(f.id))}
                      aria-label={dict.deleteBtn}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`.spin-icon { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
