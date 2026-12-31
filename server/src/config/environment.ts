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
  return env;
}
