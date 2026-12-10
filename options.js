import {
  COMMON_CODES,
  TARGET_LANGUAGES,
  isLanguageSupported,
} from './lib/languages.js';
import {
  DEFAULT_SETTINGS,
  getSettings,
  hasCredentials,
  maskKey,
  sanitizeSettings,
  saveSettings,
} from './lib/settings.js';
import { describeError } from './lib/errors.js';

const elements = {
  form: document.getElementById('settingsForm'),
  accessKeyId: document.getElementById('accessKeyId'),
  secretAccessKey: document.getElementById('secretAccessKey'),
  defaultTargetLang: document.getElementById('defaultTargetLang'),
  clearOnClose: document.getElementById('clearOnClose'),
  preferenceState: document.getElementById('preferenceState'),
  saveButton: document.getElementById('saveButton'),
  validateButton: document.getElementById('validateButton'),
  saveState: document.getElementById('saveState'),
  configChip: document.getElementById('configChip'),
  message: document.getElementById('message'),
  messageTitle: document.getElementById('messageTitle'),
  messageDetail: document.getElementById('messageDetail'),
  messageIcon: document.querySelector('#message .message-icon use'),
  validationResult: document.getElementById('validationResult'),
  validationBadge: document.getElementById('validationBadge'),
  validationBadgeText: document.getElementById('validationBadgeText'),
  validationBadgeIcon: document.querySelector('#validationBadge use'),
  validationLatency: document.getElementById('validationLatency'),
  validationSample: document.getElementById('validationSample'),
  validationMeta: document.getElementById('validationMeta'),
};

let initialSettings = { ...DEFAULT_SETTINGS };
let currentClearOnClose = DEFAULT_SETTINGS.clearOnClose;
let busy = false;
let clearOnCloseSeq = 0;
let defaultLangSeq = 0;
let preferenceTimer = 0;
let settingsWriteChain = Promise.resolve();

void initialize();

async function initialize() {
  populateTargetLanguages();

  try {
    const settings = await getSettings();
    elements.accessKeyId.value = settings.accessKeyId;
    elements.secretAccessKey.value = settings.secretAccessKey;
    elements.defaultTargetLang.value = isLanguageSupported(settings.defaultTargetLang, 'target')
      ? settings.defaultTargetLang
      : DEFAULT_SETTINGS.defaultTargetLang;
    currentClearOnClose = settings.clearOnClose;
    syncClearOnClose(currentClearOnClose);
    initialSettings = serializeForm(settings);
    renderConfigChip(settings);
  } catch (error) {
    console.error('[火山翻译] 读取设置失败', error);
    showMessage('error', '无法读取设置', '请关闭设置页后重新打开，或重新加载扩展。');
  }

  bindEvents();
  updateDirtyState();
}

function populateTargetLanguages() {
  const select = elements.defaultTargetLang;
  select.replaceChildren();

  const commonCodes = new Set(COMMON_CODES);
  const common = TARGET_LANGUAGES.filter((language) => commonCodes.has(language.code));
  const commonSet = new Set(common.map((language) => language.code));
  const others = TARGET_LANGUAGES.filter((language) => !commonSet.has(language.code));

  select.append(createLanguageGroup('常用', common));
  select.append(createLanguageGroup('全部', others));
  select.value = DEFAULT_SETTINGS.defaultTargetLang;
}

function createLanguageGroup(label, languages) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const language of languages) {
    const option = document.createElement('option');
    option.value = language.code;
    option.textContent = `${language.zh} · ${language.en}`;
    group.append(option);
  }
  return group;
}

function bindEvents() {
  elements.form.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleSave();
  });

  elements.validateButton.addEventListener('click', () => void handleValidate());
  for (const eventName of ['copy', 'cut', 'dragstart']) {
    elements.secretAccessKey.addEventListener(eventName, (event) => event.preventDefault());
  }
  elements.form.addEventListener('input', updateDirtyState);
  elements.form.addEventListener('change', updateDirtyState);

  elements.defaultTargetLang.addEventListener('change', () => {
    void handleDefaultTargetLangChange(elements.defaultTargetLang.value);
  });

  elements.clearOnClose.addEventListener('change', () => {
    void handleClearOnCloseChange(elements.clearOnClose.checked);
  });
}

function writeSettings(patch) {
  const run = settingsWriteChain.then(async () => {
    const current = await getSettings();
    return saveSettings({ ...current, ...patch });
  });
  settingsWriteChain = run.catch(() => {});
  return run;
}

function syncClearOnClose(value) {
  elements.clearOnClose.checked = value;
}

function showPreferenceState(text, isError = false) {
  clearTimeout(preferenceTimer);
  elements.preferenceState.textContent = text;
  elements.preferenceState.classList.toggle('is-error', isError);
  elements.preferenceState.classList.add('is-visible');
  preferenceTimer = window.setTimeout(() => {
    elements.preferenceState.classList.remove('is-visible');
  }, 1800);
}

function clearPreferenceState() {
  clearTimeout(preferenceTimer);
  elements.preferenceState.textContent = '';
  elements.preferenceState.classList.remove('is-visible', 'is-error');
}

async function handleDefaultTargetLangChange(next) {
  if (busy || next === initialSettings.defaultTargetLang) return;
  if (!isLanguageSupported(next, 'target')) {
    elements.defaultTargetLang.value = initialSettings.defaultTargetLang;
    return;
  }

  const previous = initialSettings.defaultTargetLang;
  const seq = (defaultLangSeq += 1);

  try {
    const saved = await writeSettings({ defaultTargetLang: next });
    if (seq !== defaultLangSeq) return;
    initialSettings = { ...initialSettings, defaultTargetLang: saved.defaultTargetLang };
    elements.defaultTargetLang.value = saved.defaultTargetLang;
    updateDirtyState();
    clearPreferenceState();
  } catch (error) {
    if (seq !== defaultLangSeq) return;
    elements.defaultTargetLang.value = previous;
    showPreferenceState('保存失败', true);
    console.error('[火山翻译] 保存默认目标语言失败', error);
  }
}

async function handleClearOnCloseChange(next) {
  if (next === currentClearOnClose || busy) {
    syncClearOnClose(currentClearOnClose);
    return;
  }

  const previous = currentClearOnClose;
  currentClearOnClose = next;
  syncClearOnClose(next);
  const seq = (clearOnCloseSeq += 1);

  try {
    const saved = await writeSettings({ clearOnClose: next });
    if (seq !== clearOnCloseSeq) return;
    currentClearOnClose = saved.clearOnClose;
    syncClearOnClose(currentClearOnClose);
    clearPreferenceState();
  } catch (error) {
    if (seq !== clearOnCloseSeq) return;
    currentClearOnClose = previous;
    syncClearOnClose(previous);
    showPreferenceState('保存失败', true);
    console.error('[火山翻译] 保存关闭时清空设置失败', error);
  }
}

async function handleSave() {
  if (busy) return;

  const values = readForm();
  const hasAccessKey = Boolean(values.accessKeyId);
  const hasSecretKey = Boolean(values.secretAccessKey);
  if (hasAccessKey !== hasSecretKey) {
    showMessage(
      'error',
      '密钥不完整',
      hasAccessKey ? '请继续填写 Secret Access Key。' : '请继续填写 Access Key ID。',
    );
    (hasAccessKey ? elements.secretAccessKey : elements.accessKeyId).focus();
    return;
  }

  if (!isLanguageSupported(values.defaultTargetLang, 'target')) {
    showMessage('error', '目标语言无效', '请重新选择默认目标语言。');
    return;
  }

  setBusy(true);
  setButtonBusy(elements.saveButton, true, '保存中…');

  try {
    const saved = await writeSettings(values);
    initialSettings = serializeForm(saved);
    renderConfigChip(saved);

    if (hasCredentials(saved)) {
      showMessage(
        'success',
        '设置已保存',
        `已保存 ${maskKey(saved.accessKeyId)}。打开扩展弹窗即可开始翻译。`,
      );
    } else {
      showMessage('success', '密钥已清除', '翻译功能将不可用，随时可以重新填写密钥。');
    }
  } catch (error) {
    console.error('[火山翻译] 保存设置失败', error);
    showMessage('error', '保存失败', '浏览器拒绝了写入操作，请重新加载扩展后再试。');
  } finally {
    setBusy(false);
    setButtonBusy(elements.saveButton, false, '保存设置');
    updateDirtyState();
  }
}

async function handleValidate() {
  if (busy) return;

  const values = readForm();
  if (!values.accessKeyId || !values.secretAccessKey) {
    showMessage('error', '请先填写完整密钥', '需要同时填写 Access Key ID 和 Secret Access Key。');
    (values.accessKeyId ? elements.secretAccessKey : elements.accessKeyId).focus();
    return;
  }

  hideMessage();
  hideValidation();
  setBusy(true);
  setButtonBusy(elements.validateButton, true, '验证中…');

  const startedAt = performance.now();
  let response;
  try {
    response = await chrome.runtime.sendMessage({
      type: 'validateCredentials',
      accessKeyId: values.accessKeyId,
      secretAccessKey: values.secretAccessKey,
    });
  } catch (error) {
    response = {
      ok: false,
      error: {
        code: 'NETWORK',
        message: '扩展后台没有响应，请重新加载扩展后再试。',
      },
    };
  } finally {
    const elapsed = performance.now() - startedAt;
    if (response?.ok) {
      renderValidationSuccess(response, elapsed);
    } else {
      renderValidationError(response?.error);
    }
    setBusy(false);
    setButtonBusy(elements.validateButton, false, '验证密钥');
    updateDirtyState();
  }
}

function renderValidationSuccess(response, elapsedMs) {
  const latency = Number(response.latencyMs) || elapsedMs;
  const translation = String(response.translation || '').trim();

  elements.validationResult.hidden = false;
  elements.validationResult.classList.remove('is-error');
  elements.validationBadgeText.textContent = '连接成功';
  elements.validationBadgeIcon.setAttribute('href', '#i-check');
  elements.validationLatency.textContent = `${formatLatency(latency)} · 火山引擎`;

  const source = document.createElement('span');
  source.className = 'sample-source';
  source.textContent = 'Hello';

  const arrow = document.createElement('span');
  arrow.className = 'sample-arrow';
  arrow.textContent = '→';

  const target = document.createElement('span');
  target.className = 'sample-target';
  target.textContent = translation || '（接口返回了空译文）';

  elements.validationSample.replaceChildren(source, arrow, target);
  elements.validationMeta.textContent = [
    response.requestId ? `RequestId: ${response.requestId}` : '',
    '密钥有效。点击“保存设置”后生效。',
  ]
    .filter(Boolean)
    .join(' · ');
}

function renderValidationError(error) {
  const described = describeError(error || { code: 'UNKNOWN', message: '验证失败' });

  elements.validationResult.hidden = false;
  elements.validationResult.classList.add('is-error');
  elements.validationBadgeText.textContent = '连接失败';
  elements.validationBadgeIcon.setAttribute('href', '#i-alert');
  elements.validationLatency.textContent = '';
  elements.validationSample.textContent = `${described.title}：${described.message}`;

  const meta = [];
  if (described.code && described.code !== 'UNKNOWN') meta.push(`错误码 ${described.code}`);
  if (described.requestId) meta.push(`RequestId ${described.requestId}`);
  if (described.needsSettings) meta.push('请检查密钥与控制台权限');
  elements.validationMeta.textContent = meta.join(' · ');
}

function readForm() {
  // 只返回表单里实际存在的字段；清空开关是独立的即时设置，
  // 不能通过 sanitizeSettings 的默认值在保存密钥时被顺手覆盖。
  return {
    accessKeyId: elements.accessKeyId.value,
    secretAccessKey: elements.secretAccessKey.value,
    defaultTargetLang: elements.defaultTargetLang.value,
  };
}

function serializeForm(settings) {
  const values = sanitizeSettings(settings);
  return {
    accessKeyId: values.accessKeyId,
    secretAccessKey: values.secretAccessKey,
    defaultTargetLang: values.defaultTargetLang,
  };
}

function updateDirtyState() {
  if (busy) {
    elements.saveState.hidden = true;
    return;
  }
  const current = serializeForm(readForm());
  const dirty =
    current.accessKeyId !== initialSettings.accessKeyId ||
    current.secretAccessKey !== initialSettings.secretAccessKey ||
    current.defaultTargetLang !== initialSettings.defaultTargetLang;
  elements.saveState.hidden = !dirty;
}

function renderConfigChip(settings) {
  const configured = hasCredentials(settings);
  elements.configChip.hidden = false;
  elements.configChip.textContent = configured
    ? `已配置 · ${maskKey(settings.accessKeyId)}`
    : '未配置';
  elements.configChip.classList.toggle('is-configured', configured);
  elements.configChip.title = configured
    ? `Access Key ID：${maskKey(settings.accessKeyId)}`
    : '尚未保存 API 密钥';
}

function showMessage(kind, title, detail) {
  elements.message.hidden = false;
  elements.message.classList.toggle('is-error', kind === 'error');
  elements.messageIcon.setAttribute('href', kind === 'error' ? '#i-alert' : '#i-check');
  elements.messageTitle.textContent = title;
  elements.messageDetail.textContent = detail || '';
}

function hideMessage() {
  elements.message.hidden = true;
}

function hideValidation() {
  elements.validationResult.hidden = true;
}

function setBusy(value) {
  busy = value;
  elements.accessKeyId.disabled = value;
  elements.secretAccessKey.disabled = value;
  elements.defaultTargetLang.disabled = value;
  elements.clearOnClose.disabled = value;
  elements.saveButton.disabled = value;
  elements.validateButton.disabled = value;
  if (value) elements.saveState.hidden = true;
}

function setButtonBusy(button, isBusy, label) {
  button.disabled = isBusy;
  const labelElement = button.querySelector('.button-label');
  if (labelElement) labelElement.textContent = label;
}

function formatLatency(latencyMs) {
  if (latencyMs < 1000) return `${Math.max(1, Math.round(latencyMs))} 毫秒`;
  return `${(latencyMs / 1000).toFixed(latencyMs < 10000 ? 2 : 1)} 秒`;
}
