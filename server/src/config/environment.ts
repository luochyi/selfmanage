export function validateEnvironment(env: Record<string, string | undefined>) {
  const required = ['DB_PASSWORD', 'JWT_SECRET'];
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') {
    required.push('WX_APPID', 'WX_SECRET');
  }

  // 报错只包含变量名称，避免把凭证写入启动日志。
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new Error(`服务配置缺失，请在环境变量或服务端 .env 中填写 ${missing.join('、')}`);
  }
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test' && Buffer.byteLength(env.JWT_SECRET.trim()) < 32) {
    throw new Error('生产环境 JWT_SECRET 过短，请使用至少 32 字节的随机密钥');
  }
  for (const [key, max] of [['PORT', 65535], ['DB_PORT', 65535], ['DB_POOL_SIZE', 32]] as const) {
    if (env[key] !== undefined && (!/^[1-9]\d*$/.test(env[key]) || Number(env[key]) > max)) {
      throw new Error(`服务配置错误，${key} 必须是 1 到 ${max} 的整数`);
    }
  }
  return env;
}
