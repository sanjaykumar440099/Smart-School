import { ThemeController } from './theme.controller.js';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PlatformAccessTokenGuard } from './platform-access-token.guard.js';
import { SchoolAccessTokenGuard } from './school-access-token.guard.js';
import { SchoolAuthController } from './school-auth.controller.js';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ThemeController, AuthController, SchoolAuthController],
  providers: [AuthService, PlatformAccessTokenGuard, SchoolAccessTokenGuard],
  exports: [PlatformAccessTokenGuard, SchoolAccessTokenGuard, JwtModule],
})
export class AuthModule {}
