import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './api-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.set('trust proxy', 'loopback');
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  app.useBodyParser('json', { limit: '64kb' });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false },
    exceptionFactory: errors => {
      // 只向客户端返回已知字段的检查结果，不拼接用户提交的未知字段名。
      let issue = errors[0];
      while (issue.children?.length && !issue.constraints) issue = issue.children[0];
      if (issue.constraints?.whitelistValidation) return new BadRequestException('请求包含不支持的字段，请检查提交内容');
      const reason = Object.values(issue.constraints ?? {})[0];
      return new BadRequestException(reason || '提交的数据格式有误，请检查输入');
    },
  }));
  app.useGlobalFilters(new ApiExceptionFilter());
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const server = await app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
}

bootstrap();
