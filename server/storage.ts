import fs from 'node:fs';
import path from 'node:path';
import type { SavedSession } from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function listSessions(): SavedSession[] {
  ensureDataDir();
  if (!fs.existsSync(SESSIONS_FILE)) return [];
  try {
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(session: SavedSession): SavedSession {
  ensureDataDir();
  const existing = listSessions();
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 100);
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(next, null, 2), 'utf-8');
  return session;
}

export function deleteSession(id: string): void {
  ensureDataDir();
  const next = listSessions().filter((s) => s.id !== id);
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(next, null, 2), 'utf-8');
}
