/** 扩展的本地设置与面板会话存储。 */

import { isLanguageSupported } from './languages.js';

export const DEFAULT_SETTINGS = Object.freeze({
  accessKeyId: '',
  secretAccessKey: '',
  defaultTargetLang: 'zh',
  clearOnClose: true,
});

export const SETTINGS_KEY = 'settings';
export const LAST_SESSION_KEY = 'lastSession';
export const PENDING_SELECTION_KEY = 'pendingSelection';
export const PANEL_WINDOW_KEY = 'panelWindowId';

export function hasCredentials(settings) {
  return Boolean(settings?.accessKeyId?.trim() && settings?.secretAccessKey?.trim());
}

function normalizeClearOnClose(input) {
  if (typeof input.clearOnClose === 'boolean') return input.clearOnClose;
  // 兼容早期未发布的 on-close / on-open 两档设置。
  if (input.clearMode === 'on-open') return false;
  if (input.clearMode === 'on-close') return true;
  return DEFAULT_SETTINGS.clearOnClose;
}

export function sanitizeSettings(input = {}) {
  const target = String(input.defaultTargetLang || DEFAULT_SETTINGS.defaultTargetLang);
  return {
    accessKeyId: String(input.accessKeyId ?? '').trim(),
    secretAccessKey: String(input.secretAccessKey ?? '').trim(),
    defaultTargetLang: isLanguageSupported(target, 'target')
      ? target
      : DEFAULT_SETTINGS.defaultTargetLang,
    clearOnClose: normalizeClearOnClose(input),
  };
}

export async function getSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return sanitizeSettings(stored[SETTINGS_KEY] || {});
}

export async function saveSettings(settings) {
  const sanitized = sanitizeSettings(settings);
  await chrome.storage.local.set({ [SETTINGS_KEY]: sanitized });
  return sanitized;
}

export function maskKey(value) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 8) return '••••••••';
  return `${text.slice(0, 4)}••••${text.slice(-4)}`;
}

export async function getLastSession() {
  const stored = await chrome.storage.local.get(LAST_SESSION_KEY);
  const session = stored[LAST_SESSION_KEY];
  if (!session || typeof session !== 'object') return null;
  if (typeof session.sourceLang !== 'string' || typeof session.targetLang !== 'string') return null;
  if (typeof session.text !== 'string') return null;
  return {
    sourceLang: session.sourceLang,
    targetLang: session.targetLang,
    text: session.text.slice(0, 5000),
    translation: typeof session.translation === 'string' ? session.translation : '',
    detectedSourceLang:
      typeof session.detectedSourceLang === 'string' ? session.detectedSourceLang : '',
    savedAt: Number(session.savedAt) || 0,
  };
}

export async function saveLastSession(session) {
  await chrome.storage.local.set({
    [LAST_SESSION_KEY]: {
      sourceLang: session.sourceLang,
      targetLang: session.targetLang,
      text: String(session.text || '').slice(0, 5000),
      translation: String(session.translation || '').slice(0, 20000),
      detectedSourceLang: String(session.detectedSourceLang || ''),
      savedAt: Date.now(),
    },
  });
}

export async function clearLastSession() {
  await chrome.storage.local.remove(LAST_SESSION_KEY);
}
