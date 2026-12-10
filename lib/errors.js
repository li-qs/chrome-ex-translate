/**
 * 把火山引擎/网络错误翻译成用户看得懂的中文提示。
 *
 * 官方错误码：
 * https://docs.volcengine.com/docs/machine-translation/interface-error-message?lang=zh
 */

const ERROR_MAP = {
  NO_KEYS: {
    title: '尚未配置 API 密钥',
    message: '请先在设置中填写火山引擎 Access Key 和 Secret Key。',
    needsSettings: true,
  },
  EMPTY_TEXT: { title: '没有可翻译的内容', message: '请输入或粘贴要翻译的文本。' },
  TEXT_TOO_LONG: { title: '文本过长', message: '单次最多翻译 5000 个字符，请分段翻译。' },
  NO_TARGET_LANGUAGE: { title: '请选择目标语言', message: '在右侧选择要翻译成的语言。' },
  UNSUPPORTED_LANGUAGE: {
    title: '暂不支持该语言',
    message: '当前语言不在火山引擎机器翻译的支持范围内。',
  },
  SAME_LANGUAGE: {
    title: '源语言和目标语言相同',
    message: '请选择不同的目标语言，或把源语言设为自动检测。',
  },
  TIMEOUT: { title: '请求超时', message: '火山引擎响应超时，请检查网络后重试。', canRetry: true },
  NETWORK: {
    title: '网络连接失败',
    message: '无法连接火山引擎，请检查网络、代理或防火墙设置。',
    canRetry: true,
  },
  ABORTED: { title: '已取消', message: '上一次翻译请求已被新的请求取消。' },
  INVALID_RESPONSE: {
    title: '响应格式异常',
    message: '火山引擎返回了无法识别的数据，请稍后重试。',
    canRetry: true,
  },

  '-400': { title: '请求参数有误', message: '请检查源语言、目标语言和文本内容。' },
  '-415': { title: '暂不支持该语言方向', message: '火山引擎暂不支持当前选择的语言组合。' },
  '-429': { title: '请求过于频繁', message: '已达到调用频率限制，请稍后再试。', canRetry: true },
  '-500': { title: '翻译服务异常', message: '火山引擎内部错误，请稍后重试。', canRetry: true },

  '100001': { title: '翻译失败', message: '火山引擎返回了未定义的错误，请稍后重试。', canRetry: true },
  '100002': { title: '缺少必要参数', message: '请求缺少必要参数，请重试。' },
  '100003': {
    title: '缺少鉴权信息',
    message: '请求未携带有效的身份信息，请检查密钥配置。',
    needsSettings: true,
  },
  '100004': {
    title: '请求信息不完整',
    message: '请求缺少必要信息，请重试。',
    canRetry: true,
  },
  '100005': {
    title: '缺少签名',
    message: '请求未携带签名，请检查扩展版本或密钥配置。',
    needsSettings: true,
  },
  '100006': {
    title: '请求时间无效',
    message: '本机时间与服务器时间相差过大，请校准系统时间后重试。',
    canRetry: true,
  },
  '100007': { title: '服务暂不可用', message: '机器翻译服务暂时不可用，请稍后重试。', canRetry: true },
  '100008': { title: '接口版本错误', message: '接口 Action 或 Version 不正确。' },
  '100009': {
    title: 'Access Key 无效',
    message: '找不到对应的 Access Key，请到火山引擎控制台确认密钥。',
    needsSettings: true,
  },
  '100010': {
    title: '签名校验失败',
    message: 'Access Key 与 Secret Key 不匹配，请重新填写密钥。',
    needsSettings: true,
  },
  '100011': {
    title: '服务调用方式错误',
    message: '请通过机器翻译官方接口调用，不要直接访问内部服务。',
  },
  '100012': {
    title: '缺少服务权限',
    message: '当前账号没有机器翻译权限，请先在控制台开通服务并授权。',
    needsSettings: true,
  },
  '100013': {
    title: '访问被拒绝',
    message: '请确认已开通机器翻译服务，并检查账号权限与欠费状态。',
    needsSettings: true,
  },
  '100014': { title: '服务内部错误', message: '火山引擎内部错误，请稍后重试。', canRetry: true },
  '100015': { title: '服务连接失败', message: '火山引擎无法连接后端服务，请稍后重试。', canRetry: true },
  '100016': { title: '服务响应超时', message: '火山引擎后端超时，请稍后重试。', canRetry: true },
  '100017': {
    title: '账号信息不完整',
    message: '账号缺少必要信息，请到火山引擎控制台完善账号认证。',
  },
  '100018': { title: '触发流控限制', message: '请求过于频繁，请稍后再试。', canRetry: true },
  '100019': { title: '服务繁忙', message: '翻译服务暂时繁忙，请稍后重试。', canRetry: true },
  '100020': { title: '请求方法不允许', message: '接口只接受 POST 请求。' },
  '100021': {
    title: '缺少项目权限',
    message: '当前账号没有该项目的访问权限，请检查火山引擎项目授权。',
    needsSettings: true,
  },

  InvalidAccessKeyId: {
    title: 'Access Key 无效',
    message: '找不到对应的 Access Key，请到火山引擎控制台确认密钥。',
    needsSettings: true,
  },
  SignatureDoesNotMatch: {
    title: '签名校验失败',
    message: 'Access Key 与 Secret Key 不匹配，请重新填写密钥。',
    needsSettings: true,
  },
  MissingAuthenticationToken: {
    title: '缺少鉴权信息',
    message: '请求未携带有效的身份信息，请检查密钥配置。',
    needsSettings: true,
  },
  MissingSignature: {
    title: '缺少签名',
    message: '请求未携带签名，请检查扩展版本或密钥配置。',
    needsSettings: true,
  },
  InvalidTimestamp: {
    title: '请求时间无效',
    message: '本机时间与服务器时间相差过大，请校准系统时间后重试。',
    canRetry: true,
  },
  RequestTimeTooSkewed: {
    title: '请求时间无效',
    message: '本机时间与服务器时间相差过大，请校准系统时间后重试。',
    canRetry: true,
  },
  AccessDenied: {
    title: '访问被拒绝',
    message: '请确认已开通机器翻译服务，并检查账号权限与欠费状态。',
    needsSettings: true,
  },
  LackPolicy: {
    title: '缺少服务权限',
    message: '当前账号没有机器翻译权限，请先在控制台开通服务并授权。',
    needsSettings: true,
  },
  FlowLimitExceeded: {
    title: '触发流控限制',
    message: '请求过于频繁，请稍后再试。',
    canRetry: true,
  },
  TooManyRequests: {
    title: '请求过于频繁',
    message: '请求过于频繁，请稍后再试。',
    canRetry: true,
  },
  ServiceUnavailable: {
    title: '服务暂不可用',
    message: '机器翻译服务暂时不可用，请稍后重试。',
    canRetry: true,
  },
  InternalError: {
    title: '服务内部错误',
    message: '火山引擎内部错误，请稍后重试。',
    canRetry: true,
  },
};

const HTTP_MAP = {
  400: { title: '请求参数有误', message: '火山引擎无法处理本次请求，请检查语言和文本。' },
  401: {
    title: '鉴权失败',
    message: '密钥无效或已过期，请到设置中重新填写。',
    needsSettings: true,
  },
  403: {
    title: '访问被拒绝',
    message: '请确认已开通机器翻译服务，并检查账号权限。',
    needsSettings: true,
  },
  404: { title: '接口不存在', message: '接口地址可能已变更，请更新扩展。' },
  429: { title: '请求过于频繁', message: '请求过于频繁，请稍后再试。', canRetry: true },
  500: { title: '翻译服务异常', message: '火山引擎内部错误，请稍后重试。', canRetry: true },
  502: { title: '翻译服务异常', message: '网关错误，请稍后重试。', canRetry: true },
  503: { title: '服务暂不可用', message: '机器翻译服务暂时不可用，请稍后重试。', canRetry: true },
  504: { title: '服务响应超时', message: '网关超时，请稍后重试。', canRetry: true },
};

export function describeError(error) {
  const code = String(error?.code ?? 'UNKNOWN');
  const mapped = ERROR_MAP[code] || HTTP_MAP[code.replace(/^HTTP_/, '')] || null;
  const technical = [code !== 'UNKNOWN' ? code : '', error?.message || '']
    .filter(Boolean)
    .join(': ');

  if (mapped) {
    return {
      title: mapped.title,
      message: mapped.message,
      canRetry: Boolean(mapped.canRetry),
      needsSettings: Boolean(mapped.needsSettings),
      code,
      requestId: error?.requestId || '',
      technical,
    };
  }

  return {
    title: '翻译失败',
    message: error?.message || '发生未知错误，请稍后重试。',
    canRetry: true,
    needsSettings: false,
    code,
    requestId: error?.requestId || '',
    technical,
  };
}

export function isConfigurationError(error) {
  const described = describeError(error);
  return described.needsSettings || described.code === 'NO_KEYS';
}
