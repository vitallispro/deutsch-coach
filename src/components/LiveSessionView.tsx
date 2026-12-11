import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  PhoneOff,
  RefreshCw,
  Repeat,
  Send,
  Volume2,
  Sparkles,
  LogOut,
} from 'lucide-react';
import type {
  CefrLevel,
  CoachMode,
  Scenario,
  TranscriptEntry,
  UiLang,
} from '../../shared/types.ts';
import { buildCoachSystemInstruction, buildKickoffMessage } from '../../shared/prompts.ts';
import { requestContextHandoffSummary } from '../lib/api.ts';
import { GeminiLiveCoachClient, type LiveConnectionState } from '../lib/geminiLive.ts';
import { t } from '../lib/i18n.ts';
import { saveVocabCardFromLive, type PersonalVocabEntry } from '../lib/vocabStore.ts';

interface LiveSessionViewProps {
  uiLang: UiLang;
  level: CefrLevel;
  initialMode: CoachMode;
  initialEchoDrill?: boolean;
  voiceName: string;
  scenario: Scenario;
  customTopic?: string;
  initialTranscript?: TranscriptEntry[];
  initialElapsedSeconds?: number;
  handoffSummary?: string;
  onVocabSaved?: (next: PersonalVocabEntry[]) => void;
  onCompressAndContinue?: (params: {
    mode: CoachMode;
    echoDrill: boolean;
    durationSeconds: number;
    transcript: TranscriptEntry[];
    summary: string;
  }) => void;
  onFinishForReview: (params: {
    mode: CoachMode;
    durationSeconds: number;
    transcript: TranscriptEntry[];
  }) => void;
  onCancel: (params?: {
    mode: CoachMode;
    durationSeconds: number;
    transcript: TranscriptEntry[];
  }) => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LiveSessionView({
  uiLang,
  level,
  initialMode,
  initialEchoDrill = false,
  voiceName,
  scenario,
  customTopic,
  initialTranscript,
  initialElapsedSeconds = 0,
  handoffSummary,
  onVocabSaved,
  onCompressAndContinue,
  onFinishForReview,
  onCancel,
}: LiveSessionViewProps) {
  const dict = t(uiLang);
  const [mode, setMode] = useState<CoachMode>(initialMode);
  const [echoDrill, setEchoDrill] = useState(initialEchoDrill);
  const [paused, setPaused] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [tokenCount, setTokenCount] = useState(0);
  const [connState, setConnState] = useState<LiveConnectionState>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [coachSpeaking, setCoachSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(initialElapsedSeconds);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(initialTranscript ?? []);
  const [textInput, setTextInput] = useState('');

  const clientRef = useRef<GeminiLiveCoachClient | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const elapsedRef = useRef<number>(initialElapsedSeconds);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  useEffect(() => {
    if (paused) return;
    const interval = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [paused]);

  useEffect(() => {
    const client = new GeminiLiveCoachClient({
      onStateChange: (state, msg) => {
        setConnState(state);
        if (state === 'error') {
          setErrorMsg(msg === 'NO_API_KEY' ? dict.noApiKeyError : msg || dict.statusError);
        } else if (state === 'connected') {
          setErrorMsg(null);
        }
      },
      onCoachSpeaking: (speaking) => setCoachSpeaking(speaking),
      onMicLevel: (lvl) => setMicLevel(lvl),
      onUsageUpdate: (tokens) => setTokenCount(tokens),
      onSaveVocabCard: (card) => {
        const sourceScenario =
          scenario.id === 'custom' && customTopic?.trim()
            ? customTopic.trim()
            : scenario.title[uiLang];
        const { entries, alreadyExisted } = saveVocabCardFromLive({
          german: card.german,
          translation: card.translation,
          example: card.example,
          kind: card.kind,
          sourceScenario,
        });
        onVocabSaved?.(entries);
        setSavedToast(`${dict.savedCardToast}: «${card.german}»`);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setSavedToast(null);
          toastTimerRef.current = null;
        }, 4500);
        return { saved: true, alreadyExisted };
      },
      onTranscriptDelta: (speaker, delta) => {
        if (!delta.trim()) return;
        setTranscript((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.speaker === speaker && Date.now() - last.timestamp < 9000) {
            const needsSpace =
              !last.text.endsWith(' ') && !delta.startsWith(' ') && !/^[,.;:!?]/.test(delta);
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                text: `${last.text}${needsSpace ? ' ' : ''}${delta}`,
                timestamp: Date.now(),
              },
            ];
          }
          return [
            ...prev,
            {
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              speaker,
              text: delta.trimStart(),
              timestamp: Date.now(),
            },
          ];
        });
      },
    });

    clientRef.current = client;

    const systemInstruction = buildCoachSystemInstruction({
      uiLang,
      level,
      mode: initialMode,
      scenario,
      customTopic,
      echoDrill: initialEchoDrill,
      handoffSummary,
    });

    const isContinuingFromHistory = Boolean(initialTranscript && initialTranscript.length > 0);
    const isHandoffSession = Boolean(handoffSummary?.trim());

    void client
      .connect({
        systemInstruction,
        voiceName,
        uiLang,
        startWithMic: true,
        notificationTitle: dict.bgNotifTitle,
        notificationText: dict.bgNotifText,
        initialTranscript: initialTranscript?.map((e) => ({
          speaker: e.speaker,
          text: e.text,
        })),
      })
      .then(() => {
        if (isHandoffSession) {
          client.sendText(
            uiLang === 'uk'
              ? 'Ми щойно стиснули попередній діалог у коротке резюме і перейшли в новий чистий діалог. Коротко (1 речення) підтвердь це і одразу продовжуй з того місця, на якому ми зупинилися.'
              : 'Мы только что сжали предыдущий диалог в короткое резюме и перешли в новый чистый диалог. Коротко (1 предложение) подтверди это и сразу продолжай с того места, на котором мы остановились.',
            false,
          );
        } else if (isContinuingFromHistory) {
          client.sendText(
            uiLang === 'uk'
              ? 'Ми щойно повернулися до нашої попередньої сесії. Коротко (1 речення) привітай мене і нагадай, на чому ми зупинилися, щоб продовжити.'
              : 'Мы только что вернулись к нашей предыдущей сессии. Коротко (1 предложение) поприветствуй меня и напомни, на чём мы остановились, чтобы продолжить.',
            false,
          );
        } else {
          const kickoff = buildKickoffMessage({
            uiLang,
            mode: initialMode,
            scenario,
            customTopic,
          });
          client.sendText(kickoff, false);
        }
      })
      .catch(() => {
        // handled via onStateChange('error')
      });

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      void client.disconnect();
      clientRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushInstructionUpdate = (nextMode: CoachMode, nextEchoDrill: boolean) => {
    const updatedInstruction = buildCoachSystemInstruction({
      uiLang,
      level,
      mode: nextMode,
      scenario,
      customTopic,
      echoDrill: nextEchoDrill,
      handoffSummary,
    });
    clientRef.current?.updateSystemInstruction(updatedInstruction);
  };

  const handleCompressAndContinue = async () => {
    if (compressing || transcript.length === 0 || !onCompressAndContinue) return;
    setCompressing(true);
    setErrorMsg(null);
    try {
      await clientRef.current?.disconnect();
      const scenarioTitle =
        scenario.id === 'custom' && customTopic?.trim()
          ? customTopic.trim()
          : scenario.title[uiLang];
      const summary = await requestContextHandoffSummary({
        uiLang,
        level,
        scenarioTitle,
        transcript,
      });
      onCompressAndContinue({
        mode,
        echoDrill,
        durationSeconds: Math.max(1, elapsedRef.current),
        transcript,
        summary,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to compress context.';
      setErrorMsg(msg === 'NO_API_KEY' ? dict.noApiKeyError : msg);
      setCompressing(false);
    }
  };

  const handleSwitchMode = (nextMode: CoachMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    pushInstructionUpdate(nextMode, echoDrill);
  };

  const handleToggleEchoDrill = () => {
    const nextEcho = !echoDrill;
    setEchoDrill(nextEcho);
    pushInstructionUpdate(mode, nextEcho);
    if (!paused) {
      clientRef.current?.sendText(
        nextEcho
          ? '[MODE UPDATE: ECHO DRILL ON. From this exact moment, ONLY drill the current German phrase. Strictly catch any missing or skipped words on audio — never auto-complete or say Perfekt if words are missing. If every word is correct, ONLY echo the clean German phrase once and wait. Do NOT ask new questions or move to the next sentence until I say "далі" or "weiter". Confirm in 3 words max.]'
          : '[MODE UPDATE: ECHO DRILL OFF. You may now resume normal conversation coaching.]',
        false,
      );
    }
  };

  const handleTogglePause = async () => {
    if (!paused) {
      setPaused(true);
      setCoachSpeaking(false);
      await clientRef.current?.pause();
    } else {
      setPaused(false);
      setMuted(false);
      try {
        await clientRef.current?.resume(true);
        clientRef.current?.sendText(
          uiLang === 'uk'
            ? 'Я повернувся з паузи. Продовжуємо з того самого місця, на якому зупинилися.'
            : 'Я вернулся с паузы. Продолжаем с того же места, на котором остановились.',
          false,
        );
      } catch {
        // error handled by client callback
      }
    }
  };

  const handleToggleMute = () => {
    if (paused) return;
    const nextMuted = !muted;
    setMuted(nextMuted);
    clientRef.current?.setMicMuted(nextMuted);
  };

  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    setTextInput('');
    setTranscript((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, speaker: 'user', text: cleaned, timestamp: Date.now() },
    ]);
    clientRef.current?.sendText(cleaned, true);
  };

  const handleQuickPrompt = (promptText: string) => {
    setTranscript((prev) => [
      ...prev,
      { id: `q_${Date.now()}`, speaker: 'user', text: promptText, timestamp: Date.now() },
    ]);
    clientRef.current?.sendText(promptText, true);
  };

  const handleFinish = async () => {
    await clientRef.current?.disconnect();
    const durationSeconds = Math.max(1, elapsedRef.current);
    onFinishForReview({ mode, durationSeconds, transcript });
  };

  const handleExitWithoutReview = async () => {
    await clientRef.current?.disconnect();
    const durationSeconds = Math.max(1, elapsedRef.current);
    if (transcript.length > 0) {
      onCancel({ mode, durationSeconds, transcript });
    } else {
      onCancel();
    }
  };

  const statusText =
    connState === 'connecting'
      ? dict.statusConnecting
      : connState === 'connected'
        ? dict.statusConnected
        : connState === 'reconnecting'
          ? dict.statusReconnecting
          : connState === 'paused'
            ? dict.statusPaused
            : connState === 'error'
              ? dict.statusError
              : dict.statusClosed;

  const orbScale = paused || muted ? 1 : coachSpeaking ? 1.06 : 1 + micLevel * 0.14;
  const shouldSuggestHandoff =
    Boolean(onCompressAndContinue) &&
    !compressing &&
    (tokenCount >= 50000 || transcript.length >= 26);

  return (
    <div className="live-wrapper">
      {errorMsg && <div className="error-banner">{errorMsg}</div>}
      {handoffSummary && (
        <div
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            border: '1px solid var(--border)',
            borderRadius: 11,
            padding: '7px 12px',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          ✨ {dict.handoffActivePill}
        </div>
      )}
      {shouldSuggestHandoff && (
        <div
          className="alert-banner"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}
        >
          <span style={{ fontSize: 13 }}>{dict.handoffBannerText}</span>
          <button
            type="button"
            className="pill-btn active"
            style={{ padding: '6px 12px', fontSize: 12.5 }}
            onClick={() => void handleCompressAndContinue()}
          >
            ✨ {dict.handoffBtn}
          </button>
        </div>
      )}
      {compressing && (
        <div className="alert-banner">
          <span>✨ {dict.handoffWorking}</span>
        </div>
      )}
      {savedToast && (
        <div
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            border: '1px solid var(--accent)',
            borderRadius: 12,
            padding: '9px 13px',
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          ✓ {savedToast}
        </div>
      )}

      <div className="live-header-card">
        <div className="live-top-row">
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {scenario.icon} {scenario.title[uiLang]} · {level}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              {voiceName} · {formatTimer(elapsed)}
            </div>
          </div>

          <div className="status-pill">
            <span className={`status-dot ${connState}`} />
            {statusText}
          </div>
        </div>

        <div className="voice-orb-area">
          <div
            className={`voice-orb ${coachSpeaking ? 'speaking' : ''} ${muted || paused ? 'muted' : ''}`}
            style={{ transform: `scale(${orbScale.toFixed(3)})` }}
          >
            {paused ? (
              <Pause size={32} />
            ) : coachSpeaking ? (
              <Volume2 size={34} />
            ) : muted ? (
              <MicOff size={32} />
            ) : (
              <Mic size={34} />
            )}
          </div>
          <div className="voice-status-text">
            {paused
              ? dict.pausedOrbText
              : coachSpeaking
                ? dict.coachSpeaking
                : muted
                  ? dict.micMuted
                  : dict.listening}
          </div>
        </div>

        <div className="live-mode-bar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
              {dict.switchModeLive}
            </span>
            <div className="lang-toggle">
              <button
                type="button"
                className={mode === 'bilingual' ? 'active' : ''}
                onClick={() => handleSwitchMode('bilingual')}
              >
                {dict.modeBilingual}
              </button>
              <button
                type="button"
                className={mode === 'immersion' ? 'active' : ''}
                onClick={() => handleSwitchMode('immersion')}
              >
                {dict.modeImmersion}
              </button>
            </div>
          </div>

          <button
            type="button"
            className={`pill-btn ${echoDrill ? 'active' : ''}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 11px',
              fontSize: 12.5,
            }}
            onClick={handleToggleEchoDrill}
            title={dict.echoDrillHint}
          >
            <Repeat size={14} />
            {dict.echoDrillLabel}
          </button>
        </div>

        {echoDrill && (
          <div
            style={{
              fontSize: 12,
              color: 'var(--accent)',
              background: 'var(--accent-soft)',
              borderRadius: 9,
              padding: '6px 10px',
              marginTop: 6,
            }}
          >
            🔁 {dict.echoDrillHint}
          </div>
        )}

        <div className="quick-chips">
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickRepeatDePrompt)}
          >
            🔁 {dict.quickRepeatDe}
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickPieceDePrompt)}
          >
            🧩 {dict.quickPieceDe}
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickNextDePrompt)}
          >
            ➡️ {dict.quickNextDe}
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickSlowerPrompt)}
          >
            🐢 {dict.quickSlower}
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickExplainPrompt)}
          >
            💡 {dict.quickExplain}
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={paused}
            onClick={() => handleQuickPrompt(dict.quickSavePhrasePrompt)}
          >
            📌 {dict.quickSavePhrase}
          </button>
          {onCompressAndContinue && transcript.length >= 8 && (
            <button
              type="button"
              className="chip-btn"
              disabled={compressing}
              onClick={() => void handleCompressAndContinue()}
            >
              ✨ {dict.handoffChipBtn}
            </button>
          )}
        </div>
      </div>

      <div className="transcript-box">
        <div className="section-label" style={{ marginBottom: 4 }}>
          {dict.transcriptTitle}
        </div>
        {transcript.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 'auto 0' }}>
            {dict.transcriptEmpty}
          </div>
        ) : (
          transcript.map((entry) => (
            <div key={entry.id} className={`bubble ${entry.speaker}`}>
              <div className="bubble-speaker">
                {entry.speaker === 'user' ? dict.youLabel : dict.coachLabel}
              </div>
              {entry.text}
            </div>
          ))
        )}
        <div ref={transcriptEndRef} />
      </div>

      <form className="text-send-row" onSubmit={handleSendText}>
        <input
          type="text"
          className="text-input"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={dict.typePlaceholder}
        />
        <button type="submit" className="icon-btn" style={{ height: 42, padding: '0 14px' }}>
          <Send size={16} />
        </button>
      </form>

      <div className="controls-footer">
        <button
          type="button"
          className={`btn-secondary ${paused ? 'muted-active' : ''}`}
          onClick={() => void handleTogglePause()}
        >
          {paused ? <Play size={18} /> : <Pause size={18} />}
          {paused ? dict.resumeBtn : dict.pauseBtn}
        </button>

        {!paused && (
          <button
            type="button"
            className={`btn-secondary ${muted ? 'muted-active' : ''}`}
            onClick={handleToggleMute}
          >
            {muted ? <MicOff size={18} /> : <Mic size={18} />}
            {muted ? dict.unmuteBtn : dict.muteBtn}
          </button>
        )}

        {(connState === 'closed' || connState === 'error') && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void clientRef.current?.reconnectManually()}
          >
            <RefreshCw size={18} />
            {dict.reconnectBtn}
          </button>
        )}

        {transcript.length > 0 ? (
          <button type="button" className="btn-danger" onClick={() => void handleFinish()}>
            <Sparkles size={18} />
            {dict.endAndReviewBtn}
          </button>
        ) : (
          <button
            type="button"
            className="btn-danger"
            onClick={() => void handleExitWithoutReview()}
          >
            <PhoneOff size={18} />
            {dict.endWithoutReviewBtn}
          </button>
        )}

        {transcript.length > 0 && (
          <button
            type="button"
            className="icon-btn"
            style={{ height: 46 }}
            onClick={() => void handleExitWithoutReview()}
            title={dict.endWithoutReviewBtn}
          >
            <LogOut size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
