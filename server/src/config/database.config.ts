import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export function databaseConfig(config: ConfigService): TypeOrmModuleOptions {
  return {
    type: 'mysql',
    host: config.get<string>('DB_HOST') || 'localhost',
    port: Number.parseInt(config.get<string>('DB_PORT'), 10) || 3306,
    username: config.get<string>('DB_USERNAME') || 'fitness',
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.get<string>('DB_DATABASE') || 'fitness_tracker',
    entities: [__dirname + '/../entities/*.entity{.ts,.js}'],
    synchronize: true,
    logging: config.get<string>('NODE_ENV') === 'development',
    charset: 'utf8mb4',
  };
}
