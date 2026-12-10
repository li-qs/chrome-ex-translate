import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeChrome } from './fake-chrome.js';
import {
  DEFAULT_SETTINGS,
  clearLastSession,
  getLastSession,
  getSettings,
  hasCredentials,
  LAST_SESSION_KEY,
  maskKey,
  saveLastSession,
  saveSettings,
  sanitizeSettings,
} from '../lib/settings.js';

const fake = installFakeChrome();

test('默认设置为空密钥、目标语言中文', async () => {
  fake.local.data.clear();
  const settings = await getSettings();
  assert.deepEqual(settings, DEFAULT_SETTINGS);
  assert.equal(hasCredentials(settings), false);
});

test('保存设置会裁剪空白并只保留白名单字段', async () => {
  const saved = await saveSettings({
    accessKeyId: '  AKLTxxx  ',
    secretAccessKey: '  secret  ',
    defaultTargetLang: 'ja',
    extra: 'ignored',
  });
  assert.deepEqual(saved, {
    accessKeyId: 'AKLTxxx',
    secretAccessKey: 'secret',
    defaultTargetLang: 'ja',
    clearOnClose: true,
  });
  assert.deepEqual(await getSettings(), saved);
});

test('sanitizeSettings 对非法目标语言回退到 zh', () => {
  assert.equal(sanitizeSettings({ defaultTargetLang: 'not-exist' }).defaultTargetLang, 'zh');
  assert.equal(sanitizeSettings({}).defaultTargetLang, 'zh');
});

test('sanitizeSettings 只接受布尔类型的关闭时清空设置', () => {
  assert.equal(sanitizeSettings({}).clearOnClose, true);
  assert.equal(sanitizeSettings({ clearOnClose: false }).clearOnClose, false);
  assert.equal(sanitizeSettings({ clearOnClose: true }).clearOnClose, true);
  assert.equal(sanitizeSettings({ clearOnClose: 'yes' }).clearOnClose, true);
  assert.equal(sanitizeSettings({ clearOnClose: 0 }).clearOnClose, true);
});

test('旧版 clearMode 设置可迁移为 clearOnClose', async () => {
  fake.local.data.set('settings', { clearMode: 'on-open' });
  assert.equal((await getSettings()).clearOnClose, false);
  fake.local.data.set('settings', { clearMode: 'on-close' });
  assert.equal((await getSettings()).clearOnClose, true);
  fake.local.data.set('settings', {});
  assert.equal((await getSettings()).clearOnClose, true);
});

test('密钥掩码在短密钥时也不会泄露', () => {
  assert.equal(maskKey(''), '');
  assert.equal(maskKey('AKLT1234567890'), 'AKLT••••7890');
  assert.equal(maskKey('abc').includes('abc'), false);
});

test('上次会话会截断超大文本和译文', async () => {
  fake.local.data.delete(LAST_SESSION_KEY);
  await saveLastSession({
    sourceLang: 'en',
    targetLang: 'zh',
    text: 'a'.repeat(6000),
    translation: 'b'.repeat(25000),
    detectedSourceLang: 'en',
  });
  const session = await getLastSession();
  assert.equal([...session.text].length, 5000);
  assert.equal([...session.translation].length, 20000);
  assert.equal(typeof session.savedAt, 'number');
});

test('clearLastSession 清空会话', async () => {
  await saveLastSession({ text: 'hello', translation: '你好' });
  await clearLastSession();
  assert.equal(await getLastSession(), null);
});
