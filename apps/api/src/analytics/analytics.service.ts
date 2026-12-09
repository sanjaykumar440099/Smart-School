import { BadRequestException, Injectable } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { AnalyticsQueryDto } from './dto/analytics-query.dto.js';

interface DatePeriod {
  from: string;
  to: string;
  start: Date;
  endExclusive: Date;
  attendanceStart: Date;
  attendanceEndExclusive: Date;
  todayStart: Date;
  days: number;
}

@Injectable()
export class SchoolAnalyticsService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async summary(schoolId: string, query: AnalyticsQueryDto) {
    const period = this.resolvePeriod(query);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const academicYear = await client.academicYear.findFirst({
        where: { isCurrent: true },
        select: { id: true, name: true },
      });

      const yearFilter = academicYear ? { academicYearId: academicYear.id } : {};
      const [
        activeStudents,
        newAdmissions,
        activeStaff,
        attendanceRows,
        payments,
        refunds,
        outstandingInvoices,
        overdueInvoices,
        completedExaminations,
        completedSchedules,
        sectionEnrollments,
      ] = await Promise.all([
        client.student.count({ where: { status: 'ACTIVE' } }),
        client.student.count({ where: { admittedAt: { gte: period.start, lt: period.endExclusive } } }),
        client.staffMember.count({ where: { status: 'ACTIVE' } }),
        client.studentAttendance.groupBy({
          by: ['status'],
          where: { attendanceDate: { gte: period.attendanceStart, lt: period.attendanceEndExclusive } },
          _count: { _all: true },
        }),
        client.feePayment.aggregate({
          where: { receivedAt: { gte: period.start, lt: period.endExclusive } },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        client.feeRefund.aggregate({
          where: { refundedAt: { gte: period.start, lt: period.endExclusive } },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        client.feeInvoice.aggregate({
          where: { ...yearFilter, status: { in: ['ISSUED', 'PARTIALLY_PAID'] } },
          _sum: { totalAmount: true, paidAmount: true },
          _count: { _all: true },
        }),
        client.feeInvoice.aggregate({
          where: { ...yearFilter, status: { in: ['ISSUED', 'PARTIALLY_PAID'] }, dueDate: { lt: period.todayStart } },
          _sum: { totalAmount: true, paidAmount: true },
          _count: { _all: true },
        }),
        client.examination.count({
          where: { ...yearFilter, status: 'COMPLETED' },
        }),
        client.examSchedule.findMany({
          where: { examination: { is: { ...yearFilter, status: 'COMPLETED' } } },
          select: { id: true, maximumMarks: true },
        }),
        academicYear
          ? client.studentEnrollment.groupBy({
              by: ['sectionId'],
              where: { academicYearId: academicYear.id, status: 'ACTIVE' },
              _count: { _all: true },
            })
          : Promise.resolve([]),
      ]);

      const marksBySchedule = completedSchedules.length
        ? await client.examinationMark.groupBy({
            by: ['scheduleId'],
            where: {
              scheduleId: { in: completedSchedules.map(({ id }) => id) },
              status: 'SCORED',
              marks: { not: null },
            },
            _avg: { marks: true },
            _count: { _all: true },
          })
        : [];

      const sectionIds = sectionEnrollments.map(({ sectionId }) => sectionId);
      const sections = sectionIds.length
        ? await client.section.findMany({
            where: { id: { in: sectionIds } },
            select: { id: true, name: true, schoolClass: { select: { name: true } } },
          })
        : [];

      const attendanceCounts = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const row of attendanceRows) {
        const count = row._count._all;
        if (row.status === 'PRESENT') attendanceCounts.present = count;
        if (row.status === 'LATE') attendanceCounts.late = count;
        if (row.status === 'ABSENT') attendanceCounts.absent = count;
        if (row.status === 'EXCUSED') attendanceCounts.excused = count;
      }

      const attendanceEligible = attendanceCounts.present + attendanceCounts.late + attendanceCounts.absent;
      const attended = attendanceCounts.present + attendanceCounts.late;
      const averageScore = this.averageScorePercent(marksBySchedule, completedSchedules);
      const invoiceBalance = (total: unknown, paid: unknown) => Math.max(0, Number(total ?? 0) - Number(paid ?? 0));
      const sectionById = new Map(sections.map((section) => [section.id, section]));

      return {
        period: { from: period.from, to: period.to, days: period.days },
        academicYear,
        students: {
          active: activeStudents,
          admissions: newAdmissions,
          bySection: sectionEnrollments
            .map(({ sectionId, _count }) => {
              const section = sectionById.get(sectionId);
              return section
                ? { className: section.schoolClass.name, sectionName: section.name, students: _count._all }
                : null;
            })
            .filter((row): row is NonNullable<typeof row> => row !== null)
            .sort((left, right) => left.className.localeCompare(right.className) || left.sectionName.localeCompare(right.sectionName)),
        },
        staff: { active: activeStaff },
        attendance: {
          ...attendanceCounts,
          eligible: attendanceEligible,
          rate: attendanceEligible ? Number(((attended / attendanceEligible) * 100).toFixed(1)) : null,
        },
        fees: {
          collected: Number(payments._sum.amount ?? 0) - Number(refunds._sum.amount ?? 0),
          refunds: Number(refunds._sum.amount ?? 0),
          paymentsRecorded: payments._count._all,
          outstanding: invoiceBalance(outstandingInvoices._sum.totalAmount, outstandingInvoices._sum.paidAmount),
          outstandingInvoices: outstandingInvoices._count._all,
          overdue: invoiceBalance(overdueInvoices._sum.totalAmount, overdueInvoices._sum.paidAmount),
          overdueInvoices: overdueInvoices._count._all,
        },
        academics: {
          completedExaminations,
          scoredMarks: averageScore.scoredMarks,
          averageScorePercent: averageScore.averagePercent,
        },
      };
    });
  }

  private resolvePeriod(query: AnalyticsQueryDto): DatePeriod {
    if (Boolean(query.from) !== Boolean(query.to)) {
      throw new BadRequestException({ code: 'INVALID_REPORT_PERIOD', message: 'Provide both start and end dates.' });
    }

    const timezone = query.timezone || 'UTC';
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    } catch {
      throw new BadRequestException({ code: 'INVALID_REPORT_TIMEZONE', message: 'Provide a valid time zone.' });
    }

    const todayDateText = this.dateInTimezone(new Date(), timezone);
    const to = query.to ? this.parseDate(query.to) : this.parseDate(todayDateText);
    const from = query.from ? this.parseDate(query.from) : this.parseDate(this.shiftDate(todayDateText, -29));
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;

    if (days < 1 || days > 366) {
      throw new BadRequestException({ code: 'INVALID_REPORT_PERIOD', message: 'The report period must be between 1 and 366 days.' });
    }

    const endDateExclusive = this.shiftDate(this.formatDate(to), 1);
    return {
      from: this.formatDate(from),
      to: this.formatDate(to),
      start: this.instantAtLocalMidnight(this.formatDate(from), timezone),
      endExclusive: this.instantAtLocalMidnight(endDateExclusive, timezone),
      attendanceStart: from,
      attendanceEndExclusive: this.parseDate(endDateExclusive),
      todayStart: this.parseDate(todayDateText),
      days,
    };
  }

  private instantAtLocalMidnight(dateText: string, timezone: string): Date {
    const targetParts = dateText.split('-').map(Number);
    const target = Date.UTC(targetParts[0], targetParts[1] - 1, targetParts[2]);
    let guess = target;
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(({ type, value }) => [type, value]));
      const represented = Date.UTC(Number(parts['year']), Number(parts['month']) - 1, Number(parts['day']), Number(parts['hour']), Number(parts['minute']), Number(parts['second']));
      guess += target - represented;
    }
    return new Date(guess);
  }

  private dateInTimezone(value: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(value);
    const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
    return `${values['year']}-${values['month']}-${values['day']}`;
  }

  private shiftDate(value: string, days: number): string {
    const result = this.parseDate(value);
    result.setUTCDate(result.getUTCDate() + days);
    return this.formatDate(result);
  }

  private parseDate(value: string): Date {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || this.formatDate(parsed) !== value) {
      throw new BadRequestException({ code: 'INVALID_REPORT_PERIOD', message: 'Report dates must be valid calendar dates.' });
    }
    return parsed;
  }

  private formatDate(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  private averageScorePercent(
    marks: { scheduleId: string; _avg: { marks: unknown }; _count: { _all: number } }[],
    schedules: { id: string; maximumMarks: unknown }[],
  ) {
    const maximumBySchedule = new Map(schedules.map(({ id, maximumMarks }) => [id, Number(maximumMarks)]));
    let weightedPercentTotal = 0;
    let scoredMarks = 0;

    for (const result of marks) {
      const maximum = maximumBySchedule.get(result.scheduleId) ?? 0;
      const average = Number(result._avg.marks ?? 0);
      if (maximum <= 0 || result._count._all === 0) continue;
      weightedPercentTotal += (average / maximum) * 100 * result._count._all;
      scoredMarks += result._count._all;
    }

    return {
      scoredMarks,
      averagePercent: scoredMarks ? Number((weightedPercentTotal / scoredMarks).toFixed(1)) : null,
    };
  }
}
