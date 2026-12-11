import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  Mic,
  Plus,
  Search,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { UiLang } from '../../shared/types.ts';
import { t } from '../lib/i18n.ts';
import {
  addManualVocab,
  deleteVocabEntry,
  inferVocabKind,
  speakGermanText,
  toggleVocabMastered,
  type PersonalVocabEntry,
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

  const learningCount = useMemo(() => entries.filter((e) => !e.mastered).length, [entries]);
  const masteredCount = entries.length - learningCount;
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
                  {entry.translation && <div className="vocab-tr">{entry.translation}</div>}
                  {entry.example && <div className="vocab-ex">«{entry.example}»</div>}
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
