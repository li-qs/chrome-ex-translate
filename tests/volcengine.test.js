import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TEXT_LENGTH,
  VolcengineError,
  createSignedRequest,
  translateText,
  validateCredentials,
} from '../lib/volcengine.js';

const ACCESS_KEY_ID = 'AKLTtestaccesskeyid0001';
const SECRET_ACCESS_KEY = 'c2VjcmV0LXRlc3Qta2V5LTAwMDE=';
const FIXED_NOW = new Date('2026-12-10T10:30:00Z');

// 该向量由火山引擎官方 Python SDK 的 SignerV4 在相同时间/请求体下生成。
const OFFICIAL_SIGNATURE = '003228def709268b815341daf566f02b822f7f79c44f85a2b77e31c918d10fe3';
const OFFICIAL_PAYLOAD_HASH = 'd7f64ec059e4895d729573e22e47c9c2164a3aa38a809453ff314533935103ea';

function successPayload({ translation = '你好', detected = 'en', requestId = 'req-1' } = {}) {
  return {
    ResponseMetadata: { RequestId: requestId, Action: 'TranslateText', Version: '2020-06-01' },
    TranslationList: [
      {
        Translation: translation,
        DetectedSourceLanguage: detected,
        Extra: {},
      },
    ],
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('签名与官方 Volcengine SDK 的测试向量一致', async () => {
  const signed = await createSignedRequest({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    body: { TargetLanguage: 'zh', TextList: ['Hello'] },
    now: FIXED_NOW,
  });

  assert.equal(signed.debug.xDate, '20261210T103000Z');
  assert.equal(signed.debug.shortDate, '20261210');
  assert.equal(signed.debug.payloadHash, OFFICIAL_PAYLOAD_HASH);
  assert.equal(signed.debug.signature, OFFICIAL_SIGNATURE);
  assert.equal(
    signed.headers.Authorization,
    `HMAC-SHA256 Credential=${ACCESS_KEY_ID}/20261210/cn-north-1/translate/request, ` +
      `SignedHeaders=content-type;host;x-content-sha256;x-date, Signature=${OFFICIAL_SIGNATURE}`,
  );
  assert.equal(
    signed.url,
    'https://translate.volcengineapi.com/?Action=TranslateText&Version=2020-06-01',
  );
});

test('规范请求在签名头与请求体哈希之间有一个空行', async () => {
  const signed = await createSignedRequest({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    body: { TargetLanguage: 'zh', TextList: ['Hello'] },
    now: FIXED_NOW,
  });

  assert.match(
    signed.debug.canonicalRequest,
    /x-date:20261210T103000Z\n\ncontent-type;host;x-content-sha256;x-date\n/,
  );
  assert.equal(signed.init.method, 'POST');
  assert.equal(signed.init.headers['Content-Type'], 'application/json');
  assert.equal(signed.init.headers['X-Date'], '20261210T103000Z');
});

test('自动检测语言时不发送 SourceLanguage', async () => {
  const calls = [];
  const result = await translateText({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    text: 'Hello world',
    targetLang: 'zh',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(successPayload({ translation: '你好，世界' }));
    },
    now: FIXED_NOW,
  });

  assert.equal(calls.length, 1);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body, { TargetLanguage: 'zh', TextList: ['Hello world'] });
  assert.equal(result.translation, '你好，世界');
  assert.equal(result.detectedSourceLang, 'en');
  assert.equal(result.requestId, 'req-1');
  assert.equal(typeof result.latencyMs, 'number');
});

test('手动指定源语言时发送 SourceLanguage', async () => {
  let body;
  await translateText({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    text: 'Hello',
    sourceLang: 'en',
    targetLang: 'zh',
    fetchImpl: async (_url, init) => {
      body = JSON.parse(init.body);
      return jsonResponse(successPayload());
    },
    now: FIXED_NOW,
  });

  assert.deepEqual(body, { SourceLanguage: 'en', TargetLanguage: 'zh', TextList: ['Hello'] });
});

test('拒绝空文本、超长文本和缺少目标语言', async () => {
  const base = {
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    targetLang: 'zh',
    fetchImpl: async () => {
      throw new Error('不应该发起请求');
    },
  };

  await assert.rejects(
    () => translateText({ ...base, text: '   ' }),
    (error) => error instanceof VolcengineError && error.code === 'EMPTY_TEXT',
  );
  await assert.rejects(
    () => translateText({ ...base, text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }),
    (error) => error instanceof VolcengineError && error.code === 'TEXT_TOO_LONG',
  );
  await assert.rejects(
    () => translateText({ ...base, text: 'Hello', targetLang: '' }),
    (error) => error instanceof VolcengineError && error.code === 'NO_TARGET_LANGUAGE',
  );
});

test('缺少密钥时抛出 NO_KEYS', async () => {
  await assert.rejects(
    () =>
      translateText({
        accessKeyId: '',
        secretAccessKey: '',
        text: 'Hello',
        targetLang: 'zh',
        fetchImpl: async () => jsonResponse(successPayload()),
      }),
    (error) => error.code === 'NO_KEYS',
  );
});

test('解析网关错误与 RequestId', async () => {
  await assert.rejects(
    () =>
      translateText({
        accessKeyId: ACCESS_KEY_ID,
        secretAccessKey: SECRET_ACCESS_KEY,
        text: 'Hello',
        targetLang: 'zh',
        fetchImpl: async () =>
          jsonResponse({
            ResponseMetadata: {
              RequestId: 'req-signature',
              Error: { Code: '100010', Message: 'Signature does not match' },
            },
          }),
      }),
    (error) => {
      assert.equal(error.code, '100010');
      assert.equal(error.requestId, 'req-signature');
      assert.match(error.message, /Signature does not match/);
      return true;
    },
  );
});

test('解析 HTTP 401 的鉴权错误体', async () => {
  await assert.rejects(
    () =>
      translateText({
        accessKeyId: ACCESS_KEY_ID,
        secretAccessKey: SECRET_ACCESS_KEY,
        text: 'Hello',
        targetLang: 'zh',
        fetchImpl: async () =>
          jsonResponse({ code: 'InvalidAccessKeyId', message: 'The Access Key is invalid.' }, 401),
      }),
    (error) => {
      assert.equal(error.code, 'InvalidAccessKeyId');
      assert.equal(error.status, 401);
      return true;
    },
  );
});

test('网络失败映射为 NETWORK', async () => {
  await assert.rejects(
    () =>
      translateText({
        accessKeyId: ACCESS_KEY_ID,
        secretAccessKey: SECRET_ACCESS_KEY,
        text: 'Hello',
        targetLang: 'zh',
        fetchImpl: async () => {
          throw new TypeError('fetch failed');
        },
      }),
    (error) => error.code === 'NETWORK',
  );
});

test('超过 timeoutMs 映射为 TIMEOUT', async () => {
  const fetchImpl = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
    });

  await assert.rejects(
    () =>
      translateText({
        accessKeyId: ACCESS_KEY_ID,
        secretAccessKey: SECRET_ACCESS_KEY,
        text: 'Hello',
        targetLang: 'zh',
        timeoutMs: 20,
        fetchImpl,
      }),
    (error) => error.code === 'TIMEOUT',
  );
});

test('外部 AbortSignal 取消映射为 ABORTED', async () => {
  const controller = new AbortController();
  const fetchImpl = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
    });

  const promise = translateText({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    text: 'Hello',
    targetLang: 'zh',
    signal: controller.signal,
    timeoutMs: 5000,
    fetchImpl,
  });
  setTimeout(() => controller.abort(), 20);

  await assert.rejects(promise, (error) => error.code === 'ABORTED');
});

test('validateCredentials 使用 Hello 进行英译中测试', async () => {
  let body;
  const result = await validateCredentials({
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY,
    fetchImpl: async (_url, init) => {
      body = JSON.parse(init.body);
      return jsonResponse(successPayload({ translation: '你好', requestId: 'req-validate' }));
    },
    now: FIXED_NOW,
  });

  assert.deepEqual(body, { SourceLanguage: 'en', TargetLanguage: 'zh', TextList: ['Hello'] });
  assert.equal(result.translation, '你好');
  assert.equal(result.requestId, 'req-validate');
});
