import { readFileSync } from 'node:fs';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { BodyPart } from '../entities/body-part.entity';
import { Exercise } from '../entities/exercise.entity';
import { User } from '../entities/user.entity';
import { WorkoutDetail } from '../entities/workout-detail.entity';
import { WorkoutSession } from '../entities/workout-session.entity';

export function databaseConfig(config: ConfigService): TypeOrmModuleOptions {
  const publicKeyFile = config.get<string>('DB_SERVER_PUBLIC_KEY_PATH');
  return {
    type: 'mysql',
    host: config.get<string>('DB_HOST') || '127.0.0.1',
    port: Number(config.get('DB_PORT') || 3306),
    username: config.get<string>('DB_USERNAME') || 'fitness',
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.get<string>('DB_DATABASE') || 'fitness_tracker',
    entities: [BodyPart, Exercise, User, WorkoutDetail, WorkoutSession],
    synchronize: false,
    logging: false,
    charset: 'utf8mb4',
    // 小内存主机限制连接和排队请求，避免高峰时无界堆积。
    poolSize: Number(config.get('DB_POOL_SIZE') || 4),
    connectTimeout: 5000,
    extra: {
      socketPath: config.get<string>('DB_SOCKET_PATH') || undefined,
      serverPublicKey: publicKeyFile ? readFileSync(publicKeyFile, 'utf8') : undefined,
      waitForConnections: true,
      queueLimit: 32,
      maxIdle: 2,
      idleTimeout: 60000,
    },
    retryAttempts: 3,
    retryDelay: 2000,
  };
}
