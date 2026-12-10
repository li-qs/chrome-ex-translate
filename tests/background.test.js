import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvent, installFakeChrome, waitFor } from './fake-chrome.js';
import { PENDING_SELECTION_KEY, saveSettings } from '../lib/settings.js';

const fake = installFakeChrome();
await import('../background.js');

const fetchCalls = [];

function setFetch(handler) {
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return handler(url, init);
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sendMessage(message, sender = { id: fake.chrome.runtime.id }) {
  const listener = fake.events.onMessage.listeners[0];
  assert.ok(listener, 'background 应注册 onMessage 监听器');
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('sendMessage 超时')), 3000);
    const result = listener(message, sender, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
    if (result !== true) {
      clearTimeout(timer);
      resolve(result);
    }
  });
}

function createPanelPort(name = 'volc-panel') {
  return {
    name,
    onMessage: createEvent(),
    onDisconnect: createEvent(),
    sent: [],
    postMessage(message) {
      this.sent.push(message);
    },
    receive(message) {
      this.onMessage.listeners.forEach((listener) => listener(message));
    },
    disconnect() {
      this.onDisconnect.listeners.forEach((listener) => listener(this));
    },
  };
}

function connectPanelPort(port) {
  const listener = fake.events.onConnect.listeners[0];
  assert.ok(listener, 'background 应注册 onConnect 监听器');
  listener(port);
}

async function seedSession() {
  await fake.local.set({
    lastSession: {
      sourceLang: 'en',
      targetLang: 'zh',
      text: 'Hello',
      translation: '你好',
      detectedSourceLang: 'en',
      savedAt: Date.now(),
    },
  });
}

function translateResponse(translation, requestId = 'req-test') {
  return jsonResponse({
    ResponseMetadata: { RequestId: requestId, Action: 'TranslateText' },
    TranslationList: [
      {
        Translation: translation,
        DetectedSourceLanguage: 'en',
      },
    ],
  });
}

test('安装时创建划词翻译右键菜单', async () => {
  fake.events.onInstalled.listeners.forEach((listener) => listener({ reason: 'update' }));
  await waitFor(() => fake.calls.contextMenusCreate.length > 0);
  const menu = fake.calls.contextMenusCreate.at(-1);
  assert.equal(menu.id, 'volc-translate-selection');
  assert.equal(menu.title, '翻译“%s”');
  assert.deepEqual(menu.contexts, ['selection']);
});

test('点击右键菜单会写入待翻译文本并打开弹窗', async () => {
  await fake.session.remove(PENDING_SELECTION_KEY);
  fake.events.onContextClicked.listeners[0](
    {
      menuItemId: 'volc-translate-selection',
      selectionText: 'Hello world',
    },
    { url: 'https://example.com/article', title: 'Example' },
  );

  const pending = await waitFor(() => fake.session.data.get(PENDING_SELECTION_KEY));
  assert.equal(pending.text, 'Hello world');
  assert.equal(pending.truncated, false);
  assert.equal(pending.pageUrl, 'https://example.com/article');
  assert.equal(pending.pageTitle, 'Example');
  assert.equal(typeof pending.id, 'string');
  await waitFor(() => fake.calls.openPopup === 1);
});

test('划词文本超过 5000 字符时截断并标记', async () => {
  await fake.session.remove(PENDING_SELECTION_KEY);
  fake.events.onContextClicked.listeners[0](
    {
      menuItemId: 'volc-translate-selection',
      selectionText: 'a'.repeat(5005),
    },
    { url: 'https://example.com', title: 'Long' },
  );

  const pending = await waitFor(() => fake.session.data.get(PENDING_SELECTION_KEY));
  assert.equal([...pending.text].length, 5000);
  assert.equal(pending.truncated, true);
});

test('翻译消息返回译文并缓存相同请求', async () => {
  await saveSettings({
    accessKeyId: 'AKLTtestaccesskeyid0001',
    secretAccessKey: 'c2VjcmV0LXRlc3Qta2V5LTAwMDE=',
    defaultTargetLang: 'zh',
  });
  fetchCalls.length = 0;
  setFetch(async () => translateResponse('你好，世界', 'req-translate-1'));

  const first = await sendMessage({
    type: 'translate',
    clientId: 'client-a',
    text: 'Hello world',
    sourceLang: 'auto',
    targetLang: 'zh',
  });

  assert.equal(first.ok, true);
  assert.equal(first.translation, '你好，世界');
  assert.equal(first.detectedSourceLang, 'en');
  assert.equal(first.requestId, 'req-translate-1');
  assert.equal(first.cached, false);
  assert.equal(fetchCalls.length, 1);

  const requestBody = JSON.parse(fetchCalls[0].init.body);
  assert.deepEqual(requestBody, { TargetLanguage: 'zh', TextList: ['Hello world'] });

  const second = await sendMessage({
    type: 'translate',
    clientId: 'client-b',
    text: 'Hello world',
    sourceLang: 'auto',
    targetLang: 'zh',
  });
  assert.equal(second.ok, true);
  assert.equal(second.cached, true);
  assert.equal(fetchCalls.length, 1);
});

test('相同文本但不同语言不复用缓存', async () => {
  fetchCalls.length = 0;
  setFetch(async () => translateResponse('こんにちは', 'req-ja'));
  const result = await sendMessage({
    type: 'translate',
    clientId: 'client-c',
    text: 'Hello world',
    sourceLang: 'auto',
    targetLang: 'ja',
  });
  assert.equal(result.ok, true);
  assert.equal(fetchCalls.length, 1);
  const body = JSON.parse(fetchCalls[0].init.body);
  assert.equal(body.TargetLanguage, 'ja');
});

test('没有密钥时返回 NO_KEYS 且不发请求', async () => {
  fake.local.data.clear();
  fetchCalls.length = 0;
  setFetch(async () => translateResponse('不应调用'));

  const result = await sendMessage({
    type: 'translate',
    clientId: 'client-no-keys',
    text: 'A brand new sentence',
    sourceLang: 'auto',
    targetLang: 'zh',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NO_KEYS');
  assert.equal(fetchCalls.length, 0);
});

test('接口错误透传 code 与 RequestId', async () => {
  await saveSettings({
    accessKeyId: 'AKLTbad',
    secretAccessKey: 'bad',
    defaultTargetLang: 'zh',
  });
  setFetch(async () =>
    jsonResponse({
      ResponseMetadata: {
        RequestId: 'req-bad-sign',
        Error: { Code: '100010', Message: 'Signature does not match' },
      },
    }),
  );

  const result = await sendMessage({
    type: 'translate',
    clientId: 'client-error',
    text: 'Another unique sentence',
    sourceLang: 'auto',
    targetLang: 'zh',
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, '100010');
  assert.equal(result.error.requestId, 'req-bad-sign');
});

test('校验密钥消息使用 Hello 英译中', async () => {
  fetchCalls.length = 0;
  setFetch(async () => translateResponse('你好', 'req-validate'));
  const result = await sendMessage({
    type: 'validateCredentials',
    accessKeyId: 'AKLTvalidate',
    secretAccessKey: 'secret',
  });
  assert.equal(result.ok, true);
  assert.equal(result.translation, '你好');
  assert.equal(result.requestId, 'req-validate');
  const body = JSON.parse(fetchCalls[0].init.body);
  assert.deepEqual(body, { SourceLanguage: 'en', TargetLanguage: 'zh', TextList: ['Hello'] });
});

test('音标查询返回 IPA 并缓存', async () => {
  fetchCalls.length = 0;
  setFetch(async () =>
    jsonResponse([
      {
        word: 'hello',
        phonetic: '/həˈləʊ/',
        phonetics: [{ text: '/həˈləʊ/' }, { text: '/hɛˈloʊ/' }],
      },
    ]),
  );

  const first = await sendMessage({ type: 'phonetics', word: 'hello' });
  assert.equal(first.ok, true);
  assert.equal(first.ipa, '/həˈləʊ/');
  assert.equal(fetchCalls.length, 1);

  const second = await sendMessage({ type: 'phonetics', word: 'hello' });
  assert.equal(second.ok, true);
  assert.equal(second.ipa, '/həˈləʊ/');
  assert.equal(fetchCalls.length, 1);
});

test('非单个英文单词不查询音标', async () => {
  fetchCalls.length = 0;
  setFetch(async () => jsonResponse([]));
  const result = await sendMessage({ type: 'phonetics', word: 'hello world' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'NO_PHONETIC');
  assert.equal(fetchCalls.length, 0);
});

test('拒绝来自其他扩展的消息', () => {
  const listener = fake.events.onMessage.listeners[0];
  let called = false;
  const result = listener({ type: 'translate', text: 'Hello' }, { id: 'someone-else' }, () => {
    called = true;
  });
  assert.equal(result, false);
  assert.equal(called, false);
});


test('面板关闭时自动清空会移除本地会话', async () => {
  await saveSettings({
    accessKeyId: 'AKLTtestaccesskeyid0001',
    secretAccessKey: 'secret',
    clearOnClose: true,
  });
  await seedSession();
  const port = createPanelPort();
  connectPanelPort(port);
  port.disconnect();
  await waitFor(() => !fake.local.data.has('lastSession'));
  assert.equal(fake.local.data.has('lastSession'), false);
});

test('打开设置页前保留会话，不触发关闭清空', async () => {
  await saveSettings({
    accessKeyId: 'AKLTtestaccesskeyid0001',
    secretAccessKey: 'secret',
    clearOnClose: true,
  });
  await seedSession();
  const port = createPanelPort();
  connectPanelPort(port);
  port.receive({ type: 'keep-session' });
  assert.equal(port.sent.at(-1)?.type, 'keep-ack');
  port.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(fake.local.data.has('lastSession'), true);
});

test('关闭自动清空时面板关闭保留会话', async () => {
  await saveSettings({
    accessKeyId: 'AKLTtestaccesskeyid0001',
    secretAccessKey: 'secret',
    clearOnClose: false,
  });
  await seedSession();
  const port = createPanelPort();
  connectPanelPort(port);
  port.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(fake.local.data.has('lastSession'), true);
});
