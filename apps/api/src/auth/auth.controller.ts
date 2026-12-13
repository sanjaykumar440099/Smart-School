import { Body, Controller, HttpCode, Ip, Post, Req, UseGuards } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService, type TokenPair } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { PlatformRoles, PlatformAccessTokenGuard } from './platform-access-token.guard.js';
import type { AuthenticatedPlatformRequest } from './platform-access-token.guard.js';

@ApiTags('Authentication')
@Controller('auth/platform')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign in a platform operator' })
  login(@Body() input: LoginDto, @Ip() ip: string): Promise<TokenPair> {
    return this.auth.platformLogin(input, {
      ip,
      requestId: randomUUID(),
    });
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate a platform refresh token' })
  refresh(@Body() input: RefreshDto): Promise<TokenPair> {
    return this.auth.refresh(input.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke a platform refresh token' })
  logout(@Body() input: RefreshDto) {
    return this.auth.logout(input.refreshToken);
  }

  @PlatformRoles('PLATFORM_SUPPORT', 'PLATFORM_BILLING')
  @Post('session')
  @HttpCode(200)
  @UseGuards(PlatformAccessTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate the current platform access token' })
  session(@Req() request: AuthenticatedPlatformRequest) {
    return { user: request.platformUser };
  }
}
