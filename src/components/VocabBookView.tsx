import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  CheckSquare,
  Circle,
  Loader2,
  Mic,
  Plus,
  Search,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { PronunciationCheckResult, UiLang } from '../../shared/types.ts';
import { requestPronunciationCheck } from '../lib/api.ts';
import { MicRecorder, encodeBase64PcmChunksToWavBase64 } from '../lib/audio.ts';
import { ensureNativeMicPermission } from '../lib/backgroundAudio.ts';
import { t } from '../lib/i18n.ts';
import {
  addManualVocab,
  deleteVocabEntry,
  inferVocabKind,
  listDueVocab,
  reviewVocabSm2,
  speakGermanText,
  toggleVocabMastered,
  type PersonalVocabEntry,
  type Sm2Quality,
  type VocabKind,
} from '../lib/vocabStore.ts';

export type VocabPracticeStyle = 'dialogue' | 'echo' | 'story';

interface VocabBookViewProps {
  uiLang: UiLang;
  entries: PersonalVocabEntry[];
  onEntriesChange: (next: PersonalVocabEntry[]) => void;
  onPracticeWordsByVoice: (words: PersonalVocabEntry[], style: VocabPracticeStyle) => void;
}

type VocabFilter = 'all' | 'learning' | 'mastered';
type VocabKindFilter = 'all' | VocabKind;

export function VocabBookView({
  uiLang,
  entries,
  onEntriesChange,
  onPracticeWordsByVoice,
}: VocabBookViewProps) {
  const dict = t(uiLang);
  const [filter, setFilter] = useState<VocabFilter>('all');
  const [kindFilter, setKindFilter] = useState<VocabKindFilter>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [practiceStyle, setPracticeStyle] = useState<VocabPracticeStyle>('dialogue');
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newGerman, setNewGerman] = useState('');
  const [newTranslation, setNewTranslation] = useState('');
  const [newExample, setNewExample] = useState('');
  const [sm2Active, setSm2Active] = useState(false);
  const [sm2Revealed, setSm2Revealed] = useState(false);

  // Blind verbatim pronunciation check state
  const [recordingCardId, setRecordingCardId] = useState<string | null>(null);
  const [checkingCardId, setCheckingCardId] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<Record<string, PronunciationCheckResult>>({});
  const [checkError, setCheckError] = useState<string | null>(null);
  const recorderRef = useRef<MicRecorder | null>(null);
  const chunksRef = useRef<string[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoStopTimerRef.current !== null) {
        window.clearTimeout(autoStopTimerRef.current);
      }
      void recorderRef.current?.stop();
    };
  }, []);

  const stopAndEvaluateCard = async (entry: PersonalVocabEntry) => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecordingCardId(null);

    if (rec) {
      await rec.stop();
    }

    const chunks = chunksRef.current;
    chunksRef.current = [];
    if (chunks.length === 0) return;

    setCheckingCardId(entry.id);
    setCheckError(null);
    try {
      const wavBase64 = encodeBase64PcmChunksToWavBase64(chunks, 16000);
      const result = await requestPronunciationCheck({
        targetGerman: entry.german,
        audioWavBase64: wavBase64,
        uiLang,
      });
      setCheckResults((prev) => ({ ...prev, [entry.id]: result }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Check failed';
      setCheckError(msg === 'NO_API_KEY' ? dict.noApiKeyError : msg);
    } finally {
      setCheckingCardId(null);
    }
  };

  const handleToggleCardCheck = async (entry: PersonalVocabEntry) => {
    if (checkingCardId) return;

    // If already recording this card -> stop and evaluate
    if (recordingCardId === entry.id) {
      await stopAndEvaluateCard(entry);
      return;
    }

    // If recording another card -> cancel previous first
    if (recorderRef.current) {
      if (autoStopTimerRef.current !== null) {
        window.clearTimeout(autoStopTimerRef.current);
        autoStopTimerRef.current = null;
      }
      await recorderRef.current.stop();
      recorderRef.current = null;
      chunksRef.current = [];
    }

    setCheckError(null);
    try {
      await ensureNativeMicPermission();
      const rec = new MicRecorder();
      chunksRef.current = [];
      recorderRef.current = rec;
      setRecordingCardId(entry.id);
      await rec.start((base64Pcm) => {
        chunksRef.current.push(base64Pcm);
      });
      autoStopTimerRef.current = window.setTimeout(() => {
        void stopAndEvaluateCard(entry);
      }, 15000);
    } catch (err) {
      recorderRef.current = null;
      setRecordingCardId(null);
      setCheckError(err instanceof Error ? err.message : 'Mic access error');
    }
  };

  const learningCount = useMemo(() => entries.filter((e) => !e.mastered).length, [entries]);
  const masteredCount = entries.length - learningCount;
  const dueEntries = useMemo(() => listDueVocab(entries), [entries]);
  const currentSm2Card = dueEntries[0] || null;

  const handleSm2Rate = (quality: Sm2Quality) => {
    if (!currentSm2Card) return;
    const next = reviewVocabSm2(currentSm2Card.id, quality);
    onEntriesChange(next);
    setSm2Revealed(false);
  };
  const phrasesCount = useMemo(
    () => entries.filter((e) => inferVocabKind(e) === 'phrase').length,
    [entries],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === 'learning' && e.mastered) return false;
      if (filter === 'mastered' && !e.mastered) return false;
      if (kindFilter !== 'all' && inferVocabKind(e) !== kindFilter) return false;
      if (!q) return true;
      return (
        e.german.toLowerCase().includes(q) ||
        e.translation.toLowerCase().includes(q) ||
        e.example.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, kindFilter, query]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGerman.trim()) return;
    const next = addManualVocab({
      german: newGerman,
      translation: newTranslation,
      example: newExample,
    });
    onEntriesChange(next);
    setNewGerman('');
    setNewTranslation('');
    setNewExample('');
    setShowAddForm(false);
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedEntries = useMemo(
    () => entries.filter((e) => selectedSet.has(e.id)),
    [entries, selectedSet],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectVisible = () => {
    const visibleIds = filtered.slice(0, 12).map((e) => e.id);
    setSelectedIds(visibleIds);
  };

  const handleVoicePractice = () => {
    if (selectedEntries.length > 0) {
      onPracticeWordsByVoice(selectedEntries, practiceStyle);
      return;
    }
    const base = kindFilter === 'all' ? entries : entries.filter((e) => inferVocabKind(e) === kindFilter);
    const pool = base.filter((e) => !e.mastered);
    const chosen = (pool.length > 0 ? pool : base).slice(0, 8);
    if (chosen.length === 0) return;
    onPracticeWordsByVoice(chosen, practiceStyle);
  };

  return (
    <div>
      <div className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div>
            <p className="section-label" style={{ marginBottom: 4 }}>
              {dict.vocabBookTitle}
            </p>
            <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
              {dict.vocabTotal}: <strong>{entries.length}</strong> · {dict.vocabLearning}:{' '}
              <strong>{learningCount}</strong> · {dict.vocabMastered}:{' '}
              <strong>{masteredCount}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {dueEntries.length > 0 && (
              <button
                type="button"
                className={`icon-btn ${sm2Active ? 'warn' : ''}`}
                style={{ fontWeight: 600 }}
                onClick={() => {
                  setSm2Active((v) => !v);
                  setSm2Revealed(false);
                }}
              >
                <Brain size={15} />
                {uiLang === 'uk'
                  ? `SM-2 повтор (${dueEntries.length})`
                  : `SM-2 повтор (${dueEntries.length})`}
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowAddForm((v) => !v)}
            >
              <Plus size={15} />
              {dict.vocabAddWord}
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                className="pill-btn active"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 13px', fontSize: 13 }}
                onClick={handleVoicePractice}
              >
                <Mic size={15} />
                {selectedEntries.length > 0
                  ? `${dict.vocabPracticeSelected} (${selectedEntries.length})`
                  : dict.vocabPracticeVoice}
              </button>
            )}
          </div>
        </div>

        {sm2Active && (
          <div
            style={{
              padding: 16,
              marginBottom: 14,
              borderRadius: 14,
              border: '1.5px solid var(--accent)',
              background: 'var(--accent-soft)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent)' }}>
                {uiLang === 'uk'
                  ? `Інтервальне повторення SM-2 · залишилось ${dueEntries.length}`
                  : `Интервальное повторение SM-2 · осталось ${dueEntries.length}`}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 28, fontSize: 12 }}
                onClick={() => setSm2Active(false)}
              >
                {dict.closeBtn}
              </button>
            </div>

            {!currentSm2Card ? (
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
                {uiLang === 'uk'
                  ? 'Усі картки на сьогодні повторено! Чудова робота.'
                  : 'Все карточки на сегодня повторены! Отличная работа.'}
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {uiLang === 'uk' ? 'Пригадай німецькою:' : 'Вспомни по-немецки:'}
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>
                  {currentSm2Card.translation || currentSm2Card.german}
                </div>

                {!sm2Revealed ? (
                  <button
                    type="button"
                    className="pill-btn active"
                    style={{ width: '100%', padding: '10px 14px', fontSize: 14 }}
                    onClick={() => {
                      setSm2Revealed(true);
                      speakGermanText(currentSm2Card.german);
                    }}
                  >
                    {uiLang === 'uk' ? 'Показати відповідь і озвучити' : 'Показать ответ и озвучить'}
                  </button>
                ) : (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'var(--bg)',
                        marginBottom: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--accent)' }}>
                          {currentSm2Card.german}
                        </div>
                        {currentSm2Card.example && (
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                            {currentSm2Card.example}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => speakGermanText(currentSm2Card.german)}
                        aria-label={dict.vocabListen}
                      >
                        <Volume2 size={16} />
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                        gap: 6,
                      }}
                    >
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ color: 'var(--danger)', borderColor: '#fca5a5', fontSize: 12.5 }}
                        onClick={() => handleSm2Rate(0)}
                      >
                        {uiLang === 'uk' ? 'Знову (1д)' : 'Снова (1д)'}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ color: 'var(--amber)', borderColor: '#fcd34d', fontSize: 12.5 }}
                        onClick={() => handleSm2Rate(3)}
                      >
                        {uiLang === 'uk' ? 'Важко' : 'Трудно'}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ color: 'var(--accent)', borderColor: 'var(--accent)', fontWeight: 600, fontSize: 12.5 }}
                        onClick={() => handleSm2Rate(4)}
                      >
                        {uiLang === 'uk' ? 'Добре' : 'Хорошо'}
                      </button>
                      <button
                        type="button"
                        className="pill-btn active"
                        style={{ height: 36, padding: '0 8px', fontSize: 12.5 }}
                        onClick={() => handleSm2Rate(5)}
                      >
                        {uiLang === 'uk' ? 'Легко' : 'Легко'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {entries.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              padding: '9px 11px',
              marginBottom: 12,
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 12,
            }}
          >
            <div className="lang-toggle">
              <button
                type="button"
                className={practiceStyle === 'dialogue' ? 'active' : ''}
                onClick={() => setPracticeStyle('dialogue')}
              >
                🗣️ {dict.vocabStyleDialogue}
              </button>
              <button
                type="button"
                className={practiceStyle === 'echo' ? 'active' : ''}
                onClick={() => setPracticeStyle('echo')}
              >
                🔁 {dict.vocabStyleEcho}
              </button>
              <button
                type="button"
                className={practiceStyle === 'story' ? 'active' : ''}
                onClick={() => setPracticeStyle('story')}
              >
                📖 {dict.vocabStyleStory}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              {selectedEntries.length > 0 ? (
                <>
                  <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    {dict.vocabSelectedCount}: {selectedEntries.length}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                    onClick={() => setSelectedIds([])}
                  >
                    {dict.vocabClearSelection}
                  </button>
                </>
              ) : (
                filtered.length > 0 && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                    onClick={handleSelectVisible}
                  >
                    {dict.vocabSelectVisible}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {showAddForm && (
          <form
            onSubmit={handleAdd}
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 13,
              marginBottom: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <input
              type="text"
              className="text-input"
              value={newGerman}
              onChange={(e) => setNewGerman(e.target.value)}
              placeholder={dict.vocabGermanPlaceholder}
              required
            />
            <input
              type="text"
              className="text-input"
              value={newTranslation}
              onChange={(e) => setNewTranslation(e.target.value)}
              placeholder={dict.vocabTranslationPlaceholder}
            />
            <input
              type="text"
              className="text-input"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              placeholder={dict.vocabExamplePlaceholder}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowAddForm(false)}
              >
                {dict.closeBtn}
              </button>
              <button type="submit" className="pill-btn active" style={{ padding: '7px 14px' }}>
                {dict.saveBtn}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="text-input"
              style={{ paddingLeft: 34 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={dict.vocabSearchPlaceholder}
            />
          </div>

          <div className="lang-toggle">
            <button
              type="button"
              className={filter === 'all' ? 'active' : ''}
              onClick={() => setFilter('all')}
            >
              {dict.vocabFilterAll}
            </button>
            <button
              type="button"
              className={filter === 'learning' ? 'active' : ''}
              onClick={() => setFilter('learning')}
            >
              {dict.vocabLearning}
            </button>
            <button
              type="button"
              className={filter === 'mastered' ? 'active' : ''}
              onClick={() => setFilter('mastered')}
            >
              {dict.vocabMastered}
            </button>
          </div>

          {phrasesCount > 0 && (
            <div className="lang-toggle">
              <button
                type="button"
                className={kindFilter === 'all' ? 'active' : ''}
                onClick={() => setKindFilter('all')}
              >
                {dict.vocabFilterAll}
              </button>
              <button
                type="button"
                className={kindFilter === 'word' ? 'active' : ''}
                onClick={() => setKindFilter('word')}
              >
                {dict.vocabFilterWords}
              </button>
              <button
                type="button"
                className={kindFilter === 'phrase' ? 'active' : ''}
                onClick={() => setKindFilter('phrase')}
              >
                {dict.vocabFilterPhrases} ({phrasesCount})
              </button>
            </div>
          )}
        </div>

          {checkError && (
            <div className="error-banner" style={{ marginBottom: 12 }}>
              {checkError}
            </div>
          )}

          {filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: '8px 0 0' }}>
            {entries.length === 0 ? dict.vocabEmpty : dict.vocabNoMatches}
          </p>
        ) : (
          <div className="vocab-grid">
            {filtered.map((entry) => {
              const isSelected = selectedSet.has(entry.id);
              return (
              <div
                key={entry.id}
                className="vocab-card"
                style={{
                  opacity: entry.mastered ? 0.72 : 1,
                  borderColor: isSelected ? 'var(--accent)' : undefined,
                  background: isSelected ? 'var(--accent-soft)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => toggleSelect(entry.id)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: '2px 0 0',
                          cursor: 'pointer',
                          color: isSelected ? 'var(--accent)' : 'var(--text-muted)',
                          flexShrink: 0,
                        }}
                        aria-label={entry.german}
                      >
                        {isSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                      </button>
                      <div>
                        {inferVocabKind(entry) === 'phrase' && (
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '2px 7px',
                              borderRadius: 999,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                              marginBottom: 4,
                            }}
                          >
                            {dict.vocabTypePhrase}
                          </span>
                        )}
                        <div className="vocab-de">{entry.german}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{
                          height: 30,
                          padding: '0 8px',
                          background:
                            recordingCardId === entry.id ? 'var(--danger-soft)' : undefined,
                          borderColor:
                            recordingCardId === entry.id ? 'var(--danger)' : undefined,
                          color: recordingCardId === entry.id ? 'var(--danger)' : undefined,
                        }}
                        disabled={checkingCardId === entry.id}
                        onClick={() => void handleToggleCardCheck(entry)}
                        title={dict.vocabCheckPronunciation}
                      >
                        {checkingCardId === entry.id ? (
                          <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                        ) : recordingCardId === entry.id ? (
                          <>
                            <Square size={12} fill="currentColor" />
                            <span style={{ fontSize: 11.5 }}>{dict.vocabStopCheck}</span>
                          </>
                        ) : (
                          <Mic size={14} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ height: 30, padding: '0 8px' }}
                        onClick={() => speakGermanText(entry.german)}
                        title={dict.vocabListen}
                      >
                        <Volume2 size={14} />
                      </button>
                    </div>
                  </div>
                  {entry.translation && <div className="vocab-tr">{entry.translation}</div>}
                  {entry.example && <div className="vocab-ex">«{entry.example}»</div>}

                  {checkingCardId === entry.id && (
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        color: 'var(--text-muted)',
                      }}
                    >
                      {dict.vocabChecking}
                    </div>
                  )}

                  {checkResults[entry.id] && (
                    <div
                      style={{
                        marginTop: 9,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: checkResults[entry.id].isExactMatch
                          ? 'var(--accent-soft)'
                          : 'var(--bg)',
                        border: `1px solid ${
                          checkResults[entry.id].isExactMatch ? 'var(--accent)' : 'var(--border)'
                        }`,
                        fontSize: 12.5,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontWeight: 700,
                          color: checkResults[entry.id].isExactMatch
                            ? 'var(--accent)'
                            : checkResults[entry.id].accuracyScore >= 70
                              ? 'var(--amber)'
                              : 'var(--danger)',
                        }}
                      >
                        <span>
                          {checkResults[entry.id].isExactMatch ? '✓ ' : '🎯 '}
                          {checkResults[entry.id].accuracyScore}%
                        </span>
                      </div>

                      <div>
                        <span style={{ color: 'var(--text-muted)' }}>{dict.vocabHeardLabel}: </span>
                        <strong>
                          «{checkResults[entry.id].heardTranscript || '—'}»
                        </strong>
                      </div>

                      {checkResults[entry.id].missingWords.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                          <span style={{ color: 'var(--danger)', fontWeight: 600 }}>
                            {dict.vocabMissingLabel}:
                          </span>
                          {checkResults[entry.id].missingWords.map((w, idx) => (
                            <span
                              key={`${w}_${idx}`}
                              style={{
                                background: 'var(--danger-soft)',
                                color: 'var(--danger)',
                                padding: '1px 6px',
                                borderRadius: 6,
                                fontWeight: 600,
                              }}
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      )}

                      {checkResults[entry.id].wrongWords.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                          <span style={{ color: 'var(--amber)', fontWeight: 600 }}>
                            {dict.vocabWrongLabel}:
                          </span>
                          {checkResults[entry.id].wrongWords.map((w, idx) => (
                            <span
                              key={`${w}_${idx}`}
                              style={{
                                background: 'var(--amber-soft)',
                                color: 'var(--amber)',
                                padding: '1px 6px',
                                borderRadius: 6,
                                fontWeight: 600,
                              }}
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      )}

                      <div style={{ color: 'var(--text-muted)' }}>
                        {checkResults[entry.id].feedback}
                      </div>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingTop: 6,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <button
                    type="button"
                    className="icon-btn"
                    style={{
                      height: 30,
                      padding: '0 9px',
                      fontSize: 12,
                      color: entry.mastered ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                    onClick={() => onEntriesChange(toggleVocabMastered(entry.id))}
                  >
                    {entry.mastered ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                    {entry.mastered ? dict.vocabMastered : dict.vocabMarkLearned}
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30, padding: '0 8px' }}
                    onClick={() => onEntriesChange(deleteVocabEntry(entry.id))}
                    aria-label={dict.deleteBtn}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
