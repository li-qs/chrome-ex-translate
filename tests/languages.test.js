import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_LANGUAGE,
  COMMON_CODES,
  LANGUAGES,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
  getLanguage,
  isLanguageSupported,
  isSingleEnglishWord,
  languageName,
  normalizeLangCode,
  speechTagFor,
} from '../lib/languages.js';

test('语言表覆盖常用语言并保持唯一 code', () => {
  assert.equal(AUTO_LANGUAGE.code, 'auto');
  assert.equal(AUTO_LANGUAGE.auto, true);
  assert.ok(LANGUAGES.length >= 120);
  const codes = LANGUAGES.map((language) => language.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of ['zh', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'ar']) {
    assert.ok(codes.includes(code), `缺少语言 ${code}`);
  }
});

test('源语言包含 128 种，目标语言排除仅译入中文的语言', () => {
  assert.equal(SOURCE_LANGUAGES.length, 128);
  assert.equal(TARGET_LANGUAGES.length, 123);
  assert.ok(!SOURCE_LANGUAGES.some((language) => language.code === 'sk'));
  for (const code of ['bo', 'nan', 'wuu', 'yue', 'cmn', 'ug']) {
    assert.ok(!TARGET_LANGUAGES.some((language) => language.code === code), `${code} 不应作为目标语言`);
  }
});

test('常用语言位于列表前部且顺序稳定', () => {
  assert.equal(COMMON_CODES.length, 20);
  assert.equal(COMMON_CODES[0], 'zh');
  const firstTwenty = TARGET_LANGUAGES.slice(0, 20).map((language) => language.code);
  assert.deepEqual(new Set(firstTwenty), new Set(COMMON_CODES));
});

test('normalizeLangCode 兼容下划线与大小写', () => {
  assert.equal(normalizeLangCode('zh_Hant'), 'zh-Hant');
  assert.equal(normalizeLangCode('  EN  '), 'en');
  assert.equal(normalizeLangCode('zh-hant-tw'), 'zh-Hant-tw');
  assert.equal(normalizeLangCode('auto'), 'auto');
  assert.equal(normalizeLangCode(''), '');
});

test('languageName / getLanguage 返回中文名与英文名', () => {
  assert.equal(languageName('zh'), '中文（简体）');
  assert.equal(languageName('en'), '英语');
  assert.equal(languageName('en', 'en'), 'English');
  assert.equal(getLanguage('ja')?.zh, '日语');
  assert.equal(getLanguage('not-a-language'), null);
});

test('isLanguageSupported 区分源语言和目标语言', () => {
  assert.equal(isLanguageSupported('en', 'source'), true);
  assert.equal(isLanguageSupported('en', 'target'), true);
  assert.equal(isLanguageSupported('sk', 'source'), false);
  assert.equal(isLanguageSupported('bo', 'target'), false);
  assert.equal(isLanguageSupported('bo', 'source'), true);
  assert.equal(isLanguageSupported('auto', 'target'), false);
});

test('speechTagFor 提供 BCP-47 语音标签', () => {
  assert.equal(speechTagFor('en'), 'en-US');
  assert.equal(speechTagFor('zh'), 'zh-CN');
  assert.equal(speechTagFor('zh-Hant'), 'zh-TW');
  assert.equal(speechTagFor('ja'), 'ja-JP');
});

test('isSingleEnglishWord 只接受单个英文单词', () => {
  assert.equal(isSingleEnglishWord('hello'), true);
  assert.equal(isSingleEnglishWord("don't"), true);
  assert.equal(isSingleEnglishWord('hello world'), false);
  assert.equal(isSingleEnglishWord('hello!'), false);
  assert.equal(isSingleEnglishWord('中文'), false);
  assert.equal(isSingleEnglishWord('a'.repeat(61)), false);
});
