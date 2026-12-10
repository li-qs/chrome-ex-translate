/**
 * 火山引擎机器翻译（TranslateText）客户端。
 *
 * 文档：
 * - 文本翻译 API：https://docs.volcengine.com/docs/machine-translation/text-translation-api?lang=zh
 * - 签名机制：https://docs.volcengine.com/docs/machine-translation/authentication-signature?lang=zh
 *
 * 该模块不依赖任何第三方库，可以直接在浏览器扩展的 Service Worker 中运行。
 */

export const VOLCENGINE_HOST = 'translate.volcengineapi.com';
export const VOLCENGINE_REGION = 'cn-north-1';
export const VOLCENGINE_SERVICE = 'translate';
export const VOLCENGINE_API_VERSION = '2020-06-01';
export const VOLCENGINE_ACTION = 'TranslateText';
export const MAX_TEXT_LENGTH = 5000;
export const REQUEST_TIMEOUT_MS = 20000;

const ALGORITHM = 'HMAC-SHA256';

export class VolcengineError extends Error {
  constructor(message, { code = 'UNKNOWN', status = 0, requestId = '', details = null } = {}) {
    super(message);
    this.name = 'VolcengineError';
    this.code = String(code);
    this.status = status;
    this.requestId = requestId;
    this.details = details;
  }
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function formatXDate(date = new Date()) {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function toBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return new TextEncoder().encode(String(value));
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', toBytes(value));
  return toHex(new Uint8Array(digest));
}

async function hmacSha256(key, value) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    toBytes(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, toBytes(value));
  return new Uint8Array(signature);
}

/** RFC 3986 编码（与火山引擎签名示例一致）。 */
function encodeRfc3986(value) {
  return encodeURIComponent(String(value)).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function canonicalQuery(entries) {
  return Object.entries(entries)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${encodeRfc3986(key)}=${encodeRfc3986(value)}`)
    .join('&');
}

/**
 * 生成带签名的请求。
 *
 * 返回值中的 debug 字段只用于测试/排查，不会发送到网络。
 */
export async function createSignedRequest({
  accessKeyId,
  secretAccessKey,
  body,
  action = VOLCENGINE_ACTION,
  version = VOLCENGINE_API_VERSION,
  now = new Date(),
}) {
  if (!accessKeyId || !secretAccessKey) {
    throw new VolcengineError('缺少火山引擎 API 密钥', { code: 'NO_KEYS' });
  }

  const payload = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  const payloadHash = await sha256Hex(payload);
  const xDate = formatXDate(now);
  const shortDate = xDate.slice(0, 8);
  const query = canonicalQuery({ Action: action, Version: version });
  const canonicalUri = '/';
  const contentType = 'application/json';

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${VOLCENGINE_HOST}\n` +
    `x-content-sha256:${payloadHash}\n` +
    `x-date:${xDate}\n`;
  const signedHeaders = 'content-type;host;x-content-sha256;x-date';

  const canonicalRequest = [
    'POST',
    canonicalUri,
    query,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${shortDate}/${VOLCENGINE_REGION}/${VOLCENGINE_SERVICE}/request`;
  const stringToSign = [
    ALGORITHM,
    xDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const dateKey = await hmacSha256(secretAccessKey, shortDate);
  const regionKey = await hmacSha256(dateKey, VOLCENGINE_REGION);
  const serviceKey = await hmacSha256(regionKey, VOLCENGINE_SERVICE);
  const signingKey = await hmacSha256(serviceKey, 'request');
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const authorization =
    `${ALGORITHM} Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `https://${VOLCENGINE_HOST}/?${query}`;
  const headers = {
    'Content-Type': contentType,
    'X-Date': xDate,
    'X-Content-Sha256': payloadHash,
    Authorization: authorization,
  };

  return {
    url,
    init: {
      method: 'POST',
      headers,
      body: payload,
    },
    headers,
    debug: {
      canonicalRequest,
      stringToSign,
      signature,
      xDate,
      shortDate,
      payloadHash,
      authorization,
      credentialScope,
    },
  };
}

function extractPayloadError(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const metadataError = payload.ResponseMetadata?.Error;
  if (metadataError && typeof metadataError === 'object') {
    return {
      code: metadataError.Code ?? metadataError.code ?? 'UNKNOWN',
      message: metadataError.Message ?? metadataError.message ?? '',
      requestId: payload.ResponseMetadata?.RequestId || '',
    };
  }
  if (payload.Error && typeof payload.Error === 'object') {
    return {
      code: payload.Error.Code ?? payload.Error.code ?? 'UNKNOWN',
      message: payload.Error.Message ?? payload.Error.message ?? '',
      requestId: payload.ResponseMetadata?.RequestId || '',
    };
  }
  if (typeof payload.code === 'string' || typeof payload.code === 'number') {
    return {
      code: payload.code,
      message: payload.message || payload.msg || '',
      requestId: payload.request_id || payload.RequestId || '',
    };
  }
  return null;
}

async function readResponsePayload(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { __nonJson: text.slice(0, 500) };
  }
}

function isAbortError(error) {
  return error?.name === 'AbortError' || error?.code === 20;
}

/** 给 fetch 加超时，并支持外部取消。 */
function withTimeout(signal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onAbort = () => {
    externallyAborted = true;
    controller.abort();
  };

  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
    didTimeout: () => timedOut,
    wasExternallyAborted: () => externallyAborted,
  };
}

/**
 * 调用 TranslateText 接口。
 *
 * @param {object} options
 * @param {string} options.accessKeyId
 * @param {string} options.secretAccessKey
 * @param {string} options.text
 * @param {string} [options.sourceLang] 传 'auto' 或不传表示自动检测
 * @param {string} options.targetLang
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.timeoutMs]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {Date} [options.now] 仅测试使用
 */
export async function translateText({
  accessKeyId,
  secretAccessKey,
  text,
  sourceLang = 'auto',
  targetLang,
  signal,
  timeoutMs = REQUEST_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  now = new Date(),
}) {
  const value = String(text ?? '');
  if (!value.trim()) {
    throw new VolcengineError('请输入要翻译的文本', { code: 'EMPTY_TEXT' });
  }
  if ([...value].length > MAX_TEXT_LENGTH) {
    throw new VolcengineError(`文本不能超过 ${MAX_TEXT_LENGTH} 个字符`, { code: 'TEXT_TOO_LONG' });
  }
  if (!targetLang) {
    throw new VolcengineError('请选择目标语言', { code: 'NO_TARGET_LANGUAGE' });
  }

  const body = { TargetLanguage: targetLang, TextList: [value] };
  if (sourceLang && sourceLang !== 'auto') body.SourceLanguage = sourceLang;

  const signed = await createSignedRequest({
    accessKeyId,
    secretAccessKey,
    body,
    now,
  });

  const timeout = withTimeout(signal, timeoutMs);
  const startedAt = Date.now();

  let response;
  try {
    response = await fetchImpl(signed.url, {
      ...signed.init,
      signal: timeout.signal,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch (error) {
    timeout.cleanup();
    if (isAbortError(error)) {
      if (timeout.didTimeout()) {
        throw new VolcengineError('请求超时，请稍后重试', { code: 'TIMEOUT' });
      }
      if (timeout.wasExternallyAborted()) {
        throw new VolcengineError('请求已取消', { code: 'ABORTED' });
      }
    }
    throw new VolcengineError('无法连接火山引擎，请检查网络或代理设置', {
      code: 'NETWORK',
      details: error?.message || String(error),
    });
  }

  let payload = null;
  const latencyMs = Date.now() - startedAt;
  try {
    payload = await readResponsePayload(response);
    timeout.cleanup();
  } catch (error) {
    timeout.cleanup();
    if (isAbortError(error) && timeout.didTimeout()) {
      throw new VolcengineError('请求超时，请稍后重试', { code: 'TIMEOUT' });
    }
    throw new VolcengineError('读取火山引擎响应失败', {
      code: 'INVALID_RESPONSE',
      details: error?.message || String(error),
    });
  }

  const apiError = extractPayloadError(payload);
  if (apiError) {
    throw new VolcengineError(apiError.message || '火山引擎返回了错误', {
      code: apiError.code,
      status: response.status,
      requestId: apiError.requestId,
      details: payload,
    });
  }

  if (!response.ok) {
    throw new VolcengineError(`火山引擎请求失败（HTTP ${response.status}）`, {
      code: `HTTP_${response.status}`,
      status: response.status,
      details: payload,
    });
  }

  if (payload?.__nonJson) {
    throw new VolcengineError('火山引擎返回了非 JSON 数据', {
      code: 'INVALID_RESPONSE',
      status: response.status,
      details: payload.__nonJson,
    });
  }

  const item = payload?.TranslationList?.[0];
  if (!item || typeof item.Translation !== 'string') {
    throw new VolcengineError('火山引擎响应中缺少翻译结果', {
      code: 'INVALID_RESPONSE',
      status: response.status,
      requestId: payload?.ResponseMetadata?.RequestId || '',
      details: payload,
    });
  }

  return {
    translation: item.Translation,
    detectedSourceLang: item.DetectedSourceLanguage || '',
    requestId: payload?.ResponseMetadata?.RequestId || '',
    latencyMs,
  };
}

/** 设置页「验证密钥」用：用最短的英文单词试翻一次。 */
export async function validateCredentials({
  accessKeyId,
  secretAccessKey,
  fetchImpl,
  now,
  timeoutMs = 15000,
}) {
  const result = await translateText({
    accessKeyId,
    secretAccessKey,
    text: 'Hello',
    sourceLang: 'en',
    targetLang: 'zh',
    fetchImpl,
    now,
    timeoutMs,
  });
  return result;
}
