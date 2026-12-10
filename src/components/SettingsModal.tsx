import { useState } from 'react';
import { X, KeyRound } from 'lucide-react';
import type { UiLang } from '../../shared/types.ts';
import { t } from '../lib/i18n.ts';
import { getLocalApiKey, setLocalApiKey } from '../lib/standalone.ts';

interface SettingsModalProps {
  uiLang: UiLang;
  onChangeUiLang: (lang: UiLang) => void;
  onClose: () => void;
  onSaved: () => void;
}

export function SettingsModal({
  uiLang,
  onChangeUiLang,
  onClose,
  onSaved,
}: SettingsModalProps) {
  const dict = t(uiLang);
  const [apiKey, setApiKey] = useState(getLocalApiKey());

  const handleSave = () => {
    setLocalApiKey(apiKey);
    onSaved();
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{dict.settingsTitle}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={dict.closeBtn}>
            <X size={16} />
          </button>
        </div>

        <div style={{ marginBottom: 16 }}>
          <p className="section-label">{dict.uiLangLabel}</p>
          <div className="pill-group">
            <button
              type="button"
              className={`pill-btn ${uiLang === 'uk' ? 'active' : ''}`}
              onClick={() => onChangeUiLang('uk')}
            >
              Українська (UA)
            </button>
            <button
              type="button"
              className={`pill-btn ${uiLang === 'ru' ? 'active' : ''}`}
              onClick={() => onChangeUiLang('ru')}
            >
              Русский (RU)
            </button>
          </div>
        </div>

        <div>
          <p className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={14} />
            {dict.apiKeyLabel}
          </p>
          <input
            type="password"
            className="text-input"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="AIzaSy..."
            autoComplete="off"
          />
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
            {dict.apiKeyHint}
          </p>
        </div>

        <div className="modal-footer">
          <button type="button" className="icon-btn" onClick={onClose}>
            {dict.closeBtn}
          </button>
          <button
            type="button"
            className="pill-btn active"
            onClick={handleSave}
          >
            {dict.saveBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
