import { useEffect, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  History,
  Mic,
  Play,
  Settings,
  Sparkles,
  Trash2,
  Languages,
  Headphones,
  Loader2,
} from 'lucide-react';
import type { ArticleNoun } from '../shared/articles.ts';
import { EXAM_FORMATS } from '../shared/b1Exams.ts';
import { BUILTIN_SCENARIOS, VOICE_OPTIONS } from '../shared/scenarios.ts';
import type {
  CefrLevel,
  CoachMode,
  ExamFormat,
  FehlerEntry,
  SavedSession,
  TranscriptEntry,
  TutorLessonContext,
  UiLang,
} from '../shared/types.ts';
import {
  deleteSessionApi,
  fetchHealth,
  fetchSessions,
  requestSessionReview,
  saveRawSessionApi,
  type HealthResponse,
} from './lib/api.ts';
import {
  getStoredUiLang,
  getStoredVoice,
  setStoredUiLang,
  setStoredVoice,
} from './lib/standalone.ts';
import { t } from './lib/i18n.ts';
import {
  listPersonalVocab,
  mergeVocabFromSession,
  syncVocabFromSessions,
  type PersonalVocabEntry,
} from './lib/vocabStore.ts';
import {
  listDueFehler,
  listFehlerEntries,
  mergeFehlerFromCorrections,
  syncFehlerFromSessions,
} from './lib/fehlerStore.ts';
import { ArticleTrainerView } from './components/ArticleTrainerView.tsx';
import { ExamCenterView } from './components/ExamCenterView.tsx';
import { GrammarTutorModal } from './components/GrammarTutorModal.tsx';
import { LiveSessionView } from './components/LiveSessionView.tsx';
import { ReportView } from './components/ReportView.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { VocabBookView, type VocabPracticeStyle } from './components/VocabBookView.tsx';

type Screen = 'home' | 'live' | 'analyzing' | 'report';
type HomeTab = 'practice' | 'exam' | 'articles' | 'vocab' | 'history';

const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];

export default function App() {
  const [uiLang, setUiLang] = useState<UiLang>(getStoredUiLang());
  const [screen, setScreen] = useState<Screen>('home');
  const [homeTab, setHomeTab] = useState<HomeTab>('practice');
  const [mode, setMode] = useState<CoachMode>('bilingual');
  const [level, setLevel] = useState<CefrLevel>('A2');
  const [voiceName, setVoiceName] = useState<string>(getStoredVoice());
  const [scenarioId, setScenarioId] = useState<string>('free');
  const [customTopic, setCustomTopic] = useState<string>('');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [vocabEntries, setVocabEntries] = useState<PersonalVocabEntry[]>(listPersonalVocab());
  const [fehlerEntries, setFehlerEntries] = useState<FehlerEntry[]>(listFehlerEntries());
  const [activeReportSession, setActiveReportSession] = useState<SavedSession | null>(null);
  const [resumeSession, setResumeSession] = useState<SavedSession | null>(null);
  const [liveSessionKey, setLiveSessionKey] = useState(0);
  const [handoffSummary, setHandoffSummary] = useState<string | undefined>(undefined);
  const [initialEchoDrill, setInitialEchoDrill] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tutorContext, setTutorContext] = useState<TutorLessonContext | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const dict = t(uiLang);
  const selectedScenario =
    BUILTIN_SCENARIOS.find((s) => s.id === scenarioId) || BUILTIN_SCENARIOS[0];

  const refreshHealthAndSessions = async () => {
    const [h, list] = await Promise.all([fetchHealth(), fetchSessions()]);
    setHealth(h);
    setSessions(list);
    setVocabEntries(syncVocabFromSessions(list));
    setFehlerEntries(syncFehlerFromSessions(list));
  };

  useEffect(() => {
    void refreshHealthAndSessions();
  }, []);

  const handleLangChange = (nextLang: UiLang) => {
    setUiLang(nextLang);
    setStoredUiLang(nextLang);
  };

  const handleVoiceChange = (nextVoice: string) => {
    setVoiceName(nextVoice);
    setStoredVoice(nextVoice);
  };

  const handleStartLive = () => {
    setReviewError(null);
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    setLiveSessionKey((k) => k + 1);
    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setScreen('live');
  };

  const handleContinueSavedSession = (target: SavedSession) => {
    setReviewError(null);
    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setMode(target.mode);
    setLevel(target.level);
    if (target.voiceName) setVoiceName(target.voiceName);
    setScenarioId(target.scenarioId);
    setCustomTopic(target.customTopic || '');
    setResumeSession(target);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    setLiveSessionKey((k) => k + 1);
    setScreen('live');
  };

  const handleCompressAndContinue = async (params: {
    mode: CoachMode;
    echoDrill: boolean;
    durationSeconds: number;
    transcript: TranscriptEntry[];
    summary: string;
  }) => {
    const draft = buildSessionDraft({
      mode: params.mode,
      durationSeconds: params.durationSeconds,
      transcript: params.transcript,
    });
    await saveRawSessionApi(draft);
    setSessions((prev) => [draft, ...prev.filter((s) => s.id !== draft.id)]);

    setMode(params.mode);
    setResumeSession(null);
    setHandoffSummary(params.summary);
    setInitialEchoDrill(params.echoDrill);
    setLiveSessionKey((k) => k + 1);
  };

  const buildSessionDraft = (params: {
    mode: CoachMode;
    durationSeconds: number;
    transcript: TranscriptEntry[];
  }): SavedSession => ({
    id: resumeSession?.id || `session_${Date.now()}`,
    createdAt: resumeSession?.createdAt || new Date().toISOString(),
    uiLang,
    level,
    mode: params.mode,
    voiceName,
    scenarioId: selectedScenario.id,
    scenarioTitle:
      selectedScenario.id === 'custom' && customTopic.trim()
        ? customTopic.trim()
        : selectedScenario.title[uiLang],
    customTopic: customTopic.trim() || undefined,
    durationSeconds: params.durationSeconds,
    transcript: params.transcript,
  });

  const handleAnalyzeExistingSession = async (target: SavedSession) => {
    setScreen('analyzing');
    setReviewError(null);
    try {
      const { session } = await requestSessionReview({
        sessionId: target.id,
        createdAt: target.createdAt,
        uiLang,
        level: target.level,
        mode: target.mode,
        voiceName: target.voiceName,
        scenarioId: target.scenarioId,
        scenarioTitle: target.scenarioTitle,
        customTopic: target.customTopic,
        durationSeconds: target.durationSeconds,
        transcript: target.transcript,
      });
      setActiveReportSession(session);
      setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
      if (session.report?.vocabulary?.length) {
        setVocabEntries(mergeVocabFromSession(session.report.vocabulary, session.scenarioTitle));
      }
      if (session.report?.corrections?.length) {
        setFehlerEntries(mergeFehlerFromCorrections(session.report.corrections, session.scenarioTitle));
      }
      setScreen('report');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analysis failed';
      setReviewError(
        msg === 'NO_API_KEY'
          ? dict.noApiKeyError
          : `${msg}. ${dict.savedWithoutReviewHint}`,
      );
      setHomeTab('history');
      setScreen('home');
    }
  };

  const handleFinishForReview = async (params: {
    mode: CoachMode;
    durationSeconds: number;
    transcript: TranscriptEntry[];
  }) => {
    const draft = buildSessionDraft(params);
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    // Save immediately BEFORE calling Gemini so the conversation is never lost
    await saveRawSessionApi(draft);
    setSessions((prev) => [draft, ...prev.filter((s) => s.id !== draft.id)]);
    await handleAnalyzeExistingSession(draft);
  };

  const handleCancelLive = async (params?: {
    mode: CoachMode;
    durationSeconds: number;
    transcript: TranscriptEntry[];
  }) => {
    if (params && params.transcript.length > 0) {
      const draft = buildSessionDraft(params);
      await saveRawSessionApi(draft);
      setSessions((prev) => [draft, ...prev.filter((s) => s.id !== draft.id)]);
    }
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    setScreen('home');
  };

  const handleDeleteSession = async (id: string) => {
    await deleteSessionApi(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handlePracticeVocabByVoice = (
    words: PersonalVocabEntry[],
    style: VocabPracticeStyle = 'dialogue',
  ) => {
    const listStr = words.map((w) => w.german).join('; ');
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(style === 'echo');
    setLiveSessionKey((k) => k + 1);
    setScenarioId('custom');

    if (style === 'echo') {
      setCustomTopic(
        uiLang === 'uk'
          ? `Ехо-закріплення моїх фраз і слів: ${listStr}. Відпрацьовуємо по одній фразі за раз: повторюй за мною чистий німецький еталон і не переходь до наступної, поки я не скажу «далі».`
          : `Эхо-закрепление моих фраз и слов: ${listStr}. Отрабатываем по одной фразе за раз: повторяй за мной чистый немецкий эталон и не переходи к следующей, пока я не скажу «дальше».`,
      );
    } else if (style === 'story') {
      setCustomTopic(
        uiLang === 'uk'
          ? `Міні-історія з моїми словами й фразами: ${listStr}. Склади коротку живу історію (3–4 речення) з цими фразами, а потім розбирай її зі мною по частинах, не поспішаючи.`
          : `Мини-история с моими словами и фразами: ${listStr}. Составь короткую живую историю (3–4 предложения) с этими фразами, а потом разбирай её со мной по частям, не торопясь.`,
      );
    } else {
      setCustomTopic(
        uiLang === 'uk'
          ? `Живий діалог із моїми словами й фразами: ${listStr}. Проси мене використовувати ці фрази в реченнях, не поспішай і мʼяко виправляй.`
          : `Живой диалог с моими словами и фразами: ${listStr}. Проси меня использовать эти фразы в предложениях, не торопись и мягко исправляй.`,
      );
    }

    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setScreen('live');
  };

  const handleStartOralExam = (format: ExamFormat) => {
    const targetScenarioId = EXAM_FORMATS[format].sprechenScenarioId;
    setReviewError(null);
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    setLevel('B1');
    setScenarioId(targetScenarioId);
    setCustomTopic('');
    setLiveSessionKey((k) => k + 1);
    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setScreen('live');
  };

  const handlePracticeFehlerByVoice = (entries: FehlerEntry[]) => {
    const summaryList = entries
      .map((f) => `[${f.category}] "${f.wrongExample}" -> "${f.correctGerman}"`)
      .join('; ');
    setReviewError(null);
    setResumeSession(null);
    setHandoffSummary(undefined);
    setInitialEchoDrill(false);
    setLevel('B1');
    setScenarioId('custom');
    setCustomTopic(
      uiLang === 'uk'
        ? `FehlerDNA голосовий дріл на мої реальні помилки: ${summaryList}. Створюй нові живі німецькі ситуації та речення, де я маю правильно вжити ці конструкції, без підказок наперед — виправляй мʼяко і давай ще один схожий приклад.`
        : `FehlerDNA голосовой дрилл на мои реальные ошибки: ${summaryList}. Создавай новые живые немецкие ситуации и предложения, где я должен правильно употребить эти конструкции, без подсказок заранее — исправляй мягко и давай ещё один похожий пример.`,
    );
    setLiveSessionKey((k) => k + 1);
    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setScreen('live');
  };

  const handlePracticeArticlesByVoice = (nouns: ArticleNoun[]) => {
    const listStr = nouns.map((n) => `${n.article} ${n.noun}`).join(', ');
    setResumeSession(null);
    setScenarioId('custom');
    setCustomTopic(
      uiLang === 'uk'
        ? `Голосове тренування артиклів der/die/das на словах: ${listStr}. Називай іменник без артикля або давай коротке речення з пропуском, а я буду відповідати з правильним артиклем.`
        : `Голосовая тренировка артиклей der/die/das на словах: ${listStr}. Называй существительное без артикля или давай короткое предложение с пропуском, а я буду отвечать с правильным артиклем.`,
    );
    if (health && !health.hasApiKey) {
      setShowSettings(true);
      return;
    }
    setScreen('live');
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand" onClick={() => screen !== 'live' && setScreen('home')}>
            <div className="brand-badge">DE</div>
            <h1 className="brand-title">{dict.appName}</h1>
          </div>

          <div className="top-actions">
            <div className="lang-toggle" role="group" aria-label="Language">
              <button
                type="button"
                className={uiLang === 'uk' ? 'active' : ''}
                onClick={() => handleLangChange('uk')}
              >
                UA
              </button>
              <button
                type="button"
                className={uiLang === 'ru' ? 'active' : ''}
                onClick={() => handleLangChange('ru')}
              >
                RU
              </button>
            </div>

            <button
              type="button"
              className={`icon-btn ${health && !health.hasApiKey ? 'warn' : ''}`}
              onClick={() => setShowSettings(true)}
              aria-label={dict.settings}
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {screen === 'home' && (
          <>
            {health && !health.hasApiKey && (
              <div className="alert-banner">
                <span>{dict.apiKeyMissing}</span>
                <button
                  type="button"
                  className="pill-btn active"
                  style={{ padding: '6px 12px', fontSize: 12.5 }}
                  onClick={() => setShowSettings(true)}
                >
                  {dict.settings}
                </button>
              </div>
            )}

            {reviewError && <div className="error-banner">{reviewError}</div>}

            <div className="nav-tabs">
              <button
                type="button"
                className={`nav-tab ${homeTab === 'practice' ? 'active' : ''}`}
                onClick={() => setHomeTab('practice')}
              >
                <Mic size={15} />
                {dict.navPractice}
              </button>
              <button
                type="button"
                className={`nav-tab ${homeTab === 'exam' ? 'active' : ''}`}
                onClick={() => setHomeTab('exam')}
              >
                <GraduationCap size={15} />
                {dict.navExam}
                {listDueFehler(fehlerEntries).length > 0
                  ? ` (${listDueFehler(fehlerEntries).length})`
                  : ''}
              </button>
              <button
                type="button"
                className={`nav-tab ${homeTab === 'articles' ? 'active' : ''}`}
                onClick={() => setHomeTab('articles')}
              >
                <Sparkles size={15} />
                {dict.navArticles}
              </button>
              <button
                type="button"
                className={`nav-tab ${homeTab === 'vocab' ? 'active' : ''}`}
                onClick={() => setHomeTab('vocab')}
              >
                <BookOpen size={15} />
                {dict.navVocab} ({vocabEntries.length})
              </button>
              <button
                type="button"
                className={`nav-tab ${homeTab === 'history' ? 'active' : ''}`}
                onClick={() => setHomeTab('history')}
              >
                <History size={15} />
                {dict.navHistory} ({sessions.length})
              </button>
            </div>

            {homeTab === 'exam' ? (
              <ExamCenterView
                uiLang={uiLang}
                fehlerEntries={fehlerEntries}
                onFehlerChange={setFehlerEntries}
                onStartOralExam={handleStartOralExam}
                onPracticeFehlerByVoice={handlePracticeFehlerByVoice}
                onOpenTutor={(ctx) => setTutorContext(ctx)}
                onMissingApiKey={() => setShowSettings(true)}
              />
            ) : homeTab === 'articles' ? (
              <ArticleTrainerView
                uiLang={uiLang}
                vocabEntries={vocabEntries}
                onPracticeArticlesByVoice={handlePracticeArticlesByVoice}
              />
            ) : homeTab === 'vocab' ? (
              <VocabBookView
                uiLang={uiLang}
                entries={vocabEntries}
                onEntriesChange={setVocabEntries}
                onPracticeWordsByVoice={handlePracticeVocabByVoice}
              />
            ) : homeTab === 'practice' ? (
              <>
                <div className="card">
                  <p className="section-label">{dict.modeTitle}</p>
                  <div className="mode-grid">
                    <button
                      type="button"
                      className={`mode-card ${mode === 'bilingual' ? 'active' : ''}`}
                      onClick={() => setMode('bilingual')}
                    >
                      <div className="mode-card-title">
                        <Languages size={17} />
                        {dict.modeBilingual}
                      </div>
                      <p className="mode-card-desc">{dict.modeBilingualDesc}</p>
                    </button>

                    <button
                      type="button"
                      className={`mode-card ${mode === 'immersion' ? 'active' : ''}`}
                      onClick={() => setMode('immersion')}
                    >
                      <div className="mode-card-title">
                        <Headphones size={17} />
                        {dict.modeImmersion}
                      </div>
                      <p className="mode-card-desc">{dict.modeImmersionDesc}</p>
                    </button>
                  </div>

                  <div className="controls-row">
                    <div>
                      <p className="section-label">{dict.levelTitle}</p>
                      <div className="pill-group">
                        {LEVELS.map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            className={`pill-btn ${level === lvl ? 'active' : ''}`}
                            onClick={() => setLevel(lvl)}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="section-label">{dict.voiceTitle}</p>
                      <select
                        className="select-input"
                        value={voiceName}
                        onChange={(e) => handleVoiceChange(e.target.value)}
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {uiLang === 'uk' ? v.toneUk : v.toneRu}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <p className="section-label">{dict.scenarioTitle}</p>
                  <div className="scenario-grid">
                    {BUILTIN_SCENARIOS.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        className={`scenario-card ${scenarioId === sc.id ? 'active' : ''}`}
                        onClick={() => setScenarioId(sc.id)}
                      >
                        <div className="scenario-head">
                          <span className="scenario-title">
                            <span>{sc.icon}</span>
                            {sc.title[uiLang]}
                          </span>
                          <span className="level-tag">{sc.suggestedLevel}</span>
                        </div>
                        <p className="scenario-desc">{sc.subtitle[uiLang]}</p>
                      </button>
                    ))}
                  </div>

                  {scenarioId === 'custom' && (
                    <div style={{ marginTop: 12 }}>
                      <input
                        type="text"
                        className="text-input"
                        value={customTopic}
                        onChange={(e) => setCustomTopic(e.target.value)}
                        placeholder={dict.customTopicPlaceholder}
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="primary-cta"
                  onClick={handleStartLive}
                >
                  <Mic size={20} />
                  {dict.startVoiceBtn}
                </button>
                <p className="cta-hint">{dict.startVoiceHint}</p>
              </>
            ) : (
              <div className="card">
                <p className="section-label">{dict.historyTitle}</p>
                {sessions.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{dict.historyEmpty}</p>
                ) : (
                  sessions.map((s) => (
                    <div key={s.id} className="history-item">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{s.scenarioTitle}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {new Date(s.createdAt).toLocaleDateString()} · {s.level} ·{' '}
                          {s.mode === 'immersion' ? dict.modeImmersion : dict.modeBilingual} ·{' '}
                          {Math.max(1, Math.round(s.durationSeconds / 60))} {dict.minutesShort}
                          {s.report ? ` · ${Math.round(s.report.overallScore)}/100` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ color: 'var(--accent)', fontWeight: 600 }}
                          onClick={() => handleContinueSavedSession(s)}
                        >
                          <Play size={14} />
                          {dict.continueSessionBtn}
                        </button>
                        {s.report ? (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => {
                              setActiveReportSession(s);
                              setScreen('report');
                            }}
                          >
                            {dict.openReport}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => {
                                setActiveReportSession(s);
                                setScreen('report');
                              }}
                            >
                              {dict.openTranscript}
                            </button>
                            <button
                              type="button"
                              className="pill-btn active"
                              style={{ padding: '6px 11px', fontSize: 12.5 }}
                              onClick={() => void handleAnalyzeExistingSession(s)}
                            >
                              {dict.analyzeSessionBtn}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => void handleDeleteSession(s.id)}
                          aria-label={dict.deleteBtn}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}

        {screen === 'live' && (
          <LiveSessionView
            key={liveSessionKey}
            uiLang={uiLang}
            level={level}
            initialMode={mode}
            initialEchoDrill={initialEchoDrill}
            voiceName={voiceName}
            scenario={selectedScenario}
            customTopic={customTopic}
            initialTranscript={resumeSession?.transcript}
            initialElapsedSeconds={resumeSession?.durationSeconds || 0}
            handoffSummary={handoffSummary}
            onVocabSaved={setVocabEntries}
            onCompressAndContinue={(p) => void handleCompressAndContinue(p)}
            onFinishForReview={handleFinishForReview}
            onCancel={(params) => void handleCancelLive(params)}
          />
        )}

        {screen === 'analyzing' && (
          <div className="card" style={{ textAlign: 'center', padding: '48px 20px' }}>
            <Loader2
              size={36}
              style={{ color: 'var(--accent)', animation: 'spin 1s linear infinite', marginBottom: 12 }}
            />
            <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>{dict.analyzingTitle}</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
              {dict.analyzingSub}
            </p>
            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {screen === 'report' && activeReportSession && (
          <ReportView
            uiLang={uiLang}
            session={activeReportSession}
            onBack={() => setScreen('home')}
            onAnalyze={(s) => void handleAnalyzeExistingSession(s)}
            onOpenTutor={(ctx) => setTutorContext(ctx)}
          />
        )}
      </main>

      {tutorContext && (
        <GrammarTutorModal
          uiLang={uiLang}
          context={tutorContext}
          onClose={() => setTutorContext(null)}
          onMissingApiKey={() => setShowSettings(true)}
        />
      )}

      {showSettings && (
        <SettingsModal
          uiLang={uiLang}
          onChangeUiLang={handleLangChange}
          onClose={() => setShowSettings(false)}
          onSaved={() => void refreshHealthAndSessions()}
        />
      )}
    </div>
  );
}
