import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  IsInt,
  IsUUID,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { createHash } from 'node:crypto';
import {
  PlatformAccessTokenGuard,
  type AuthenticatedPlatformRequest as Admin,
} from '../auth/platform-access-token.guard.js';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest as Member,
} from '../auth/school-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { tenantSelect, resolve, validate } from './policy.js';
import { icons, routes } from './registry.js';
import type { Menu, Config, Policy } from './models.js';

class Change {
  @ApiProperty() @IsInt() revision: number;
  @ApiProperty() @IsString() @MaxLength(250) reason: string;
  @ApiProperty({
    type: Object,
    description:
      'Complete draft with menus in display order and policy. Single-item endpoints accept item or enabled instead.',
  })
  @IsObject()
  draft: {
    menus?: Menu[];
    policy?: Policy;
    item?: Menu;
    enabled?: boolean;
    keys?: string[];
  };
}
class Sample {
  @ApiProperty() @IsUUID() school: string;
  @ApiProperty() @IsUUID() role: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() plan?: string;
  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  draft?: Config;
}
@Injectable()
export class NavigationService {
  constructor(readonly db: PlatformPrismaService) {}
  async config(): Promise<Config> {
    const [row] = await this.db.$queryRaw<
      Config[]
    >`SELECT revision, menus, policy FROM "SchoolNavigation" WHERE id=1`;
    if (!row) throw new NotFoundException();
    return row;
  }
  async catalog() {
    const [plans, schools, roles, permissions, modules] = await Promise.all([
      this.db.subscriptionPlan.findMany({
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.db.school.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          subscription: { select: { planId: true, status: true } },
          modules: { select: { enabled: true, moduleCode: true } },
        },
        orderBy: [{ name: 'asc' }, { slug: 'asc' }],
      }),
      this.db.schoolRole.findMany({
        select: { id: true, schoolId: true, code: true, displayName: true },
      }),
      this.db.permission.findMany({ select: { code: true } }),
      this.db.platformModule.findMany({ select: { code: true } }),
    ]);
    return {
      plans,
      schools,
      roles,
      permissions: permissions.map((x) => x.code),
      modules: [...new Set([...modules.map((x) => x.code), 'website'])],
      routes,
      icons,
    };
  }
  async effective(input: Sample, member?: Member['schoolUser']) {
    const s = await this.db.school.findUnique({
      where: { id: input.school },
      select: tenantSelect,
    });
    const r = await this.db.schoolRole.findFirst({
      where: {
        schoolId: input.school,
        ...(member ? { code: member.role } : { id: input.role }),
      },
      include: { permissions: { include: { permission: true } } },
    });
    if (!s || !r) throw new ForbiddenException();
    const c = input.draft ?? (await this.config());
    if (!member) {
      const x = await this.catalog();
      validate(c, x);
      if (input.plan && !x.plans.some((p) => p.id === input.plan))
        throw new BadRequestException('Unknown plan');
    }
    const permissions = r.permissions.map((a) => a.permission.code);
    const denied = ['PARENT', 'TEACHER'].includes(r.code);
    const data = denied
      ? {
          tree: [],
          allowed: [],
          modules: [],
          hidden: Object.fromEntries(
            c.menus.map((m) => [m.key, 'Mobile portal role']),
          ),
        }
      : resolve(c, s, r, permissions, input.plan);
    const version = createHash('sha256')
      .update(
        JSON.stringify([s.id, r.id, member?.id, c.revision, permissions, data]),
      )
      .digest('hex');
    return { ...data, version, permissions };
  }
  async change(
    req: Admin,
    b: Change,
    action: string,
    mutate: (c: Config) => void,
  ) {
    if (!b.reason.trim()) throw new BadRequestException('Enter a reason');
    const c = await this.config();
    if (c.revision !== b.revision)
      throw new ConflictException('Reload before editing');
    const before = c.menus.map((m) => m.key);
    mutate(c);
    validate(c, await this.catalog());
    if (before.some((key) => !c.menus.some((m) => m.key === key)))
      throw new BadRequestException('Archive instead of deleting menu keys');
    const revision = c.revision + 1;
    await this.db.$transaction(async (tx) => {
      const n =
        await tx.$executeRaw`UPDATE "SchoolNavigation" SET menus=${JSON.stringify(c.menus)}::jsonb,policy=${JSON.stringify(c.policy)}::jsonb,revision=${revision},"updatedAt"=now() WHERE id=1 AND revision=${c.revision}`;
      if (n !== 1) throw new ConflictException('Newer version saved. Reload.');
      await tx.$executeRaw`INSERT INTO "NavigationRevision"(revision,actor,action,reason,snapshot) SELECT revision,${req.platformUser.id}::uuid,${action},${b.reason},to_jsonb(n) FROM "SchoolNavigation" n`;
    });
    return { ...c, revision };
  }
}
@ApiBearerAuth()
@ApiTags('School ERP navigation')
@Controller('school-admin/navigation')
@UseGuards(SchoolAccessTokenGuard)
export class SidebarController {
  constructor(private service: NavigationService) {}
  @Get('sidebar')
  @Header('Cache-Control', 'private, no-store')
  async sidebar(@Req() req: Member, @Query('version') known?: string) {
    const user = req.schoolUser;
    if (['PARENT', 'TEACHER'].includes(user.role))
      throw new ForbiddenException();
    const { tree, allowed, version, modules, permissions } =
      await this.service.effective(
        { school: user.schoolId, role: user.role },
        user,
      );
    return known === version
      ? { version }
      : { tree, allowed, version, modules, permissions };
  }
}
@ApiBearerAuth()
@ApiTags('Super Admin navigation')
@Controller('platform')
@UseGuards(PlatformAccessTokenGuard)
export class NavigationController {
  constructor(private service: NavigationService) {}
  @Get('navigation/menus') async menus() {
    return {
      ...(await this.service.config()),
      ...(await this.service.catalog()),
    };
  }
  @Get('navigation/menus/tree') async tree() {
    const { menus } = await this.service.config();
    const branch = (parent: string): object[] =>
      menus
        .filter((m) => m.parent === parent)
        .map((m) => ({ ...m, children: branch(m.key) }));
    return branch('');
  }
  @Get('navigation/menus/:key') async item(@Param('key') key: string) {
    const m = (await this.service.config()).menus.find((m) => m.key === key);
    if (!m) throw new NotFoundException();
    return m;
  }
  @Get('navigation/available-routes') routes() {
    return routes;
  }
  @Get('navigation/available-icons') icons() {
    return icons;
  }
  @Post('navigation/preview') preview(@Body() b: Sample) {
    return this.service.effective(b);
  }
  @Get('navigation/audit-logs') audit(): Promise<unknown> {
    return this.service.db
      .$queryRaw`SELECT revision,actor,action,reason,"createdAt" FROM "NavigationRevision" ORDER BY revision DESC LIMIT 100`;
  }
  @Get('navigation/audit-logs/:revision') snapshot(
    @Param('revision') rev: string,
  ): Promise<unknown> {
    return this.service.db
      .$queryRaw`SELECT snapshot FROM "NavigationRevision" WHERE revision=${Number(rev)}`;
  }
  @Put('navigation/menus/reorder') save(@Req() r: Admin, @Body() b: Change) {
    return this.service.change(r, b, 'Save navigation', (c) => {
      if (!b.draft.menus) throw new BadRequestException();
      c.menus = b.draft.menus;
      c.policy = b.draft.policy ?? c.policy;
    });
  }
  @Post('navigation/menus') create(@Req() r: Admin, @Body() b: Change) {
    return this.service.change(r, b, 'Create', (c) => {
      if (!b.draft.item) throw new BadRequestException();
      c.menus.push(b.draft.item);
    });
  }
  @Put('navigation/menus/:key') edit(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('key') key: string,
  ) {
    return this.modify(r, b, key, 'Edit', (m) => {
      if (b.draft.item?.key !== key) throw new BadRequestException();
      Object.assign(m, b.draft.item);
    });
  }
  @Patch('navigation/menus/:key/status') status(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('key') key: string,
  ) {
    return this.modify(r, b, key, 'Status', (m) => {
      if (typeof b.draft.enabled !== 'boolean') throw new BadRequestException();
      m.enabled = b.draft.enabled;
    });
  }
  @Delete('navigation/menus/:key') archive(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('key') key: string,
  ) {
    return this.modify(r, b, key, 'Archive', (m) => {
      m.archived = true;
    });
  }
  private modify(
    r: Admin,
    b: Change,
    key: string,
    action: string,
    apply: (m: Menu) => void,
  ) {
    return this.service.change(r, b, action + ' ' + key, (c) => {
      const m = c.menus.find((x) => x.key === key);
      if (!m) throw new NotFoundException();
      apply(m);
    });
  }
  @Get('navigation/plans/:plan')
  async mapping(@Param() params: Record<string, string>) {
    const c = await this.service.config();
    return {
      ...c,
      menus: c.menus.filter((m) =>
        params.plan
          ? !m.plans.length || m.plans.includes(params.plan)
          : !m.roles.length || m.roles.includes(params.role),
      ),
    };
  }
  @Get('navigation/roles/:role') roles(
    @Param() params: Record<string, string>,
  ) {
    return this.mapping(params);
  }
  @Get('schools/:school/navigation') async school(
    @Param('school') school: string,
  ) {
    const c = await this.service.config();
    return {
      revision: c.revision,
      modules: c.policy.schools[school],
      menus: c.menus.map((m) => ({
        key: m.key,
        state: m.overrides[school] ?? 'INHERIT',
      })),
    };
  }
  @Put('navigation/plans/:plan') plan(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('plan') id: string,
  ) {
    return this.map(r, b, 'plans', id);
  }
  @Put('navigation/roles/:role') role(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('role') id: string,
  ) {
    return this.map(r, b, 'roles', id);
  }
  private async map(r: Admin, b: Change, k: 'plans' | 'roles', id: string) {
    const all = (await this.service.catalog())[k].map((x) => x.id);
    return this.service.change(r, b, k + ' ' + id, (c) => {
      if (!all.includes(id) || !Array.isArray(b.draft.keys))
        throw new BadRequestException();
      for (const m of c.menus) {
        const ids = new Set(m[k].length ? m[k] : all);
        if (b.draft.keys.includes(m.key)) ids.add(id);
        else ids.delete(id);
        if (!ids.size)
          throw new BadRequestException(
            'Disable globally or retain at least one assignment',
          );
        m[k] = [...ids];
      }
    });
  }
  @Put('schools/:school/navigation') schoolMap(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('school') id: string,
  ) {
    return this.service.change(r, b, 'School ' + id, (c) => {
      if (!Array.isArray(b.draft.menus)) throw new BadRequestException();
      for (const m of c.menus) {
        const state = b.draft.menus.find((x) => x.key === m.key)?.overrides?.[
          id
        ];
        if (state) m.overrides[id] = state;
        else delete m.overrides[id];
      }
      c.policy.schools[id] = b.draft.policy?.schools?.[id] ?? {};
    });
  }
  @Post('schools/:school/navigation/reset') reset(
    @Req() r: Admin,
    @Body() b: Change,
    @Param('school') id: string,
  ) {
    return this.service.change(r, b, 'Reset ' + id, (c) => {
      delete c.policy.schools[id];
      for (const m of c.menus) delete m.overrides[id];
    });
  }
}
