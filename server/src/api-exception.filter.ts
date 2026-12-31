import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;
    const id = randomUUID();
    let status = 500;
    let message: string | string[] = '未知错误，请凭请求编号联系管理员';

    if (error instanceof HttpException) {
      status = error.getStatus();
      const detail = error.getResponse();
      message = typeof detail === 'string' ? detail : (detail as { message: string | string[] }).message;
      // 请求解析器的原始报错和默认路由错误可能回显请求正文、查询参数。
      if (status === 404 && typeof message === 'string' && message.startsWith('Cannot ')) {
        message = '接口不存在，请检查请求路径';
      }
      if (status === 400 && error.cause) {
        message = error.cause instanceof URIError ? '请求地址编码无效' : '请求内容格式错误，请提交有效的 JSON';
      }
      if (status === 415) message = '请求编码不支持，请使用 UTF-8 编码的 JSON';
      if (status === 413) message = '提交内容过大，请减少训练明细或缩短备注';
    } else if (error instanceof Error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code && ['ETIMEDOUT', 'ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR'].includes(code)) {
        status = 503;
        message = '训练数据库暂时不可用，请稍后重试';
      }
      // 仅记录错误类型、低层错误码与调用位置。数据库错误原文可能带有参数和个人信息。
      const frames = error.stack?.split('\n').filter(line => /^\s+at /.test(line)).join('\n');
      this.logger.error({ requestId: id, type: error.name, code }, frames);
    }

    response.status(status).json({ code: status, message, requestId: id });
  }
}
