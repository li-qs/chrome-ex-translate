import {
  COMMON_CODES,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
  getLanguage,
  isLanguageSupported,
  isSingleEnglishWord,
  languageName,
  normalizeLangCode,
  speechTagFor,
} from './lib/languages.js';
import { describeError } from './lib/errors.js';
import {
  DEFAULT_SETTINGS,
  PENDING_SELECTION_KEY,
  clearLastSession,
  getLastSession,
  getSettings,
  hasCredentials,
  sanitizeSettings,
  saveLastSession,
} from './lib/settings.js';

const MAX_TEXT_LENGTH = 5000;
const DEBOUNCE_MS = 650;
const PENDING_SELECTION_MAX_AGE_MS = 2 * 60 * 1000;

const elements = {
  app: document.getElementById('app'),
  translator: document.querySelector('.translator'),
  sourceText: document.getElementById('sourceText'),
  sourceLangButton: document.getElementById('sourceLangButton'),
  sourceLangLabel: document.getElementById('sourceLangLabel'),
  sourceLangMenu: document.getElementById('sourceLangMenu'),
  sourceLangSearch: document.getElementById('sourceLangSearch'),
  sourceLangList: document.getElementById('sourceLangList'),
  targetLangButton: document.getElementById('targetLangButton'),
  targetLangLabel: document.getElementById('targetLangLabel'),
  targetLangMenu: document.getElementById('targetLangMenu'),
  targetLangSearch: document.getElementById('targetLangSearch'),
  targetLangList: document.getElementById('targetLangList'),
  detectedLabel: document.getElementById('detectedLabel'),
  charCount: document.getElementById('charCount'),
  clearButton: document.getElementById('clearButton'),
  swapButton: document.getElementById('swapButton'),
  sourceSpeakButton: document.getElementById('sourceSpeakButton'),
  targetSpeakButton: document.getElementById('targetSpeakButton'),
  ipaChip: document.getElementById('ipaChip'),
  copyButton: document.getElementById('copyButton'),
  loadingBar: document.getElementById('loadingBar'),
  resultText: document.getElementById('resultText'),
  emptyState: document.getElementById('emptyState'),
  emptyTitle: document.getElementById('emptyTitle'),
  emptyHint: document.getElementById('emptyHint'),
  statusLabel: document.getElementById('statusLabel'),
  statusAction: document.getElementById('statusAction'),
  targetPane: document.querySelector('.target-pane'),
  settingsButton: document.getElementById('settingsButton'),
  setupOverlay: document.getElementById('setupOverlay'),
  setupOpenOptions: document.getElementById('setupOpenOptions'),
  setupDocs: document.getElementById('setupDocs'),
  setupDismiss: document.getElementById('setupDismiss'),
  toast: document.getElementById('toast'),
};

const state = {
  initialized: false,
  clientId: crypto.randomUUID(),
  settings: { ...DEFAULT_SETTINGS },
  defaultTargetLang: 'zh',
  sourceLang: 'auto',
  targetLang: 'zh',
  detectedLang: '',
  translation: '',
  translationForText: '',
  requestSeq: 0,
  inFlight: false,
  debounceTimer: 0,
  composing: false,
  ipaSeq: 0,
  ipaWord: '',
  voices: [],
  speakingButton: null,
  toastTimer: 0,
  sessionTimer: 0,
  setupDismissed: false,
  lastPendingId: '',
  menus: { source: null, target: null },
  panelMode: false,
  skipClearOnHide: false,
  panelPort: null,
};

const DEFAULT_EMPTY_TITLE = '译文将显示在这里';
const DEFAULT_EMPTY_HINT = '输入文字后自动翻译，也可以选中网页文字后右键翻译。';

void initialize();

async function initialize() {
  applyPanelMode();
  connectPanelPort();
  bindEvents();
  initializeLanguageMenus();
  loadVoices();

  try {
    await refreshSettings();
    const shouldAutoTranslate = await restoreLastSession();

    state.initialized = true;
    chrome.storage.onChanged.addListener(handleStorageChange);

    updateCharCount();
    updateInputChrome();
    renderLanguageLabels();
    updateSetupVisibility();

    const pending = await takePendingSelection();
    if (pending) {
      await applyPendingSelection(pending);
    } else if (shouldAutoTranslate && hasCredentials(state.settings)) {
      scheduleTranslation(260);
    }

    if (!elements.setupOverlay.hidden) {
      elements.setupOpenOptions.focus();
    } else {
      focusSourceAtEnd();
    }
  } catch (error) {
    console.error('[火山翻译] 初始化失败', error);
    state.initialized = true;
    updateSetupVisibility();
    showError({
      code: 'INIT_FAILED',
      title: '面板初始化失败',
      message: '请关闭面板后重新打开；如果问题持续出现，请重新加载扩展。',
      canRetry: false,
      needsSettings: false,
    });
  }
}

function applyPanelMode() {
  const mode = new URLSearchParams(window.location.search).get('panel');
  if (mode === 'window' || mode === 'tab') {
    state.panelMode = true;
    document.documentElement.classList.add('panel-window');
    document.body.classList.add('panel-window');
  }
}

/* ------------------------------------------------------------------ */
/* 设置与会话                                                          */
/* ------------------------------------------------------------------ */

function connectPanelPort() {
  if (typeof chrome.runtime?.connect !== 'function') return;
  try {
    const port = chrome.runtime.connect({ name: 'volc-panel' });
    state.panelPort = port;
    port.onDisconnect.addListener(() => {
      if (state.panelPort === port) state.panelPort = null;
    });
  } catch {
    state.panelPort = null;
  }
}

function keepPanelSession() {
  const port = state.panelPort;
  if (!port) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      port.onMessage.removeListener(onMessage);
      resolve();
    };
    const onMessage = (message) => {
      if (message?.type === 'keep-ack') finish();
    };
    const timer = window.setTimeout(finish, 350);
    try {
      port.onMessage.addListener(onMessage);
      port.postMessage({ type: 'keep-session' });
    } catch {
      finish();
    }
  });
}


async function refreshSettings() {
  const settings = await getSettings();
  state.settings = settings;
  state.defaultTargetLang = isLanguageSupported(settings.defaultTargetLang, 'target')
    ? settings.defaultTargetLang
    : 'zh';
}

async function restoreLastSession() {
  state.sourceLang = 'auto';
  state.targetLang = state.defaultTargetLang;

  const session = await getLastSession();
  if (!session) return false;

  applyLanguagePair(session.sourceLang, session.targetLang);
  elements.sourceText.value = session.text;
  state.detectedLang = session.sourceLang === 'auto' ? normalizeLangCode(session.detectedSourceLang) : '';
  updateInputChrome();
  updateDetectedLabel();

  if (session.translation) {
    state.translation = session.translation;
    state.translationForText = session.text;
    renderResult(session.translation);
    setStatus('已恢复上次翻译', { type: 'success' });
  }

  return Boolean(session.text.trim() && !session.translation);
}

function applyLanguagePair(sourceLang, targetLang) {
  state.sourceLang =
    sourceLang === 'auto' || isLanguageSupported(sourceLang, 'source') ? sourceLang : 'auto';
  state.targetLang = isLanguageSupported(targetLang, 'target')
    ? targetLang
    : state.defaultTargetLang;
}

function scheduleSessionSave() {
  if (!state.initialized) return;
  clearTimeout(state.sessionTimer);
  state.sessionTimer = window.setTimeout(() => {
    void persistSession();
  }, 700);
}

async function persistSession() {
  if (!state.initialized) return;
  const text = elements.sourceText.value;
  if (!text.trim()) {
    try {
      await clearLastSession();
    } catch {
      // 本地存储失败不影响面板关闭。
    }
    return;
  }
  const translation = state.translationForText === text ? state.translation : '';
  try {
    await saveLastSession({
      sourceLang: state.sourceLang,
      targetLang: state.targetLang,
      text,
      translation,
      detectedSourceLang: state.detectedLang,
    });
  } catch {
    // 本地存储失败不影响翻译。
  }
}

function settingsEqual(left, right) {
  return (
    left.accessKeyId === right.accessKeyId &&
    left.secretAccessKey === right.secretAccessKey &&
    left.defaultTargetLang === right.defaultTargetLang &&
    left.clearOnClose === right.clearOnClose
  );
}

function handleStorageChange(changes, areaName) {
  if (areaName === 'session' && changes[PENDING_SELECTION_KEY]) {
    const pending = changes[PENDING_SELECTION_KEY].newValue;
    if (!pending) return;
    void chrome.storage.session
      .remove(PENDING_SELECTION_KEY)
      .then(() => {
        const valid = validatePendingSelection(pending);
        if (valid) void applyPendingSelection(valid);
      })
      .catch(() => {});
    return;
  }

  if (areaName === 'local' && changes.settings) {
    const next = sanitizeSettings({
      ...DEFAULT_SETTINGS,
      ...(changes.settings.newValue || {}),
    });
    if (settingsEqual(state.settings, next)) return;

    const hadCredentials = hasCredentials(state.settings);
    state.settings = next;
    state.defaultTargetLang = isLanguageSupported(next.defaultTargetLang, 'target')
      ? next.defaultTargetLang
      : 'zh';

    if (!hasCredentials(next)) {
      state.setupDismissed = false;
    }

    updateSetupVisibility();

    if (
      !hadCredentials &&
      hasCredentials(next) &&
      elements.sourceText.value.trim() &&
      !state.inFlight
    ) {
      void requestTranslation({ immediate: true });
    }
  }
}

async function takePendingSelection() {
  try {
    const stored = await chrome.storage.session.get(PENDING_SELECTION_KEY);
    const pending = stored[PENDING_SELECTION_KEY];
    if (!pending) return null;
    await chrome.storage.session.remove(PENDING_SELECTION_KEY);
    return validatePendingSelection(pending);
  } catch {
    return null;
  }
}

function validatePendingSelection(pending) {
  if (!pending || typeof pending !== 'object') return null;
  if (typeof pending.text !== 'string' || !pending.text.trim()) return null;
  const createdAt = Number(pending.createdAt);
  if (!Number.isFinite(createdAt) || Date.now() - createdAt > PENDING_SELECTION_MAX_AGE_MS) {
    return null;
  }

  const characters = [...pending.text];
  const truncated = Boolean(pending.truncated) || characters.length > MAX_TEXT_LENGTH;
  return {
    id: String(pending.id || `${createdAt}-${characters.length}`),
    text: truncated ? characters.slice(0, MAX_TEXT_LENGTH).join('') : pending.text,
    truncated,
    createdAt,
  };
}

async function applyPendingSelection(pending) {
  if (!pending || state.lastPendingId === pending.id) return;
  state.lastPendingId = pending.id;

  closeAllMenus();
  state.sourceLang = 'auto';
  state.detectedLang = '';
  state.translation = '';
  state.translationForText = '';
  state.requestSeq += 1;
  state.ipaSeq += 1;
  hideIpa();

  elements.sourceText.value = pending.text;
  updateInputChrome();
  renderResult('');
  showDefaultEmptyState();
  updateDetectedLabel();
  renderLanguageLabels();
  updateSetupVisibility();
  scheduleSessionSave();

  if (pending.truncated) {
    showToast('选中文本超过 5000 字，已截断');
  }

  if (!hasCredentials(state.settings)) {
    setStatus('请先配置 API 密钥', {
      type: 'error',
      action: { label: '去设置', onClick: openOptions },
    });
    return;
  }

  setStatus('已填入选中文本');
  void requestTranslation({ immediate: true });
  focusSourceAtEnd();
}

/* ------------------------------------------------------------------ */
/* 语言选择                                                            */
/* ------------------------------------------------------------------ */

function initializeLanguageMenus() {
  state.menus.source = createLanguageMenu({
    kind: 'source',
    menu: elements.sourceLangMenu,
    button: elements.sourceLangButton,
    search: elements.sourceLangSearch,
    list: elements.sourceLangList,
    languages: SOURCE_LANGUAGES,
    includeAuto: true,
  });

  state.menus.target = createLanguageMenu({
    kind: 'target',
    menu: elements.targetLangMenu,
    button: elements.targetLangButton,
    search: elements.targetLangSearch,
    list: elements.targetLangList,
    languages: TARGET_LANGUAGES,
    includeAuto: false,
  });

  document.addEventListener('pointerdown', (event) => {
    for (const config of Object.values(state.menus)) {
      if (!config || config.menu.hidden) continue;
      if (config.menu.contains(event.target) || config.button.contains(event.target)) continue;
      closeMenu(config);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAllMenus();
  });
}

function createLanguageMenu({ kind, menu, button, search, list, languages, includeAuto }) {
  const config = {
    kind,
    menu,
    button,
    search,
    list,
    languages,
    includeAuto,
    options: [],
    labels: [],
    visibleOptions: [],
    activeIndex: -1,
    empty: null,
  };

  if (includeAuto) {
    const autoLanguage = {
      code: 'auto',
      zh: '自动检测',
      en: 'Detect language',
    };
    const autoOption = createLanguageOption(autoLanguage, true);
    list.append(autoOption);
    config.options.push(autoOption);
  }

  const availableCodes = new Set(languages.map((language) => language.code));
  const common = COMMON_CODES.map((code) => getLanguage(code)).filter(
    (language) => language && availableCodes.has(language.code),
  );
  const commonCodes = new Set(common.map((language) => language.code));
  const others = languages.filter((language) => !commonCodes.has(language.code));

  appendLanguageGroup(config, '常用', common);
  appendLanguageGroup(config, '全部', others);

  config.empty = document.createElement('div');
  config.empty.className = 'lang-empty';
  config.empty.textContent = '没有找到匹配的语言';
  config.empty.hidden = true;
  list.append(config.empty);

  button.addEventListener('click', () => {
    if (!menu.hidden) {
      closeMenu(config, { focusButton: true });
    } else {
      openMenu(config);
    }
  });

  search.addEventListener('input', () => filterMenu(config));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActiveOption(config, 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActiveOption(config, -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option =
        config.visibleOptions[config.activeIndex] ||
        (config.visibleOptions.length === 1 ? config.visibleOptions[0] : null);
      if (option) selectLanguageOption(config, option.dataset.code);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(config, { focusButton: true });
    }
  });

  list.addEventListener('click', (event) => {
    const option = event.target.closest?.('.lang-option');
    if (!option || option.hidden) return;
    selectLanguageOption(config, option.dataset.code);
  });

  list.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const currentIndex = config.visibleOptions.indexOf(document.activeElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      currentIndex < 0
        ? 0
        : (currentIndex + delta + config.visibleOptions.length) % config.visibleOptions.length;
    config.visibleOptions[nextIndex]?.focus();
  });

  return config;
}

function createLanguageOption(language, isAuto = false) {
  const option = document.createElement('button');
  option.type = 'button';
  option.className = `lang-option${isAuto ? ' is-auto' : ''}`;
  option.dataset.code = language.code;
  option.dataset.search = `${language.zh} ${language.en} ${language.code}`.toLowerCase();
  option.setAttribute('role', 'option');
  option.setAttribute('aria-selected', 'false');
  option.title = isAuto
    ? '自动检测源语言'
    : `${language.zh} · ${language.en} · ${language.code}`;

  if (isAuto) option.append(createSvgIcon('i-globe', 'icon auto-icon'));

  const name = document.createElement('span');
  name.className = 'option-name';
  name.textContent = language.zh;
  option.append(name);

  const english = document.createElement('span');
  english.className = 'option-en';
  english.textContent = language.en;
  option.append(english);

  option.append(createSvgIcon('i-check', 'icon option-check'));
  return option;
}

function appendLanguageGroup(config, title, languages) {
  if (!languages.length) return;

  const label = document.createElement('div');
  label.className = 'lang-group-label';
  label.textContent = title;
  config.list.append(label);
  config.labels.push(label);

  for (const language of languages) {
    const option = createLanguageOption(language);
    config.list.append(option);
    config.options.push(option);
  }
}

function createSvgIcon(symbolId, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${symbolId}`);
  svg.append(use);
  return svg;
}

function openMenu(config) {
  for (const other of Object.values(state.menus)) {
    if (other && other !== config) closeMenu(other);
  }
  renderMenuSelection(config);
  config.menu.hidden = false;
  config.button.setAttribute('aria-expanded', 'true');
  config.search.value = '';
  filterMenu(config);
  requestAnimationFrame(() => {
    config.search.focus({ preventScroll: true });
    const selected = config.options.find(
      (option) => option.getAttribute('aria-selected') === 'true',
    );
    const index = selected ? config.visibleOptions.indexOf(selected) : -1;
    setActiveOption(config, index >= 0 ? index : 0, { scroll: false });
  });
}

function closeMenu(config, { focusButton = false } = {}) {
  if (!config) return;
  config.menu.hidden = true;
  config.button.setAttribute('aria-expanded', 'false');
  config.options.forEach((option) => option.classList.remove('is-active'));
  config.activeIndex = -1;
  if (focusButton) config.button.focus({ preventScroll: true });
}

function closeAllMenus() {
  for (const config of Object.values(state.menus)) {
    if (config && !config.menu.hidden) closeMenu(config);
  }
}

function filterMenu(config) {
  const query = config.search.value.trim().toLowerCase();
  let visibleCount = 0;

  for (const option of config.options) {
    const matches = !query || option.dataset.search.includes(query);
    option.hidden = !matches;
    if (matches) visibleCount += 1;
  }

  for (const label of config.labels) {
    let sibling = label.nextElementSibling;
    let hasVisible = false;
    while (sibling && !sibling.classList.contains('lang-group-label')) {
      if (sibling.classList.contains('lang-option') && !sibling.hidden) {
        hasVisible = true;
        break;
      }
      sibling = sibling.nextElementSibling;
    }
    label.hidden = !hasVisible;
  }

  config.empty.hidden = visibleCount > 0;
  config.visibleOptions = config.options.filter((option) => !option.hidden);
  config.activeIndex = -1;

  if (!visibleCount) {
    config.options.forEach((option) => option.classList.remove('is-active'));
    return;
  }

  if (query) {
    setActiveOption(config, 0, { scroll: false });
  } else {
    const selected = config.options.find(
      (option) => option.getAttribute('aria-selected') === 'true' && !option.hidden,
    );
    const index = selected ? config.visibleOptions.indexOf(selected) : 0;
    setActiveOption(config, index >= 0 ? index : 0, { scroll: false });
  }
}

function setActiveOption(config, index, { scroll = true } = {}) {
  config.options.forEach((option) => option.classList.remove('is-active'));
  if (index < 0 || index >= config.visibleOptions.length) {
    config.activeIndex = -1;
    return;
  }
  const option = config.visibleOptions[index];
  option.classList.add('is-active');
  config.activeIndex = index;
  if (scroll) option.scrollIntoView({ block: 'nearest' });
}

function moveActiveOption(config, delta) {
  if (!config.visibleOptions.length) return;
  let index = config.activeIndex;
  if (index < 0) index = delta > 0 ? -1 : 0;
  index = (index + delta + config.visibleOptions.length) % config.visibleOptions.length;
  setActiveOption(config, index);
}

function renderMenuSelection(config) {
  if (!config) return;
  for (const option of config.options) {
    option.setAttribute('aria-selected', String(option.dataset.code === getSelectedCode(config)));
  }
}

function getSelectedCode(config) {
  return config.kind === 'source' ? state.sourceLang : state.targetLang;
}

function selectLanguageOption(config, code) {
  closeMenu(config);
  if (config.kind === 'source') {
    chooseSourceLanguage(code);
  } else {
    chooseTargetLanguage(code);
  }
}

function chooseSourceLanguage(code) {
  if (code !== 'auto' && !isLanguageSupported(code, 'source')) return;
  if (state.sourceLang === code) {
    focusSourceAtEnd();
    return;
  }

  state.sourceLang = code;
  state.detectedLang = '';
  state.requestSeq += 1;
  state.ipaSeq += 1;
  hideIpa();
  invalidateResult();
  renderLanguageLabels();
  updateDetectedLabel();
  updateInputChrome();
  scheduleSessionSave();

  const text = elements.sourceText.value;
  if (!text.trim()) {
    setStatus('输入文本后自动翻译');
    focusSourceAtEnd();
    return;
  }

  if (code !== 'auto' && code === state.targetLang) {
    showSameLanguageError();
    return;
  }

  scheduleTranslation(180);
  focusSourceAtEnd();
}

function chooseTargetLanguage(code) {
  if (!isLanguageSupported(code, 'target') || state.targetLang === code) {
    focusSourceAtEnd();
    return;
  }

  state.targetLang = code;
  state.requestSeq += 1;
  invalidateResult();
  renderLanguageLabels();
  updateInputChrome();
  scheduleSessionSave();

  const text = elements.sourceText.value;
  if (!text.trim()) {
    focusSourceAtEnd();
    return;
  }

  if (state.sourceLang !== 'auto' && state.sourceLang === code) {
    showSameLanguageError();
    return;
  }

  scheduleTranslation(180);
  focusSourceAtEnd();
}

function renderLanguageLabels() {
  elements.sourceLangLabel.textContent = languageName(state.sourceLang);
  elements.targetLangLabel.textContent = languageName(state.targetLang);

  const sourceLanguage = getLanguage(state.sourceLang);
  const targetLanguage = getLanguage(state.targetLang);
  elements.sourceLangButton.title = `源语言：${languageName(state.sourceLang)}${
    sourceLanguage && !sourceLanguage.auto ? ` · ${sourceLanguage.en}` : ''
  }`;
  elements.targetLangButton.title = `目标语言：${languageName(state.targetLang)}${
    targetLanguage ? ` · ${targetLanguage.en}` : ''
  }`;

  renderMenuSelection(state.menus.source);
  renderMenuSelection(state.menus.target);
}

/* ------------------------------------------------------------------ */
/* 翻译                                                                */
/* ------------------------------------------------------------------ */

function scheduleTranslation(delay = DEBOUNCE_MS) {
  clearTimeout(state.debounceTimer);
  state.debounceTimer = window.setTimeout(() => {
    state.debounceTimer = 0;
    void requestTranslation();
  }, delay);
}

async function requestTranslation({ immediate = false } = {}) {
  if (state.composing) return;

  const text = elements.sourceText.value;
  if (!text.trim()) return;

  if ([...text].length > MAX_TEXT_LENGTH) {
    state.requestSeq += 1;
    showError(describeError({ code: 'TEXT_TOO_LONG' }));
    return;
  }

  if (!hasCredentials(state.settings)) {
    state.requestSeq += 1;
    hideLoadingUi();
    setStatus('配置 API 密钥后即可翻译', {
      action: { label: '去设置', onClick: openOptions },
    });
    return;
  }

  if (state.sourceLang !== 'auto' && state.sourceLang === state.targetLang) {
    showSameLanguageError();
    return;
  }

  const seq = (state.requestSeq += 1);
  state.inFlight = true;

  if (state.translation && state.translationForText === text) {
    hideLoadingUi();
    setStatus('已缓存 · 即时', { type: 'success' });
    return;
  }

  setLoading(true);

  let response;
  try {
    response = await chrome.runtime.sendMessage({
      type: 'translate',
      clientId: state.clientId,
      requestId: seq,
      text,
      sourceLang: state.sourceLang,
      targetLang: state.targetLang,
    });
  } catch (error) {
    if (seq !== state.requestSeq) return;
    handleTranslationFailure(
      { code: 'NETWORK', message: '扩展后台没有响应，请重新打开面板后再试。' },
      text,
    );
    return;
  }

  if (seq !== state.requestSeq || elements.sourceText.value !== text) return;

  if (response?.ok) {
    handleTranslationSuccess(response, text);
  } else if (response?.error?.code === 'ABORTED') {
    // 新请求已经接管界面，不需要展示取消错误。
  } else {
    handleTranslationFailure(
      response?.error || { code: 'UNKNOWN', message: '翻译失败，请稍后重试' },
      text,
    );
  }
}

function handleTranslationSuccess(response, text) {
  state.inFlight = false;
  state.translation = String(response.translation ?? '');
  state.translationForText = text;
  state.detectedLang =
    state.sourceLang === 'auto' ? normalizeLangCode(response.detectedSourceLang || '') : '';

  loadingBarHidden();
  elements.targetPane.removeAttribute('aria-busy');
  elements.emptyState.classList.remove('is-error', 'is-loading');
  renderResult(state.translation);
  updateDetectedLabel();
  updateSpeakButtons();

  const latency = Number(response.latencyMs) || 0;
  const statusText = response.cached
    ? '已缓存 · 即时'
    : latency > 0
      ? `${formatLatency(latency)} · 火山引擎`
      : '翻译完成 · 火山引擎';
  setStatus(statusText, {
    type: 'success',
    title: response.requestId ? `RequestId: ${response.requestId}` : '',
  });

  void loadPhonetics(text);
  void persistSession();
}

function handleTranslationFailure(error, text) {
  state.inFlight = false;
  loadingBarHidden();
  elements.targetPane.removeAttribute('aria-busy');
  const described = describeError(error);
  showError(described, error);
  if (elements.sourceText.value === text) scheduleSessionSave();
}

function showSameLanguageError() {
  state.requestSeq += 1;
  state.inFlight = false;
  hideLoadingUi();
  showError(
    describeError({
      code: 'SAME_LANGUAGE',
      message: '源语言和目标语言不能相同，请选择另一种目标语言。',
    }),
  );
}

function showError(described, rawError = null) {
  state.inFlight = false;
  state.translation = '';
  state.translationForText = '';
  state.detectedLang = '';
  loadingBarHidden();
  elements.targetPane.removeAttribute('aria-busy');
  elements.targetPane.classList.remove('has-result');
  elements.resultText.textContent = '';
  elements.emptyState.hidden = false;
  elements.emptyState.classList.remove('is-loading');
  elements.emptyState.classList.add('is-error');
  elements.emptyTitle.textContent = described.title;
  elements.emptyHint.textContent = described.message;
  elements.copyButton.disabled = true;
  updateDetectedLabel();
  updateSpeakButtons();

  const action = described.needsSettings
    ? { label: '去设置', onClick: openOptions }
    : described.code === 'SAME_LANGUAGE'
      ? { label: '交换语言', onClick: swapLanguages }
      : described.canRetry
        ? { label: '重试', onClick: () => void requestTranslation({ immediate: true }) }
        : null;

  setStatus(described.title, {
    type: 'error',
    title: buildErrorTitle(described, rawError),
    action,
  });

  if (described.needsSettings) {
    state.setupDismissed = false;
    updateSetupVisibility();
  }

  void persistSession();
}

function buildErrorTitle(described, rawError) {
  const parts = [described.message];
  if (described.code && described.code !== 'UNKNOWN') parts.push(`错误码 ${described.code}`);
  if (rawError?.requestId) parts.push(`RequestId ${rawError.requestId}`);
  return parts.join(' · ');
}

function formatLatency(latencyMs) {
  if (latencyMs < 1000) return `${Math.max(1, Math.round(latencyMs))} 毫秒`;
  return `${(latencyMs / 1000).toFixed(latencyMs < 10000 ? 2 : 1)} 秒`;
}

function setLoading(isLoading) {
  state.inFlight = isLoading;
  if (isLoading) {
    elements.loadingBar.hidden = false;
    elements.targetPane.setAttribute('aria-busy', 'true');
    elements.copyButton.disabled = true;
    setStatus('正在翻译…', { type: 'loading' });
    updateSpeakButtons();

    if (!state.translation) {
      elements.emptyState.hidden = false;
      elements.emptyState.classList.remove('is-error');
      elements.emptyState.classList.add('is-loading');
      elements.emptyTitle.textContent = '正在翻译…';
      elements.emptyHint.textContent = '正在调用火山引擎机器翻译';
    }
  } else {
    loadingBarHidden();
    elements.targetPane.removeAttribute('aria-busy');
    elements.emptyState.classList.remove('is-loading');
    if (!state.translation) {
      showDefaultEmptyState();
    }
  }
}

function hideLoadingUi() {
  state.inFlight = false;
  loadingBarHidden();
  elements.targetPane.removeAttribute('aria-busy');
  elements.emptyState.classList.remove('is-loading');
}

function loadingBarHidden() {
  elements.loadingBar.hidden = true;
  if (state.translation) elements.copyButton.disabled = false;
}

function renderResult(text) {
  elements.resultText.textContent = text;
  elements.targetPane.classList.toggle('has-result', Boolean(text));
  if (text) elements.emptyState.hidden = true;
  elements.copyButton.disabled = !text;
  elements.resultText.scrollTop = 0;
}

function invalidateResult() {
  state.translation = '';
  state.translationForText = '';
  hideLoadingUi();
  renderResult('');
  showDefaultEmptyState();
  updateSpeakButtons();
}

function showDefaultEmptyState() {
  elements.emptyState.hidden = false;
  elements.emptyState.classList.remove('is-error', 'is-loading');
  elements.emptyTitle.textContent = DEFAULT_EMPTY_TITLE;
  elements.emptyHint.textContent = DEFAULT_EMPTY_HINT;
}

/* ------------------------------------------------------------------ */
/* 输入与交互                                                          */
/* ------------------------------------------------------------------ */

function handleInput(event) {
  // 任何输入都让正在返回的旧请求失效，避免把旧译文贴到新文本上。
  state.requestSeq += 1;
  state.inFlight = false;
  state.ipaSeq += 1;
  hideIpa();
  cancelSpeech();
  hideLoadingUi();
  updateInputChrome();

  const text = elements.sourceText.value;
  if (!text.trim()) {
    state.detectedLang = '';
    updateDetectedLabel();
    state.translation = '';
    state.translationForText = '';
    renderResult('');
    showDefaultEmptyState();
    setStatus('输入文本后自动翻译');
    scheduleSessionSave();
    return;
  }

  if ([...text].length > MAX_TEXT_LENGTH) {
    state.detectedLang = '';
    updateDetectedLabel();
    showError(describeError({ code: 'TEXT_TOO_LONG' }));
    scheduleSessionSave();
    return;
  }

  if (!hasCredentials(state.settings)) {
    setStatus('配置 API 密钥后即可翻译', {
      action: { label: '去设置', onClick: openOptions },
    });
    scheduleSessionSave();
    return;
  }

  if (state.sourceLang !== 'auto' && state.sourceLang === state.targetLang) {
    showSameLanguageError();
    scheduleSessionSave();
    return;
  }

  if (state.detectedLang) {
    state.detectedLang = '';
    updateDetectedLabel();
  }

  // 如果之前展示的是错误，用户重新输入后先回到干净的占位状态。
  if (!state.translation || state.translationForText !== text) {
    if (elements.emptyState.classList.contains('is-error')) showDefaultEmptyState();
  }

  scheduleSessionSave();

  if (event?.isComposing || state.composing) return;
  scheduleTranslation(DEBOUNCE_MS);
}

function updateInputChrome() {
  updateCharCount();
  elements.clearButton.hidden = elements.sourceText.value.length === 0;
  updateSpeakButtons();
}

function updateCharCount() {
  const count = [...elements.sourceText.value].length;
  elements.charCount.textContent = `${count} / ${MAX_TEXT_LENGTH}`;
  elements.charCount.classList.toggle('is-near', count > MAX_TEXT_LENGTH * 0.9 && count <= MAX_TEXT_LENGTH);
  elements.charCount.classList.toggle('is-over', count > MAX_TEXT_LENGTH);
}

function updateDetectedLabel() {
  if (state.sourceLang === 'auto' && state.detectedLang) {
    const name = languageName(state.detectedLang);
    elements.detectedLabel.textContent = `检测到${name}`;
    elements.detectedLabel.title = `${name} · ${state.detectedLang}`;
  } else {
    elements.detectedLabel.textContent = '';
    elements.detectedLabel.title = '';
  }
}

function setStatus(text, { type = '', action = null, title = '' } = {}) {
  elements.statusLabel.textContent = text;
  elements.statusLabel.className = `status${type ? ` is-${type}` : ''}`;
  elements.statusLabel.title = title || '';

  if (action) {
    elements.statusAction.hidden = false;
    elements.statusAction.textContent = action.label;
    elements.statusAction.onclick = action.onClick;
  } else {
    elements.statusAction.hidden = true;
    elements.statusAction.textContent = '';
    elements.statusAction.onclick = null;
  }
}

function clearAll() {
  state.requestSeq += 1;
  state.ipaSeq += 1;
  state.inFlight = false;
  state.translation = '';
  state.translationForText = '';
  state.detectedLang = '';
  elements.sourceText.value = '';
  clearTimeout(state.debounceTimer);
  state.debounceTimer = 0;
  clearTimeout(state.sessionTimer);
  state.sessionTimer = 0;
  cancelSpeech();
  hideIpa();
  hideLoadingUi();
  updateInputChrome();
  renderResult('');
  showDefaultEmptyState();
  updateDetectedLabel();
  setStatus('输入文本后自动翻译');
  void clearLastSession().catch(() => {});
  focusSourceAtEnd();
}

function swapLanguages() {
  const oldDetected =
    state.sourceLang === 'auto' ? normalizeLangCode(state.detectedLang) : state.sourceLang;
  const oldTarget = state.targetLang;
  const nextSource = oldTarget;
  let nextTarget =
    oldDetected && isLanguageSupported(oldDetected, 'target')
      ? oldDetected
      : nextSource === 'en'
        ? 'zh'
        : 'en';

  if (nextSource === nextTarget) nextTarget = nextSource === 'en' ? 'zh' : 'en';

  const translated =
    state.translation && state.translationForText === elements.sourceText.value
      ? state.translation
      : '';

  if (translated) {
    elements.sourceText.value = translated;
    updateInputChrome();
  }

  state.sourceLang = nextSource;
  state.targetLang = nextTarget;
  state.detectedLang = '';
  state.requestSeq += 1;
  state.ipaSeq += 1;
  state.translation = '';
  state.translationForText = '';
  cancelSpeech();
  hideIpa();
  hideLoadingUi();
  renderLanguageLabels();
  renderResult('');
  showDefaultEmptyState();
  updateDetectedLabel();
  updateInputChrome();
  scheduleSessionSave();

  const text = elements.sourceText.value;
  if (!text.trim()) {
    setStatus('输入文本后自动翻译');
  } else if ([...text].length > MAX_TEXT_LENGTH) {
    showError(describeError({ code: 'TEXT_TOO_LONG' }));
    return;
  } else if (state.sourceLang !== 'auto' && state.sourceLang === state.targetLang) {
    showSameLanguageError();
    return;
  } else {
    scheduleTranslation(80);
  }

  elements.swapButton.classList.add('is-swapping');
  window.setTimeout(() => elements.swapButton.classList.remove('is-swapping'), 320);
  focusSourceAtEnd();
}

async function copyTranslation() {
  const text = state.translation;
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.append(helper);
    helper.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    helper.remove();
    if (!copied) {
      showToast('复制失败，请手动选择译文');
      return;
    }
  }

  showToast('已复制译文');
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 2200);
}

function focusSourceAtEnd() {
  if (!elements.setupOverlay.hidden) return;
  const length = elements.sourceText.value.length;
  elements.sourceText.focus({ preventScroll: true });
  try {
    elements.sourceText.setSelectionRange(length, length);
  } catch {
    // 某些环境不支持 setSelectionRange，忽略。
  }
}

/* ------------------------------------------------------------------ */
/* 设置状态                                                            */
/* ------------------------------------------------------------------ */

function updateSetupVisibility() {
  const configured = hasCredentials(state.settings);
  const shouldShow = !configured && !state.setupDismissed;
  const wasVisible = !elements.setupOverlay.hidden;

  elements.setupOverlay.hidden = !shouldShow;
  elements.translator.inert = shouldShow;

  if (shouldShow) {
    closeAllMenus();
    if (state.initialized) {
      requestAnimationFrame(() => elements.setupOpenOptions.focus({ preventScroll: true }));
    }
  } else if (wasVisible && state.initialized) {
    focusSourceAtEnd();
  }
}

async function openOptions() {
  state.skipClearOnHide = true;
  await keepPanelSession();
  try {
    await chrome.runtime.openOptionsPage();
  } catch {
    try {
      await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    } catch {
      showToast('无法打开设置页，请重新加载扩展');
    }
  } finally {
    window.setTimeout(() => {
      state.skipClearOnHide = false;
    }, 1200);
  }
}

function openKeyDocs() {
  void chrome.tabs
    .create({
      url: 'https://docs.volcengine.com/docs/machine-translation/46-get-the-key?lang=zh',
    })
    .catch(() => showToast('无法打开文档页面'));
}

/* ------------------------------------------------------------------ */
/* 朗读                                                                */
/* ------------------------------------------------------------------ */

function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  state.voices = window.speechSynthesis.getVoices();
  updateSpeakButtons();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    state.voices = window.speechSynthesis.getVoices();
    updateSpeakButtons();
  });
}

function voiceForLanguage(code) {
  const tag = speechTagFor(code).toLowerCase();
  if (!tag) return null;
  const normalize = (value) => String(value || '').toLowerCase().replace(/_/g, '-');
  const exact = state.voices.find((voice) => normalize(voice.lang) === tag);
  if (exact) return exact;
  const primary = tag.split('-')[0];
  return state.voices.find((voice) => normalize(voice.lang).split('-')[0] === primary) || null;
}

function updateSpeakButtons() {
  const speechAvailable = 'speechSynthesis' in window && state.voices.length > 0;
  const text = elements.sourceText.value.trim();
  const sourceCode = state.sourceLang === 'auto' ? state.detectedLang : state.sourceLang;
  const canSpeakSource = Boolean(speechAvailable && text && sourceCode && voiceForLanguage(sourceCode));
  elements.sourceSpeakButton.hidden = !canSpeakSource;

  const canSpeakTarget = Boolean(
    speechAvailable && state.translation && voiceForLanguage(state.targetLang),
  );
  elements.targetSpeakButton.hidden = !canSpeakTarget;
}

function speak(text, langCode, button) {
  const value = String(text || '').trim();
  if (!value) return;
  if (!('speechSynthesis' in window)) {
    showToast('当前浏览器不支持朗读');
    return;
  }

  if (state.speakingButton === button) {
    cancelSpeech();
    return;
  }

  const voice = voiceForLanguage(langCode);
  if (!voice) {
    showToast('系统未安装该语言的语音');
    return;
  }

  cancelSpeech();
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.voice = voice;
  utterance.lang = voice.lang || speechTagFor(langCode);
  utterance.rate = 0.95;
  utterance.pitch = 1;

  state.speakingButton = button;
  button.classList.add('is-speaking');
  button.setAttribute('aria-pressed', 'true');

  const clear = () => {
    if (state.speakingButton === button) state.speakingButton = null;
    button.classList.remove('is-speaking');
    button.removeAttribute('aria-pressed');
  };

  utterance.onend = clear;
  utterance.onerror = (event) => {
    clear();
    if (event.error !== 'interrupted' && event.error !== 'canceled') {
      showToast('朗读失败');
    }
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    clear();
    showToast('朗读失败');
  }
}

function cancelSpeech() {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // 忽略。
  }
  document.querySelectorAll('.is-speaking').forEach((element) => {
    element.classList.remove('is-speaking');
    element.removeAttribute('aria-pressed');
  });
  state.speakingButton = null;
}

/* ------------------------------------------------------------------ */
/* 音标                                                                */
/* ------------------------------------------------------------------ */

async function loadPhonetics(text) {
  state.ipaSeq += 1;
  const seq = state.ipaSeq;
  hideIpa();

  if (!isSingleEnglishWord(text)) return;
  const isEnglishSource =
    state.sourceLang === 'en' ||
    (state.sourceLang === 'auto' && normalizeLangCode(state.detectedLang) === 'en');
  if (!isEnglishSource) return;

  let response;
  try {
    response = await chrome.runtime.sendMessage({ type: 'phonetics', word: text.trim() });
  } catch {
    return;
  }

  if (seq !== state.ipaSeq || !response?.ok || !response.ipa) return;

  const raw = String(response.ipa).trim();
  if (!raw) return;
  const display = /^[/\[]/.test(raw) ? raw : `/${raw}/`;
  state.ipaWord = text.trim();
  elements.ipaChip.textContent = display;
  elements.ipaChip.title = `点击朗读 · ${display}`;
  elements.ipaChip.hidden = false;
}

function hideIpa() {
  elements.ipaChip.hidden = true;
  elements.ipaChip.textContent = '';
  elements.ipaChip.title = '点击朗读';
  state.ipaWord = '';
}

/* ------------------------------------------------------------------ */
/* 事件绑定                                                            */
/* ------------------------------------------------------------------ */

function bindEvents() {
  elements.settingsButton.addEventListener('click', () => void openOptions());
  elements.setupOpenOptions.addEventListener('click', () => void openOptions());
  elements.setupDocs.addEventListener('click', openKeyDocs);
  elements.setupDismiss.addEventListener('click', () => {
    state.setupDismissed = true;
    updateSetupVisibility();
    if (elements.sourceText.value.trim()) {
      setStatus('配置 API 密钥后即可翻译', {
        action: { label: '去设置', onClick: openOptions },
      });
    }
    focusSourceAtEnd();
  });

  elements.sourceText.addEventListener('input', handleInput);
  elements.sourceText.addEventListener('compositionstart', () => {
    state.composing = true;
    clearTimeout(state.debounceTimer);
    state.debounceTimer = 0;
  });
  elements.sourceText.addEventListener('compositionend', () => {
    state.composing = false;
    handleInput({ isComposing: false });
  });
  elements.sourceText.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(state.debounceTimer);
      state.debounceTimer = 0;
      void requestTranslation({ immediate: true });
    }
  });

  elements.clearButton.addEventListener('click', clearAll);
  elements.swapButton.addEventListener('click', swapLanguages);
  elements.copyButton.addEventListener('click', () => void copyTranslation());

  elements.sourceSpeakButton.addEventListener('click', () => {
    const sourceCode = state.sourceLang === 'auto' ? state.detectedLang : state.sourceLang;
    speak(elements.sourceText.value, sourceCode, elements.sourceSpeakButton);
  });
  elements.targetSpeakButton.addEventListener('click', () => {
    speak(state.translation, state.targetLang, elements.targetSpeakButton);
  });
  elements.ipaChip.addEventListener('click', () => {
    if (state.ipaWord) speak(state.ipaWord, 'en', elements.ipaChip);
  });

  window.addEventListener('pagehide', () => {
    cancelSpeech();
    if (state.settings.clearOnClose && !state.skipClearOnHide) {
      clearTimeout(state.sessionTimer);
      state.sessionTimer = 0;
      void clearLastSession().catch(() => {});
      return;
    }
    void persistSession();
  });
}
