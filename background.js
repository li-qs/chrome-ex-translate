import {
  MAX_TEXT_LENGTH,
  VolcengineError,
  translateText,
  validateCredentials,
} from './lib/volcengine.js';
import {
  PANEL_WINDOW_KEY,
  PENDING_SELECTION_KEY,
  clearLastSession,
  getSettings,
  hasCredentials,
} from './lib/settings.js';
import { isLanguageSupported, isSingleEnglishWord, normalizeLangCode } from './lib/languages.js';

const CONTEXT_MENU_ID = 'volc-translate-selection';
const TRANSLATION_CACHE_TTL_MS = 5 * 60 * 1000;
const TRANSLATION_CACHE_LIMIT = 80;
const PHONETICS_CACHE_TTL_MS = 30 * 60 * 1000;
const PHONETICS_CACHE_LIMIT = 120;
const PHONETICS_TIMEOUT_MS = 6000;
const PANEL_PORT_NAME = 'volc-panel';

/** @type {Map<string, AbortController>} */
const inflightByClient = new Map();
/** @type {Map<string, {value: object, expiresAt: number}>} */
const translationCache = new Map();
/** @type {Map<string, {value: object, expiresAt: number}>} */
const phoneticsCache = new Map();

chrome.runtime.onInstalled.addListener((details) => {
  void ensureContextMenu();
  if (details.reason === 'install') {
    void chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.onStartup.addListener(() => {
  void ensureContextMenu();
});

chrome.windows.onRemoved.addListener((windowId) => {
  void (async () => {
    try {
      const stored = await chrome.storage.session.get(PANEL_WINDOW_KEY);
      if (stored[PANEL_WINDOW_KEY] === windowId) {
        await chrome.storage.session.remove(PANEL_WINDOW_KEY);
      }
    } catch {
      // 忽略：窗口关闭时扩展可能正在被卸载。
    }
  })();
});

async function ensureContextMenu() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: '翻译“%s”',
      contexts: ['selection'],
    });
  } catch (error) {
    console.warn('[火山翻译] 创建右键菜单失败', error);
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  void handleSelectionTranslation(info, tab);
});

async function handleSelectionTranslation(info, tab) {
  const raw = String(info.selectionText || '').replace(/\u0000/g, '');
  const characters = [...raw];
  const truncated = characters.length > MAX_TEXT_LENGTH;
  const text = truncated ? characters.slice(0, MAX_TEXT_LENGTH).join('') : raw;
  if (!text.trim()) return;

  const pending = {
    id: crypto.randomUUID(),
    text,
    truncated,
    createdAt: Date.now(),
    pageUrl: tab?.url || '',
    pageTitle: tab?.title || '',
  };

  try {
    await chrome.storage.session.set({ [PENDING_SELECTION_KEY]: pending });
  } catch (error) {
    console.error('[火山翻译] 保存划词内容失败', error);
    return;
  }

  await openPanel();
}

async function openPanel() {
  // Chrome 127+ 才允许所有扩展调用 openPopup；失败时退回独立小窗口。
  try {
    await chrome.action.openPopup();
    return;
  } catch (error) {
    console.info('[火山翻译] 无法打开工具栏弹窗，改用独立窗口', error?.message || error);
  }

  const stored = await chrome.storage.session.get(PANEL_WINDOW_KEY);
  const existingWindowId = stored[PANEL_WINDOW_KEY];
  if (Number.isInteger(existingWindowId)) {
    try {
      await chrome.windows.update(existingWindowId, { focused: true, drawAttention: true });
      return;
    } catch {
      await chrome.storage.session.remove(PANEL_WINDOW_KEY).catch(() => {});
    }
  }

  try {
    const created = await chrome.windows.create({
      url: chrome.runtime.getURL('popup.html?panel=window'),
      type: 'popup',
      width: 860,
      height: 660,
      focused: true,
    });
    if (created?.id !== undefined) {
      await chrome.storage.session.set({ [PANEL_WINDOW_KEY]: created.id });
    }
    return;
  } catch (error) {
    console.warn('[火山翻译] 无法创建独立窗口，改在新标签页打开', error);
  }

  try {
    await chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?panel=tab') });
  } catch (error) {
    console.error('[火山翻译] 无法打开翻译面板', error);
  }
}

// 工具栏弹窗没有可靠的生命周期事件：用长连接监听它真正关闭的时刻。
// 设置页从面板打开时会先发送 keep-session，避免误清空会话。
chrome.runtime.onConnect?.addListener((port) => {
  if (port.name !== PANEL_PORT_NAME) return;

  let keepSession = false;
  port.onMessage.addListener((message) => {
    if (message?.type !== 'keep-session') return;
    keepSession = true;
    try {
      port.postMessage({ type: 'keep-ack' });
    } catch {
      // 面板已经断开，无需回复。
    }
  });

  port.onDisconnect.addListener(() => {
    if (keepSession) return;
    void (async () => {
      try {
        const settings = await getSettings();
        if (settings.clearOnClose) await clearLastSession();
      } catch {
        // 扩展卸载或存储不可用时忽略。
      }
    })();
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;
  if (sender.id !== chrome.runtime.id) return false;

  if (message.type === 'translate') {
    handleTranslateMessage(message)
      .then((result) => respond(sendResponse, result))
      .catch((error) => respond(sendResponse, errorResult(error)));
    return true;
  }

  if (message.type === 'validateCredentials') {
    handleValidateCredentials(message)
      .then((result) => respond(sendResponse, result))
      .catch((error) => respond(sendResponse, errorResult(error)));
    return true;
  }

  if (message.type === 'phonetics') {
    handlePhonetics(message)
      .then((result) => respond(sendResponse, result))
      .catch((error) => respond(sendResponse, errorResult(error)));
    return true;
  }

  return false;
});

function respond(sendResponse, payload) {
  try {
    sendResponse(payload);
  } catch {
    // 面板已经关闭，消息端口不存在，忽略即可。
  }
}

function errorResult(error) {
  return {
    ok: false,
    error: {
      code: String(error?.code || 'UNKNOWN'),
      message: error?.message || '发生未知错误',
      requestId: error?.requestId || '',
      status: Number(error?.status) || 0,
    },
  };
}

function getClientKey(message) {
  const id = typeof message.clientId === 'string' ? message.clientId.slice(0, 100) : '';
  return id || 'default';
}

async function handleTranslateMessage(message) {
  const text = typeof message.text === 'string' ? message.text : '';
  if (!text.trim()) {
    throw new VolcengineError('请输入要翻译的文本', { code: 'EMPTY_TEXT' });
  }
  if ([...text].length > MAX_TEXT_LENGTH) {
    throw new VolcengineError(`文本不能超过 ${MAX_TEXT_LENGTH} 个字符`, { code: 'TEXT_TOO_LONG' });
  }

  const sourceLang =
    message.sourceLang === 'auto' ? 'auto' : normalizeLangCode(String(message.sourceLang || ''));
  const targetLang = normalizeLangCode(String(message.targetLang || ''));

  if (sourceLang !== 'auto' && !isLanguageSupported(sourceLang, 'source')) {
    throw new VolcengineError('不支持该源语言', { code: 'UNSUPPORTED_LANGUAGE' });
  }
  if (!isLanguageSupported(targetLang, 'target')) {
    throw new VolcengineError('不支持该目标语言', { code: 'UNSUPPORTED_LANGUAGE' });
  }
  if (sourceLang !== 'auto' && sourceLang === targetLang) {
    throw new VolcengineError('源语言和目标语言不能相同', { code: 'SAME_LANGUAGE' });
  }

  const settings = await getSettings();
  if (!hasCredentials(settings)) {
    throw new VolcengineError('请先在设置中填写火山引擎 API 密钥', { code: 'NO_KEYS' });
  }

  const cacheKey = `${sourceLang}\u0000${targetLang}\u0000${text}`;
  const cached = translationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, ...cached.value, cached: true };
  }

  const clientKey = getClientKey(message);
  inflightByClient.get(clientKey)?.abort();
  const controller = new AbortController();
  inflightByClient.set(clientKey, controller);

  try {
    const result = await translateText({
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
      text,
      sourceLang,
      targetLang,
      signal: controller.signal,
    });

    const value = {
      translation: result.translation,
      detectedSourceLang: result.detectedSourceLang,
      requestId: result.requestId,
      latencyMs: result.latencyMs,
    };
    putCache(translationCache, cacheKey, value, TRANSLATION_CACHE_TTL_MS, TRANSLATION_CACHE_LIMIT);
    return { ok: true, ...value, cached: false };
  } finally {
    if (inflightByClient.get(clientKey) === controller) {
      inflightByClient.delete(clientKey);
    }
  }
}

async function handleValidateCredentials(message) {
  const accessKeyId = String(message.accessKeyId || '').trim();
  const secretAccessKey = String(message.secretAccessKey || '').trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new VolcengineError('请填写完整的 Access Key 和 Secret Key', { code: 'NO_KEYS' });
  }

  const result = await validateCredentials({
    accessKeyId,
    secretAccessKey,
    timeoutMs: 15000,
  });

  return {
    ok: true,
    translation: result.translation,
    latencyMs: result.latencyMs,
    requestId: result.requestId,
  };
}

function putCache(cache, key, value, ttlMs, limit) {
  if (cache.size >= limit) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function handlePhonetics(message) {
  const word = String(message.word || '').trim();
  if (!isSingleEnglishWord(word)) {
    return { ok: false, error: { code: 'NO_PHONETIC', message: '仅支持查询英文单词音标' } };
  }

  const cacheKey = word.toLowerCase();
  const cached = phoneticsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PHONETICS_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      {
        method: 'GET',
        signal: controller.signal,
        credentials: 'omit',
        cache: 'no-store',
      },
    );
  } catch (error) {
    clearTimeout(timer);
    const result = {
      ok: false,
      error: {
        code: error?.name === 'AbortError' ? 'PHONETICS_TIMEOUT' : 'PHONETICS_NETWORK',
        message: '音标查询失败',
      },
    };
    putCache(phoneticsCache, cacheKey, result, PHONETICS_CACHE_TTL_MS, PHONETICS_CACHE_LIMIT);
    return result;
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok || !Array.isArray(payload) || payload.length === 0) {
    const result = {
      ok: false,
      error: { code: 'PHONETICS_NOT_FOUND', message: '未找到音标' },
    };
    putCache(phoneticsCache, cacheKey, result, PHONETICS_CACHE_TTL_MS, PHONETICS_CACHE_LIMIT);
    return result;
  }

  const entry = payload[0] || {};
  const candidates = [
    entry.phonetic,
    ...(Array.isArray(entry.phonetics) ? entry.phonetics.map((item) => item?.text) : []),
  ].filter((value) => typeof value === 'string' && value.trim());

  const ipa = candidates[0]?.trim() || '';
  const audioUrl =
    (Array.isArray(entry.phonetics)
      ? entry.phonetics.find((item) => typeof item?.audio === 'string' && item.audio)?.audio
      : '') || '';

  const result = ipa
    ? { ok: true, ipa, audioUrl }
    : { ok: false, error: { code: 'PHONETICS_NOT_FOUND', message: '未找到音标' } };

  putCache(phoneticsCache, cacheKey, result, PHONETICS_CACHE_TTL_MS, PHONETICS_CACHE_LIMIT);
  return result;
}
