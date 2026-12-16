import { Controller, Get, Header, Param, ParseUUIDPipe, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PublicService } from './public.service.js';
import type { TenantConfigDto } from './tenant-config.dto.js';
import { requestTenantHost } from '../security/tenant-host.js';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('tenant-config')
  @Header('Cache-Control', 'public, max-age=0, must-revalidate')
  @ApiOperation({ summary: 'Resolve public branding using a verified school domain' })
  getTenantConfig(@Req() request: Request): Promise<TenantConfigDto> {
    // Express only honors forwarded host headers when trust proxy is enabled. The
    // platform keeps that disabled by default and configures trusted proxies explicitly.
    return this.publicService.getTenantConfig(requestTenantHost(request));
  }

  @Get('assets/:schoolId/:fileName')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  @ApiOperation({ summary: 'Serve a public branding asset for its verified school hostname' })
  async getBrandingAsset(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Param('fileName') fileName: string,
    @Query('tenantHost') tenantHost: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const asset = await this.publicService.getBrandingAsset(requestTenantHost(request, tenantHost), schoolId, fileName);
    response.setHeader('Content-Type', asset.contentType);
    return new StreamableFile(asset.body);
  }
}
