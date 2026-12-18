import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  Req,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiQuery,
  ApiBearerAuth,
  ApiProperty,
  ApiOkResponse,
} from '@nestjs/swagger';
import {
  IsInt,
  IsObject,
  IsString,
  Length,
  Min,
  IsUUID,
  Matches,
} from 'class-validator';
import {
  PlatformAccessTokenGuard,
  PlatformRoles,
  type AuthenticatedPlatformRequest as User,
} from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService as DB } from '../database/platform-prisma.service.js';
import { registry, check, blank, latestComponents } from './registry.js';
import type { Prisma } from '@smart-school/database-clients/platform';
import { renderable, type Site } from './content.js';

class LayoutBody {
  @ApiProperty({ example: 'Campus homepage' })
  @IsString()
  @Matches(/\S/)
  @Length(1, 100)
  name: string;
  @ApiProperty({
    example: { schemaVersion: 1, pages: [{ slug: 'home', blocks: [] }] },
  })
  @IsObject()
  design: object;
}
class Edit extends LayoutBody {
  @ApiProperty() @IsInt() @Min(1) revision: number;
}
class Assign {
  @ApiProperty() @IsUUID() versionId: string;
  @ApiProperty() @IsInt() @Min(0) revision: number;
}
const latest = {
  versions: { orderBy: { revision: 'desc' as const }, take: 1 },
};
const data = (value: unknown) =>
  check(value) as unknown as Prisma.InputJsonValue;
const stale = () => {
  throw new ConflictException('The revision changed. Reload before saving.');
};
@ApiTags('Website builder')
@ApiBearerAuth()
@PlatformRoles('SUPER_ADMIN')
@UseGuards(PlatformAccessTokenGuard)
@Controller()
export class BuilderController {
  constructor(private db: DB) {}
  @Get('website-builder/components')
  @ApiOkResponse({ example: [registry[0]] })
  @ApiQuery({ name: 'versions', required: false, enum: ['latest', 'all'] })
  components(@Query('versions') versions?: string) {
    if (versions === 'all') return registry;
    return latestComponents();
  }
  @Get('website-builder/categories') categories() {
    return [...new Set(registry.map((c) => c.category))];
  }
  @Get('website-builder/components/:key') component(@Param('key') key: string) {
    const c = this.components().find((x) => x.key === key);
    if (!c) throw new NotFoundException();
    return c;
  }
  @Get('website-builder/layouts') list() {
    return this.db.webLayout.findMany({
      where: { archived: false },
      orderBy: { updatedAt: 'desc' },
      include: latest,
    });
  }
  @Get('website-builder/layouts/:id') async get(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const l = await this.db.webLayout.findFirst({
      where: { id, archived: false },
      include: latest,
    });
    if (!l) throw new NotFoundException();
    return l;
  }
  @Post('website-builder/layouts') create(
    @Body() b: LayoutBody,
    @Req() r: User,
  ) {
    return this.db.webLayout.create({
      data: {
        name: b.name.trim(),
        versions: {
          create: {
            revision: 1,
            design: data(b.design),
            actor: r.platformUser.id,
          },
        },
      },
      include: latest,
    });
  }
  @Put('website-builder/layouts/:id') async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: Edit,
    @Req() r: User,
  ) {
    const design = data(b.design);
    return this.db.$transaction(async (tx) => {
      if (
        !(
          await tx.webLayout.updateMany({
            where: { id, revision: b.revision, archived: false },
            data: { name: b.name.trim(), revision: { increment: 1 } },
          })
        ).count
      )
        return stale();
      await tx.webLayoutVersion.create({
        data: {
          layoutId: id,
          revision: b.revision + 1,
          design,
          actor: r.platformUser.id,
        },
      });
      return tx.webLayout.findUniqueOrThrow({ where: { id }, include: latest });
    });
  }
  @Delete('website-builder/layouts/:id') archive(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.db.webLayout.updateMany({
      where: { id },
      data: { archived: true },
    });
  }
  @Post('website-builder/layouts/:id/duplicate') async duplicate(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: User,
  ) {
    const l = await this.get(id);
    return this.create(
      {
        name: l.name.slice(0, 90) + ' (copy)',
        design: check(l.versions[0].design),
      },
      r,
    );
  }
  @Post('website-builder/layouts/:id/validate') async validate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: LayoutBody,
  ) {
    await this.get(id);
    check(b.design, true);
    return { valid: true };
  }
  @Post('website-builder/layouts/:id/preview') async preview(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return check((await this.get(id)).versions[0].design);
  }
  @Get('website-builder/layouts/:id/versions') versions(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.db.webLayoutVersion.findMany({
      where: { layoutId: id },
      orderBy: { revision: 'desc' },
    });
  }
  @Get('website-builder/schools') schools() {
    return this.db.school.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        website: {
          select: {
            revision: true,
            pending: true,
            publishedAt: true,
            _count: { select: { assets: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }
  @Get('schools/:schoolId/website-layout') async school(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ) {
    const s = await this.db.school.findUnique({
      where: { id: schoolId },
      select: {
        name: true,
        domains: {
          where: { verifiedAt: { not: null } },
          select: { hostname: true },
        },
        website: {
          select: {
            revision: true,
            pending: true,
            draftDesign: true,
            liveDesign: true,
            designHistory: {
              orderBy: { createdAt: 'desc' },
              include: {
                version: { include: { layout: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (!s) throw new NotFoundException();
    return s;
  }
  @Post('schools/:schoolId/website-layout/preview') async sample(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ) {
    const s = await this.db.school.findUnique({
      where: { id: schoolId },
      select: {
        name: true,
        website: { select: { live: true, draftDesign: true } },
      },
    });
    if (!s) throw new NotFoundException();
    return {
      design: s.website?.draftDesign,
      content: s.website?.live
        ? renderable(s.website.live as unknown as Site)
        : blank(s.name),
    };
  }
  @Post('schools/:schoolId/website-layout/restore') async restore(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() b: Assign,
    @Req() r: User,
  ) {
    if (
      !(await this.db.websiteDesignChange.findFirst({
        where: { schoolId, versionId: b.versionId },
      }))
    )
      throw new NotFoundException();
    return this.assignVersion(schoolId, b, r, true);
  }
  @Post('schools/:schoolId/website-layout/assign') assign(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() b: Assign,
    @Req() r: User,
  ) {
    return this.assignVersion(schoolId, b, r, false);
  }
  private async assignVersion(
    schoolId: string,
    b: Assign,
    r: User,
    restore: boolean,
  ) {
    await this.db.$transaction(async (tx) => {
      const version = await tx.webLayoutVersion.findFirst({
        where: {
          id: b.versionId,
          ...(restore ? {} : { layout: { archived: false } }),
        },
      });
      const school = await tx.school.findUnique({
        where: { id: schoolId },
        select: { name: true, branding: true },
      });
      if (!version || !school) throw new NotFoundException();
      check(version.design, true);
      const draftDesign = data(version.design);
      if (b.revision === 0) {
        const draft = blank(school.name),
          brand = school.branding;
        if (brand)
          Object.assign(draft.settings, {
            primary: brand.primaryColor,
            secondary: brand.secondaryColor,
            accent: brand.accentColor,
            language: brand.defaultLanguage.toLowerCase(),
          });
        if (
          !(
            await tx.website.createMany({
              data: [
                {
                  schoolId,
                  draftDesign,
                  draft: draft as unknown as Prisma.InputJsonValue,
                },
              ],
              skipDuplicates: true,
            })
          ).count
        )
          stale();
      } else if (
        !(
          await tx.website.updateMany({
            where: { schoolId, revision: b.revision },
            data: { draftDesign, pending: true, revision: { increment: 1 } },
          })
        ).count
      )
        stale();
      await tx.websiteDesignChange.create({
        data: { schoolId, versionId: version.id, actor: r.platformUser.id },
      });
    });
    return this.school(schoolId);
  }
}
