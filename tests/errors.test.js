import test from 'node:test';
import assert from 'node:assert/strict';
import { describeError, isConfigurationError } from '../lib/errors.js';

test('配置类错误提示去设置页', () => {
  const described = describeError({ code: 'NO_KEYS' });
  assert.equal(described.needsSettings, true);
  assert.match(described.title, /密钥/);
  assert.equal(isConfigurationError({ code: 'NO_KEYS' }), true);
});

test('签名和 Access Key 错误被识别为配置问题', () => {
  for (const code of ['100009', '100010', 'InvalidAccessKeyId', 'SignatureDoesNotMatch']) {
    const described = describeError({ code });
    assert.equal(described.needsSettings, true, code);
    assert.equal(described.canRetry, false, code);
  }
});

test('流控与超时错误允许重试', () => {
  for (const code of ['100018', '100019', '-429', 'TIMEOUT', 'NETWORK']) {
    const described = describeError({ code });
    assert.equal(described.canRetry, true, code);
  }
});

test('未知错误有安全兜底文案并保留技术细节', () => {
  const described = describeError({ code: 'SOMETHING_NEW', message: '详细原因' });
  assert.equal(described.code, 'SOMETHING_NEW');
  assert.ok(described.title);
  assert.ok(described.message);
  assert.match(described.technical, /SOMETHING_NEW/);
});

test('空错误对象不会抛异常', () => {
  const described = describeError();
  assert.equal(typeof described.title, 'string');
  assert.equal(typeof described.message, 'string');
  assert.equal(described.needsSettings, false);
});

test('HTTP 5xx 与 429 的映射', () => {
  assert.match(describeError({ code: 'HTTP_429' }).title, /频繁/);
  assert.match(describeError({ code: 'HTTP_503' }).title, /服务/);
  assert.equal(describeError({ code: 'HTTP_429' }).canRetry, true);
});
