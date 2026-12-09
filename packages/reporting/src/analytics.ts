import type { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';

export interface AnalyticsQuery {
  from?: string;
  to?: string;
  timezone?: string;
}

export interface AnalyticsDatePeriod {
  from: string;
  to: string;
  start: Date;
  endExclusive: Date;
  attendanceStart: Date;
  attendanceEndExclusive: Date;
  todayStart: Date;
  days: number;
}

export interface AnalyticsSummary {
  period: { from: string; to: string; days: number };
  academicYear: { id: string; name: string } | null;
  students: {
    active: number;
    admissions: number;
    bySection: { className: string; sectionName: string; students: number }[];
  };
  staff: { active: number };
  attendance: {
    present: number;
    late: number;
    absent: number;
    excused: number;
    eligible: number;
    rate: number | null;
  };
  fees: {
    collected: number;
    refunds: number;
    paymentsRecorded: number;
    outstanding: number;
    outstandingInvoices: number;
    overdue: number;
    overdueInvoices: number;
  };
  academics: {
    completedExaminations: number;
    scoredMarks: number;
    averageScorePercent: number | null;
    bySubject: { subject: string; scoredMarks: number; averageScorePercent: number }[];
    bySection: { className: string; sectionName: string; scoredMarks: number; averageScorePercent: number }[];
    examinationTrend: { examination: string; completedOn: string; scoredMarks: number; averageScorePercent: number | null }[];
  };
}

export class AnalyticsPeriodValidationError extends Error {
  constructor(readonly code: 'INVALID_REPORT_PERIOD' | 'INVALID_REPORT_TIMEZONE', message: string) {
    super(message);
    this.name = 'AnalyticsPeriodValidationError';
  }
}

export function resolveAnalyticsPeriod(query: AnalyticsQuery, now = new Date()): AnalyticsDatePeriod {
  if (Boolean(query.from) !== Boolean(query.to)) {
    throw new AnalyticsPeriodValidationError('INVALID_REPORT_PERIOD', 'Provide both start and end dates.');
  }

  const timezone = query.timezone || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    throw new AnalyticsPeriodValidationError('INVALID_REPORT_TIMEZONE', 'Provide a valid time zone.');
  }

  const todayDateText = localDateString(now, timezone);
  const to = query.to ? parseDate(query.to) : parseDate(todayDateText);
  const from = query.from ? parseDate(query.from) : parseDate(shiftDate(todayDateText, -29));
  const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;

  if (days < 1 || days > 366) {
    throw new AnalyticsPeriodValidationError('INVALID_REPORT_PERIOD', 'The report period must be between 1 and 366 days.');
  }

  const fromText = formatDate(from);
  const toText = formatDate(to);
  const endDateExclusive = shiftDate(toText, 1);
  return {
    from: fromText,
    to: toText,
    start: instantAtLocalMidnight(fromText, timezone),
    endExclusive: instantAtLocalMidnight(endDateExclusive, timezone),
    attendanceStart: from,
    attendanceEndExclusive: parseDate(endDateExclusive),
    todayStart: parseDate(todayDateText),
    days,
  };
}

export function localDateString(value: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

export function shiftDate(value: string, days: number): string {
  const result = parseDate(value);
  result.setUTCDate(result.getUTCDate() + days);
  return formatDate(result);
}

export async function buildSchoolAnalyticsSummary(
  client: SchoolPrismaClient,
  period: AnalyticsDatePeriod,
): Promise<AnalyticsSummary> {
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
    completedExamRows,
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
    client.examination.findMany({
      where: { ...yearFilter, status: 'COMPLETED' },
      select: { id: true, name: true, endDate: true },
      orderBy: [{ endDate: 'asc' }, { name: 'asc' }],
    }),
    client.examSchedule.findMany({
      where: { examination: { is: { ...yearFilter, status: 'COMPLETED' } } },
      select: {
        id: true,
        examinationId: true,
        subjectId: true,
        sectionId: true,
        maximumMarks: true,
        subject: { select: { name: true } },
        section: { select: { name: true, schoolClass: { select: { name: true } } } },
      },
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
    if (row.status === 'PRESENT') attendanceCounts.present = row._count._all;
    if (row.status === 'LATE') attendanceCounts.late = row._count._all;
    if (row.status === 'ABSENT') attendanceCounts.absent = row._count._all;
    if (row.status === 'EXCUSED') attendanceCounts.excused = row._count._all;
  }

  const attendanceEligible = attendanceCounts.present + attendanceCounts.late + attendanceCounts.absent;
  const academicPerformance = buildAcademicPerformance(completedExamRows, completedSchedules, marksBySchedule);
  const invoiceBalance = (total: unknown, paid: unknown) => Math.max(0, Number(total ?? 0) - Number(paid ?? 0));
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const bySection = sectionEnrollments
    .map(({ sectionId, _count }) => {
      const section = sectionById.get(sectionId);
      return section ? { className: section.schoolClass.name, sectionName: section.name, students: _count._all } : null;
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((left, right) => left.className.localeCompare(right.className) || left.sectionName.localeCompare(right.sectionName));

  return {
    period: { from: period.from, to: period.to, days: period.days },
    academicYear,
    students: { active: activeStudents, admissions: newAdmissions, bySection },
    staff: { active: activeStaff },
    attendance: {
      ...attendanceCounts,
      eligible: attendanceEligible,
      rate: attendanceEligible
        ? Number((((attendanceCounts.present + attendanceCounts.late) / attendanceEligible) * 100).toFixed(1))
        : null,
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
      completedExaminations: completedExamRows.length,
      ...academicPerformance,
    },
  };
}

export function analyticsSummaryCsv(summary: AnalyticsSummary): string {
  const rows: (string | number)[][] = [
    ['Smart School analytics'],
    ['Report period', summary.period.from, summary.period.to],
    ['Academic year', summary.academicYear?.name ?? 'Not configured'],
    [],
    ['Metric', 'Value'],
    ['Active students', summary.students.active],
    ['Admissions in period', summary.students.admissions],
    ['Active staff', summary.staff.active],
    ['Attendance rate (%)', summary.attendance.rate ?? 'No attendance recorded'],
    ['Present marks', summary.attendance.present],
    ['Late marks', summary.attendance.late],
    ['Absent marks', summary.attendance.absent],
    ['Excused marks', summary.attendance.excused],
    ['Net fee collection (INR)', summary.fees.collected],
    ['Refunds recorded (INR)', summary.fees.refunds],
    ['Outstanding invoices (INR)', summary.fees.outstanding],
    ['Overdue invoices (INR)', summary.fees.overdue],
    ['Completed examinations', summary.academics.completedExaminations],
    ['Average exam score (%)', summary.academics.averageScorePercent ?? 'No scored marks'],
    [],
    ['Class', 'Section', 'Active students'],
    ...summary.students.bySection.map((row) => [row.className, row.sectionName, row.students]),
    [],
    ['Academic performance by subject'],
    ['Subject', 'Scored marks', 'Average score (%)'],
    ...summary.academics.bySubject.map((row) => [row.subject, row.scoredMarks, row.averageScorePercent]),
    [],
    ['Academic performance by class section'],
    ['Class', 'Section', 'Scored marks', 'Average score (%)'],
    ...summary.academics.bySection.map((row) => [row.className, row.sectionName, row.scoredMarks, row.averageScorePercent]),
    [],
    ['Recent examination performance'],
    ['Examination', 'Completed on', 'Scored marks', 'Average score (%)'],
    ...summary.academics.examinationTrend.map((row) => [row.examination, row.completedOn, row.scoredMarks, row.averageScorePercent ?? 'No scored marks']),
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function csvCell(value: string | number): string {
  const text = typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

interface ScoreAccumulator {
  weightedPercentTotal: number;
  scoredMarks: number;
}

function buildAcademicPerformance(
  examinations: { id: string; name: string; endDate: Date }[],
  schedules: {
    id: string;
    examinationId: string;
    subjectId: string;
    sectionId: string;
    maximumMarks: unknown;
    subject: { name: string };
    section: { name: string; schoolClass: { name: string } };
  }[],
  marks: { scheduleId: string; _avg: { marks: unknown }; _count: { _all: number } }[],
) {
  const schedulesById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  const subjects = new Map<string, ScoreAccumulator & { subject: string }>();
  const sections = new Map<string, ScoreAccumulator & { className: string; sectionName: string }>();
  const examinationsById = new Map(examinations.map((examination) => [
    examination.id,
    { examination: examination.name, completedOn: examination.endDate.toISOString().slice(0, 10), weightedPercentTotal: 0, scoredMarks: 0 },
  ]));
  let overall: ScoreAccumulator = { weightedPercentTotal: 0, scoredMarks: 0 };

  for (const result of marks) {
    const schedule = schedulesById.get(result.scheduleId);
    const maximum = Number(schedule?.maximumMarks ?? 0);
    const average = Number(result._avg.marks ?? 0);
    const count = result._count._all;
    if (!schedule || maximum <= 0 || count <= 0 || !Number.isFinite(average)) continue;

    const weightedPercent = (average / maximum) * 100 * count;
    overall.weightedPercentTotal += weightedPercent;
    overall.scoredMarks += count;

    const subject = subjects.get(schedule.subjectId) ?? { subject: schedule.subject.name, weightedPercentTotal: 0, scoredMarks: 0 };
    subject.weightedPercentTotal += weightedPercent;
    subject.scoredMarks += count;
    subjects.set(schedule.subjectId, subject);

    const section = sections.get(schedule.sectionId) ?? {
      className: schedule.section.schoolClass.name,
      sectionName: schedule.section.name,
      weightedPercentTotal: 0,
      scoredMarks: 0,
    };
    section.weightedPercentTotal += weightedPercent;
    section.scoredMarks += count;
    sections.set(schedule.sectionId, section);

    const examination = examinationsById.get(schedule.examinationId);
    if (examination) {
      examination.weightedPercentTotal += weightedPercent;
      examination.scoredMarks += count;
    }
  }

  const average = (score: ScoreAccumulator) => score.scoredMarks
    ? Number((score.weightedPercentTotal / score.scoredMarks).toFixed(1))
    : null;
  const examinationTrend = [...examinationsById.values()].slice(-12).map((exam) => ({
    examination: exam.examination,
    completedOn: exam.completedOn,
    scoredMarks: exam.scoredMarks,
    averageScorePercent: average(exam),
  }));

  return {
    scoredMarks: overall.scoredMarks,
    averageScorePercent: average(overall),
    bySubject: [...subjects.values()]
      .map((score) => ({ subject: score.subject, scoredMarks: score.scoredMarks, averageScorePercent: average(score)! }))
      .sort((left, right) => right.averageScorePercent - left.averageScorePercent || left.subject.localeCompare(right.subject)),
    bySection: [...sections.values()]
      .map((score) => ({
        className: score.className,
        sectionName: score.sectionName,
        scoredMarks: score.scoredMarks,
        averageScorePercent: average(score)!,
      }))
      .sort((left, right) => left.className.localeCompare(right.className) || left.sectionName.localeCompare(right.sectionName)),
    examinationTrend,
  };
}

function instantAtLocalMidnight(dateText: string, timezone: string): Date {
  const [year, month, day] = dateText.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  let guess = target;
  const formatter = localDateTimeFormatter(timezone);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(({ type, value }) => [type, value]));
    const represented = Date.UTC(Number(parts['year']), Number(parts['month']) - 1, Number(parts['day']), Number(parts['hour']), Number(parts['minute']), Number(parts['second']));
    guess += target - represented;
  }
  return new Date(guess);
}

function localDateTimeFormatter(timezone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
}

function parseDate(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || formatDate(parsed) !== value) {
    throw new AnalyticsPeriodValidationError('INVALID_REPORT_PERIOD', 'Report dates must be valid calendar dates.');
  }
  return parsed;
}

function formatDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}
