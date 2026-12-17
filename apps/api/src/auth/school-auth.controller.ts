import { Body, Controller, HttpCode, Ip, Post, Req, UseGuards } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService, type TokenPair } from './auth.service.js';
import { ChangeSchoolPasswordDto, SchoolLoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from './school-access-token.guard.js';
import { requestTenantHost } from '../security/tenant-host.js';

@ApiTags('School authentication')
@Controller('auth/school')
export class SchoolAuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign in a member of the school resolved from the verified request hostname' })
  login(@Body() input: SchoolLoginDto, @Ip() ip: string, @Req() request: Request): Promise<TokenPair> {
    return this.auth.schoolLogin(input, requestTenantHost(request), { ip, requestId: randomUUID() });
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate a school session refresh token on its verified school hostname' })
  refresh(@Body() input: RefreshDto, @Req() request: Request): Promise<TokenPair> {
    return this.auth.refresh(input.refreshToken, requestTenantHost(request));
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke a school session refresh token' })
  logout(@Body() input: RefreshDto) {
    return this.auth.logout(input.refreshToken);
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(SchoolAccessTokenGuard)
  @Throttle({default:{limit:5,ttl:60000}})
  @ApiBearerAuth()
  @ApiOperation({summary:'Verify current school password, change password and revoke refresh sessions'})
  change(@Body() input:ChangeSchoolPasswordDto,@Req() request:AuthenticatedSchoolRequest){
    return this.auth.changeSchoolPassword(request.schoolUser.id,request.schoolUser.schoolId,input.currentPassword,input.newPassword);
  }

  @Post('session')
  @HttpCode(200)
  @UseGuards(SchoolAccessTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate the school session against its current membership and permissions' })
  session(@Req() request: AuthenticatedSchoolRequest) {
    return { user: request.schoolUser };
  }
}
