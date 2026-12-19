import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest as SchoolRequest,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { requestTenantHost } from '../security/tenant-host.js';
import { ExaminationsService } from '../examinations/examinations.service.js';
import {
  available,
  settings,
  ResultConfig,
  SearchResult,
  localName,
} from './settings.js';
import { report, printPdf } from './report.js';
import type { Site } from '../website/content.js';

const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const privateResponse = () => Header('Cache-Control', 'private, no-store');
const restricted = () =>
  UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard);
const deny = () => new NotFoundException('Result unavailable');
function admin(r: SchoolRequest) {
  if (r.schoolUser.role !== 'SCHOOL_ADMIN') throw new ForbiddenException();
  return r.schoolUser;
}
function parent(r: SchoolRequest) {
  const u = r.schoolUser;
  if (u.role !== 'PARENT') throw new ForbiddenException();
  if (!u.issuedAt || Date.now() >= u.issuedAt * 1000 + 300000)
    throw new UnauthorizedException('Verify again');
  return u;
}
@ApiTags('Online results')
@Controller()
export class ResultsController {
  constructor(
    private platform: PlatformPrismaService,
    private databases: TenantDatabaseClientManager,
    private exams: ExaminationsService,
  ) {}
  private async tenant(r: Request) {
    const hostname = requestTenantHost(r).toLowerCase().replace(/\.$/, '');
    const row = await this.platform.website.findFirst({
      where: {
        school: {
          status: 'ACTIVE',
          domains: { some: { hostname, verifiedAt: { not: null } } },
        },
      },
      select: {
        schoolId: true,
        live: true,
        school: { select: { name: true } },
      },
    });
    if (!row?.live) throw deny();
    const origin = r.get('origin');
    const base =
      hostname.endsWith('.localhost') &&
      origin &&
      new URL(origin).hostname === hostname
        ? origin
        : 'https://' + hostname;
    return { ...row, base };
  }
  @Get('school/website/result-settings')
  @RequireModule('website')
  @ApiBearerAuth()
  @restricted()
  @privateResponse()
  @ApiOperation({
    summary:
      'School administrator publishing controls and completed examination choices',
  })
  read(@Req() r: SchoolRequest) {
    return this.databases.withSchoolClient(admin(r).schoolId, async (c) => ({
      config: settings(
        (await c.resultSettings.findUnique({ where: { id: 1 } }))?.config,
      ),
      exams: await c.examination.findMany({
        select: {
          id: true,
          name: true,
          status: true,
          academicYear: { select: { name: true } },
        },
        orderBy: { startDate: 'desc' },
      }),
    }));
  }
  @Put('school/website/result-settings')
  @RequireModule('website')
  @ApiBearerAuth()
  @restricted()
  @privateResponse()
  @ApiOperation({
    summary:
      'Schedule completed exams only. Disabling results revokes issued verification codes.',
  })
  update(@Req() r: SchoolRequest, @Body() config: ResultConfig) {
    const u = admin(r);
    if (config.until && Date.parse(config.until) <= Date.parse(config.from))
      throw new BadRequestException();
    return this.databases.withSchoolClient(u.schoolId, (c) =>
      c.$transaction(async (tx) => {
        if (
          (await tx.examination.count({
            where: { id: { in: config.exams }, status: 'COMPLETED' },
          })) !== config.exams.length
        )
          throw new BadRequestException('Select only completed examinations');
        const data = { config: Object.fromEntries(Object.entries(config)) };
        await tx.resultSettings.upsert({
          where: { id: 1 },
          create: { id: 1, ...data },
          update: data,
        });
        await tx.reportVerification.updateMany({
          where:
            config.enabled && config.exams.length
              ? { examinationId: { notIn: config.exams } }
              : {},
          data: { revoked: true },
        });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId: u.id,
            action: 'results.configure',
            entityType: 'ResultSettings',
            metadata: { enabled: config.enabled, exams: config.exams },
          },
        });
        return { saved: true };
      }),
    );
  }
  @Get('public/results/options')
  @privateResponse()
  @ApiOperation({
    summary:
      'Published sessions, exams and scheduled class sections without student identities',
  })
  async options(@Req() r: Request) {
    const { schoolId } = await this.tenant(r);
    return this.databases.withSchoolClient(schoolId, async (c) => {
      const cfg = settings(
        (await c.resultSettings.findUnique({ where: { id: 1 } }))?.config,
      );
      const exams = available(cfg)
        ? await c.examination.findMany({
            where: { id: { in: cfg.exams }, status: 'COMPLETED' },
            orderBy: { startDate: 'desc' },
            select: {
              id: true,
              name: true,
              academicYear: { select: { id: true, name: true } },
              schedules: {
                distinct: ['sectionId'],
                select: {
                  section: {
                    select: {
                      id: true,
                      name: true,
                      schoolClass: {
                        select: { id: true, name: true, sortOrder: true },
                      },
                    },
                  },
                },
              },
            },
          })
        : [];
      return {
        exams: exams.map((e) => ({
          id: e.id,
          name: e.name,
          nameHi: localName(e.name, true),
          year: e.academicYear,
          sections: e.schedules
            .map((x) => x.section)
            .sort(
              (a, b) =>
                a.schoolClass.sortOrder - b.schoolClass.sortOrder ||
                a.name.localeCompare(b.name),
            ),
        })),
        heading: cfg.heading,
        headingHi: cfg.headingHi,
        menu: cfg.enabled && cfg.menu,
        alert: cfg.announce && exams.length ? cfg.alert : '',
        alertHi: cfg.announce && exams.length ? cfg.alertHi : '',
      };
    });
  }
  @Get('parent/results/children')
  @restricted()
  @ApiBearerAuth()
  @RequireModule('portal')
  @RequirePermissions('school:portal:read')
  @privateResponse()
  @ApiOperation({
    summary:
      'Children linked to this verified guardian within five minutes of login',
  })
  children(@Req() r: SchoolRequest) {
    const u = parent(r);
    return this.databases.withSchoolClient(u.schoolId, async (c) => {
      const links = await c.portalGuardianAccount.findMany({
        where: { platformUserId: u.id },
        select: { guardianId: true },
      });
      const rows = await c.studentGuardian.findMany({
        where: {
          guardianId: { in: links.map((x) => x.guardianId) },
          student: { status: 'ACTIVE' },
        },
        distinct: ['studentId'],
        select: {
          student: { select: { id: true, firstName: true, lastName: true } },
        },
      });
      return rows.map((x) => x.student);
    });
  }
  @Post('parent/results/view')
  @restricted()
  @ApiBearerAuth()
  @RequireModule('portal')
  @RequirePermissions('school:portal:read')
  @privateResponse()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary:
      'View a published report for an owned child. Identifiers stay out of URLs.',
  })
  view(@Req() r: SchoolRequest, @Body() query: SearchResult) {
    return this.issue(r, query, false);
  }
  @Post('parent/results/pdf')
  @restricted()
  @ApiBearerAuth()
  @RequireModule('portal')
  @RequirePermissions('school:portal:read')
  @privateResponse()
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Reauthorize and download an A4 marksheet' })
  pdf(@Req() r: SchoolRequest, @Body() query: SearchResult) {
    return this.issue(r, query, true);
  }
  private async issue(r: SchoolRequest, q: SearchResult, pdf: boolean) {
    const u = parent(r),
      web = await this.tenant(r);
    if (web.schoolId !== u.schoolId) throw deny();
    return this.databases.withSchoolClient(u.schoolId, async (c) => {
      const audit = async (action: string) =>
        c.schoolAuditLog.create({
          data: {
            actorUserId: u.id,
            entityType: 'Examination',
            entityId: q.examId,
            action: 'results.' + action,
          },
        });
      await audit('request');
      const cfg = settings(
        (await c.resultSettings.findUnique({ where: { id: 1 } }))?.config,
      );
      if (
        !available(cfg) ||
        !cfg.exams.includes(q.examId) ||
        (pdf && !cfg.download)
      )
        throw deny();
      const guardians = await c.portalGuardianAccount.findMany({
        where: { platformUserId: u.id },
        select: { guardianId: true },
      });
      const owned = await c.studentGuardian.findFirst({
        where: {
          studentId: q.studentId,
          guardianId: { in: guardians.map((x) => x.guardianId) },
        },
      });
      if (!owned) throw deny();
      const enrollment = await c.studentEnrollment.findFirst({
        where: {
          studentId: q.studentId,
          status: 'ACTIVE',
          academicYearId: q.yearId,
          sectionId: q.sectionId,
          section: { schoolClassId: q.classId },
          student: { status: 'ACTIVE' },
          OR: [
            { rollNumber: q.identifier.trim() },
            { student: { admissionNumber: q.identifier.trim() } },
          ],
        },
      });
      const exam = await c.examination.findFirst({
        where: {
          id: q.examId,
          academicYearId: q.yearId,
          status: 'COMPLETED',
          schedules: { some: { sectionId: q.sectionId } },
        },
      });
      if (!enrollment || !exam) throw deny();
      const decision = await c.reportDecision.findUnique({
        where: {
          examinationId_studentId: {
            examinationId: q.examId,
            studentId: q.studentId,
          },
        },
      });
      if (decision?.withheld) {
        await audit('withheld');
        if (pdf) throw deny();
        return { withheld: true };
      }
      const cards = await this.exams.reportCards(
        u.schoolId,
        q.examId,
        q.sectionId,
      );
      const student = cards.students.find((s) => s.id === q.studentId);
      if (!student?.complete || cards.examination.status !== 'COMPLETED')
        throw deny();
      const days = cfg.attendance
        ? await c.studentAttendance.findMany({
            where: {
              studentId: q.studentId,
              academicYearId: q.yearId,
              sectionId: q.sectionId,
              attendanceDate: { lte: exam.endDate },
            },
            select: { status: true },
          })
        : [];
      const school = (web.live as unknown as Site).settings;
      const asset = school.logo
        ? await this.platform.websiteAsset.findFirst({
            where: { schoolId: u.schoolId, id: school.logo },
          })
        : null;
      const logo =
        asset && /^image\/(png|jpeg|webp)$/.test(asset.mime)
          ? 'data:' +
            asset.mime +
            ';base64,' +
            Buffer.from(asset.data).toString('base64')
          : '';
      const token = randomBytes(32).toString('hex');
      const reference =
        'RC-' +
        digest(u.schoolId + q.examId + q.studentId)
          .slice(0, 14)
          .toUpperCase();
      const html = await report({
        cards,
        student,
        decision,
        cfg,
        school,
        base: web.base,
        logo,
        days,
        roll: enrollment.rollNumber,
        reference,
        token,
        hi: q.language === 'hi',
      });
      const bytes = pdf ? await printPdf(html) : null;
      await c.reportVerification.create({
        data: {
          reference,
          tokenHash: digest(token),
          studentId: q.studentId,
          examinationId: q.examId,
        },
      });
      await audit(pdf ? 'download' : 'view');
      const filename =
        [
          'Report_Card',
          cards.section.schoolClass.name + cards.section.name,
          'Roll',
          enrollment.rollNumber || student.admissionNumber,
          exam.name,
          cards.examination.academicYear.name,
        ]
          .join('_')
          .replace(/[^a-zA-Z0-9_-]/g, '_') + '.pdf';
      return bytes
        ? new StreamableFile(bytes, {
            type: 'application/pdf',
            disposition: 'attachment; filename="' + filename + '"',
          })
        : { html, filename, print: cfg.print, download: cfg.download };
    });
  }
  @Get('public/verify-result/:token')
  @privateResponse()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Verify a report reference without disclosing the student or marks',
  })
  async verify(@Req() r: Request, @Param('token') token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw deny();
    const web = await this.tenant(r);
    return this.databases.withSchoolClient(web.schoolId, async (c) => {
      const doc = await c.reportVerification.findUnique({
        where: { tokenHash: digest(token) },
      });
      if (!doc || doc.revoked) throw deny();
      const exam = await c.examination.findFirst({
        where: {
          id: doc.examinationId,
          status: 'COMPLETED',
          decisions: { none: { studentId: doc.studentId, withheld: true } },
        },
        select: { name: true, academicYear: { select: { name: true } } },
      });
      if (!exam) throw deny();
      return {
        school: web.school.name,
        exam: exam.name,
        year: exam.academicYear.name,
        reference: doc.reference,
        issued: doc.issuedAt,
        authentic: true,
      };
    });
  }
}
