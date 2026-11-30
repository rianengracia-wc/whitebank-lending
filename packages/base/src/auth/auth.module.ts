import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createValidationPipe, JwtAuthGuard, ProblemJsonFilter, RolesGuard } from '@whitebank/core';
import { UserEntity } from '../entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

export interface AuthModuleOptions {
  /** Signs session tokens (JWT_SECRET). */
  jwtSecret: string;
}

/**
 * Sign-in, the current-user endpoint and the app-wide safety net: default-deny JWT guard, roles guard,
 * problem+json filter and validation pipe (ADR-003). Guard order is registration order: JWT first, then roles.
 */
@Module({})
export class AuthModule {
  static register(options: AuthModuleOptions): DynamicModule {
    return {
      module: AuthModule,
      imports: [
        JwtModule.register({
          secret: options.jwtSecret,
          signOptions: { algorithm: 'HS256', expiresIn: '8h' },
          verifyOptions: { algorithms: ['HS256'] },
        }),
        TypeOrmModule.forFeature([UserEntity]),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_FILTER, useClass: ProblemJsonFilter },
        { provide: APP_PIPE, useFactory: createValidationPipe },
      ],
    };
  }
}
