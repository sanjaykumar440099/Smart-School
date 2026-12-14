import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/school';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateAnnouncementDto } from './dto/create-announcement.dto.js';
import type { CreateCalendarEventDto } from './dto/create-calendar-event.dto.js';
import type { CreateMessageThreadDto } from './dto/create-message-thread.dto.js';
import type { CreateThreadMessageDto } from './dto/create-thread-message.dto.js';
import type { UpdateThreadStatusDto } from './dto/update-thread-status.dto.js';

interface NotificationInput {
  userId: string;
  titleHi?: string | null;
  bodyHi?: string | null;
  dedupeKey: string;
  kind: 'ANNOUNCEMENT' | 'CALENDAR' | 'MESSAGE';
  title: string;
  body: string;
  target: string;
}

@Injectable()
export class CommunicationsService {
  constructor(
    private readonly tenantDatabases: TenantDatabaseClientManager,
    private readonly platform: PlatformPrismaService,
  ) {}

  async parentPortal(schoolId: string, userId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const links = await client.portalGuardianAccount.findMany({
        where: { platformUserId: userId, guardian: { students: { some: { student: { status: { in: ['ACTIVE', 'GRADUATED'] } } } } } },
        select: { guardian: { select: { id: true, firstName: true, lastName: true, students: { where: { student: { status: { in: ['ACTIVE', 'GRADUATED'] } } }, select: { studentId: true } } } } },
      });
      const guardianIds = [...new Set(links.map(({ guardian }) => guardian.id))];
      const studentIds = [...new Set(links.flatMap(({ guardian }) => guardian.students.map(({ studentId }) => studentId)))];
      const [enrollments, announcements, events, threads, notifications, unreadCount] = await Promise.all([
        studentIds.length ? client.studentEnrollment.findMany({ where: { studentId: { in: studentIds }, status: 'ACTIVE', academicYear: { isCurrent: true } }, select: { sectionId: true } }) : Promise.resolve([]),
        client.schoolAnnouncement.findMany({
          where: { status: 'PUBLISHED', OR: [{ audience: 'SCHOOL' }, { audience: 'SECTION', sectionId: { in: [] } }] },
          include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } },
          orderBy: { publishedAt: 'desc' }, take: 50,
        }),
        client.schoolCalendarEvent.findMany({ where: { status: 'SCHEDULED', endDate: { gte: this.todayDate() }, sectionId: null }, include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } }, orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }], take: 60 }),
        client.communicationThread.findMany({ where: { parentUserId: userId, guardian: { portalAccounts: { some: { platformUserId: userId } } } }, include: { guardian: { select: { firstName: true, lastName: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { lastMessageAt: 'desc' }, take: 40 }),
        client.schoolNotification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
        client.schoolNotification.count({ where: { userId, readAt: null } }),
      ]);
      const sectionIds = [...new Set(enrollments.map(({ sectionId }) => sectionId))];
      const [sectionAnnouncements, sectionEvents] = sectionIds.length ? await Promise.all([
        client.schoolAnnouncement.findMany({ where: { status: 'PUBLISHED', audience: 'SECTION', sectionId: { in: sectionIds } }, include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } }, orderBy: { publishedAt: 'desc' }, take: 50 }),
        client.schoolCalendarEvent.findMany({ where: { status: 'SCHEDULED', endDate: { gte: this.todayDate() }, sectionId: { in: sectionIds } }, include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } }, orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }], take: 60 }),
      ]) : [[], []];
      const announcementById = new Map([...announcements, ...sectionAnnouncements].map((item) => [item.id, item]));
      const eventById = new Map([...events, ...sectionEvents].map((item) => [item.id, item]));
      return {
        guardians: links.filter(({ guardian }) => guardianIds.includes(guardian.id)).map(({ guardian }) => ({ id: guardian.id, firstName: guardian.firstName, lastName: guardian.lastName })),
        announcements: [...announcementById.values()].sort((left, right) => (right.publishedAt?.getTime() ?? 0) - (left.publishedAt?.getTime() ?? 0)),
        events: [...eventById.values()].sort((left, right) => left.startDate.getTime() - right.startDate.getTime()),
        threads,
        notifications,
        unreadCount,
      };
    });
  }

  async adminOverview(schoolId: string) {
    const [data] = await Promise.all([this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [classes, announcements, events, threads] = await Promise.all([
        client.schoolClass.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, sections: { orderBy: { name: 'asc' }, select: { id: true, name: true } } } }),
        client.schoolAnnouncement.findMany({ include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
        client.schoolCalendarEvent.findMany({ where: { endDate: { gte: this.dateDaysAgo(30) } }, include: { translations: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } }, orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }], take: 120 }),
        client.communicationThread.findMany({ include: { guardian: { select: { firstName: true, lastName: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { lastMessageAt: 'desc' }, take: 100 }),
      ]);
      return { classes, announcements, events, threads };
    })]);
    const parentIds = [...new Set(data.threads.map(({ parentUserId }) => parentUserId))];
    const users = parentIds.length ? await this.platform.platformUser.findMany({ where: { id: { in: parentIds } }, select: { id: true, email: true, firstName: true, lastName: true } }) : [];
    const userById = new Map(users.map((user) => [user.id, user]));
    return { ...data, threads: data.threads.map((thread) => ({ ...thread, parent: userById.get(thread.parentUserId) ?? null })) };
  }

  async notifications(schoolId: string, userId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [items, unreadCount] = await Promise.all([
        client.schoolNotification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
        client.schoolNotification.count({ where: { userId, readAt: null } }),
      ]);
      return { items, unreadCount };
    });
  }

  async adminThreads(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const threads = await client.communicationThread.findMany({ include: { guardian: { select: { firstName: true, lastName: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { lastMessageAt: 'desc' }, take: 100 });
      const parentIds = [...new Set(threads.map(({ parentUserId }) => parentUserId))];
      const users = parentIds.length ? await this.platform.platformUser.findMany({ where: { id: { in: parentIds } }, select: { id: true, email: true, firstName: true, lastName: true } }) : [];
      const userById = new Map(users.map((user) => [user.id, user]));
      return { items: threads.map((thread) => ({ ...thread, parent: userById.get(thread.parentUserId) ?? null })) };
    });
  }

  async createAnnouncement(schoolId: string, actorId: string, input: CreateAnnouncementDto) {
    if (input.title.trim().length < 3 || input.body.trim().length < 2) throw new BadRequestException({ code: 'ANNOUNCEMENT_CONTENT_REQUIRED', message: 'Add a title and announcement message.' });
    if (input.audience === 'SECTION' && !input.sectionId) throw new BadRequestException({ code: 'SECTION_REQUIRED', message: 'Choose a class section for a section announcement.' });
    if (input.audience === 'SCHOOL' && input.sectionId) throw new BadRequestException({ code: 'SECTION_NOT_ALLOWED', message: 'School-wide announcements cannot specify a section.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      if (input.sectionId && !(await client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }))) throw new NotFoundException({ code: 'SECTION_NOT_FOUND', message: 'The selected section was not found.' });
      return client.$transaction(async (tx) => {
        const item = await tx.schoolAnnouncement.create({ data: { translations: input.titleHi?.trim() || input.bodyHi?.trim() ? { create: { language: 'hi', title: input.titleHi?.trim() || null, body: input.bodyHi?.trim() || null } } : undefined, title: input.title.trim(), body: input.body.trim(), audience: input.audience, sectionId: input.sectionId ?? null, createdBy: actorId } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'communications.announcement.create', entityType: 'SchoolAnnouncement', entityId: item.id, metadata: { audience: item.audience, sectionId: item.sectionId } } });
        return item;
      });
    });
  }

  async publishAnnouncement(schoolId: string, actorId: string, announcementId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const current = await client.schoolAnnouncement.findUnique({ where: { id: announcementId }, select: { id: true, title: true, body: true, translations: true, audience: true, sectionId: true, status: true } });
      if (!current) throw new NotFoundException({ code: 'ANNOUNCEMENT_NOT_FOUND', message: 'The announcement was not found.' });
      if (current.status !== 'DRAFT') throw new ConflictException({ code: 'ANNOUNCEMENT_NOT_DRAFT', message: 'Only a draft announcement can be published.' });
      const userIds = await this.parentRecipients(schoolId, current.sectionId, client);
      return client.$transaction(async (tx) => {
        const update = await tx.schoolAnnouncement.updateMany({ where: { id: announcementId, status: 'DRAFT' }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
        if (update.count !== 1) throw new ConflictException({ code: 'ANNOUNCEMENT_STATE_CHANGED', message: 'Refresh the announcement and try again.' });
        await this.insertNotifications(tx, userIds.map((userId) => ({ userId, dedupeKey: `announcement:${announcementId}`, kind: 'ANNOUNCEMENT' as const, titleHi: current.translations.find(row => row.language === 'hi')?.title, bodyHi: this.preview(current.translations.find(row => row.language === 'hi')?.body || '') || null, title: current.title, body: this.preview(current.body), target: '/school/portal#communications' })));
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'communications.announcement.publish', entityType: 'SchoolAnnouncement', entityId: announcementId, metadata: { audience: current.audience, sectionId: current.sectionId, recipientCount: userIds.length } } });
        return tx.schoolAnnouncement.findUniqueOrThrow({ where: { id: announcementId }, include: { section: { select: { name: true, schoolClass: { select: { name: true } } } } } });
      });
    });
  }

  async archiveAnnouncement(schoolId: string, actorId: string, announcementId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const update = await client.schoolAnnouncement.updateMany({ where: { id: announcementId, status: { in: ['DRAFT', 'PUBLISHED'] } }, data: { status: 'ARCHIVED' } });
      if (!update.count) throw new NotFoundException({ code: 'ANNOUNCEMENT_NOT_FOUND', message: 'The announcement was not found or is already archived.' });
      await client.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'communications.announcement.archive', entityType: 'SchoolAnnouncement', entityId: announcementId } });
      return { id: announcementId, status: 'ARCHIVED' };
    });
  }

  async createCalendarEvent(schoolId: string, actorId: string, input: CreateCalendarEventDto) {
    if (input.title.trim().length < 3) throw new BadRequestException({ code: 'EVENT_TITLE_REQUIRED', message: 'Add a title for the calendar event.' });
    const startDate = this.parseDate(input.startDate, 'startDate');
    const endDate = this.parseDate(input.endDate, 'endDate');
    if (endDate < startDate) throw new BadRequestException({ code: 'INVALID_EVENT_RANGE', message: 'The event end date must be on or after its start date.' });
    if (endDate.getTime() - startDate.getTime() > 366 * 86_400_000) throw new BadRequestException({ code: 'EVENT_TOO_LONG', message: 'Calendar events cannot span more than one year.' });
    const isAllDay = input.isAllDay ?? !input.startTime;
    if (!isAllDay && (!input.startTime || !input.endTime)) throw new BadRequestException({ code: 'EVENT_TIME_REQUIRED', message: 'Set both a start and end time for timed events.' });
    if (!isAllDay && startDate.getTime() === endDate.getTime() && input.endTime! <= input.startTime!) throw new BadRequestException({ code: 'INVALID_EVENT_TIME', message: 'The event end time must be after its start time.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      if (input.sectionId && !(await client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }))) throw new NotFoundException({ code: 'SECTION_NOT_FOUND', message: 'The selected section was not found.' });
      return client.$transaction(async (tx) => {
        const event = await tx.schoolCalendarEvent.create({ data: { translations: input.titleHi?.trim() || input.descriptionHi?.trim() ? { create: { language: 'hi', title: input.titleHi?.trim() || null, description: input.descriptionHi?.trim() || null } } : undefined, title: input.title.trim(), description: input.description?.trim() || null, eventType: input.eventType, sectionId: input.sectionId ?? null, startDate, endDate, startTime: isAllDay ? null : input.startTime!, endTime: isAllDay ? null : input.endTime!, isAllDay, createdBy: actorId }, include: { section: { select: { name: true, schoolClass: { select: { name: true } } } } } });
        const userIds = await this.parentRecipients(schoolId, event.sectionId, tx);
        await this.insertNotifications(tx, userIds.map((userId) => ({ userId, dedupeKey: `calendar:${event.id}`, kind: 'CALENDAR' as const, bodyHi: [input.startDate, ...(input.endDate !== input.startDate ? [input.endDate] : [])].join(' – '), titleHi: input.titleHi?.trim() || null, title: event.title, body: `${event.eventType} · ${input.startDate}${input.startDate === input.endDate ? '' : ` – ${input.endDate}`}`, target: '/school/portal#communications' })));
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'communications.calendar.create', entityType: 'SchoolCalendarEvent', entityId: event.id, metadata: { eventType: event.eventType, sectionId: event.sectionId, startDate: input.startDate, endDate: input.endDate, recipientCount: userIds.length } } });
        return event;
      });
    });
  }

  async cancelCalendarEvent(schoolId: string, actorId: string, eventId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const event = await client.schoolCalendarEvent.updateMany({ where: { id: eventId, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
      if (!event.count) throw new NotFoundException({ code: 'CALENDAR_EVENT_NOT_FOUND', message: 'The event was not found or is already cancelled.' });
      const changed = await client.schoolCalendarEvent.findUniqueOrThrow({ where: { id: eventId }, select: { id: true, title: true, translations: true, sectionId: true } });
      const recipients = await this.parentRecipients(schoolId, changed.sectionId, client);
      await this.insertNotifications(client, recipients.map((userId) => ({ userId, dedupeKey: `calendar-cancel:${eventId}`, kind: 'CALENDAR' as const, titleHi: (`रद्द: ${changed.translations.find(row => row.language === 'hi')?.title || changed.title}`).slice(0, 160), bodyHi: 'विद्यालय का यह कार्यक्रम रद्द हो गया है।', title: (`Cancelled: ${changed.title}`).slice(0, 160), body: 'This school calendar event has been cancelled.', target: '/school/portal#communications' })));
      await client.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'communications.calendar.cancel', entityType: 'SchoolCalendarEvent', entityId: eventId, metadata: { recipientCount: recipients.length } } });
      return { id: eventId, status: 'CANCELLED' };
    });
  }

  async createParentThread(schoolId: string, parentId: string, input: CreateMessageThreadDto) {
    if (input.subject.trim().length < 3 || input.message.trim().length < 2) throw new BadRequestException({ code: 'MESSAGE_CONTENT_REQUIRED', message: 'Add a subject and message before sending.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const guardian = await client.guardian.findFirst({ where: { id: input.guardianId, portalAccounts: { some: { platformUserId: parentId } }, students: { some: { student: { status: { in: ['ACTIVE', 'GRADUATED'] } } } } }, select: { id: true } });
      if (!guardian) throw new ForbiddenException({ code: 'GUARDIAN_NOT_LINKED', message: 'Choose a guardian record linked to your family account.' });
      const adminIds = await this.adminRecipients(schoolId);
      return client.$transaction(async (tx) => {
        const thread = await tx.communicationThread.create({ data: { guardianId: guardian.id, parentUserId: parentId, subject: input.subject.trim() } });
        const message = await tx.communicationMessage.create({ data: { threadId: thread.id, senderId: parentId, body: input.message.trim() } });
        await this.insertNotifications(tx, adminIds.map((userId) => ({ userId, dedupeKey: `message:${message.id}`, kind: 'MESSAGE' as const, titleHi: 'परिवार से नया संदेश', title: 'New family message', body: `${input.subject.trim()}: ${this.preview(input.message)}`, target: `/school/communications?thread=${thread.id}` })));
        await tx.schoolAuditLog.create({ data: { actorUserId: parentId, action: 'communications.thread.create', entityType: 'CommunicationThread', entityId: thread.id, metadata: { guardianId: guardian.id, recipientCount: adminIds.length } } });
        return thread;
      });
    });
  }

  async parentThreads(schoolId: string, userId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.communicationThread.findMany({ where: { parentUserId: userId, guardian: { portalAccounts: { some: { platformUserId: userId } } } }, include: { guardian: { select: { firstName: true, lastName: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { lastMessageAt: 'desc' }, take: 40 }));
  }

  async threadMessages(schoolId: string, userId: string, threadId: string, isAdmin: boolean) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const thread = isAdmin
        ? await client.communicationThread.findUnique({ where: { id: threadId }, select: { id: true } })
        : await client.communicationThread.findFirst({ where: { id: threadId, parentUserId: userId, guardian: { portalAccounts: { some: { platformUserId: userId } } } }, select: { id: true } });
      if (!thread) throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'The message thread was not found.' });
      const messages = await client.communicationMessage.findMany({ where: { threadId }, orderBy: { createdAt: 'asc' }, take: 200 });
      return { items: messages.map((message) => ({ ...message, isMine: message.senderId === userId })) };
    });
  }

  async sendThreadMessage(schoolId: string, senderId: string, threadId: string, input: CreateThreadMessageDto, isAdmin: boolean) {
    if (input.body.trim().length < 2) throw new BadRequestException({ code: 'MESSAGE_REQUIRED', message: 'Write a message before sending.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const thread = await client.communicationThread.findUnique({ where: { id: threadId }, select: { id: true, parentUserId: true, guardianId: true, subject: true, status: true, guardian: { select: { portalAccounts: { select: { platformUserId: true } } } } } });
      if (!thread) throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'The message thread was not found.' });
      if (!isAdmin && (thread.parentUserId !== senderId || !thread.guardian.portalAccounts.some(({ platformUserId }) => platformUserId === senderId))) throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'The message thread was not found.' });
      if (isAdmin && !thread.guardian.portalAccounts.some(({ platformUserId }) => platformUserId === thread.parentUserId)) throw new ConflictException({ code: 'PARENT_ACCESS_REVOKED', message: 'The parent access link has been removed; no further messages can be sent.' });
      if (thread.status !== 'OPEN') throw new ConflictException({ code: 'THREAD_CLOSED', message: 'Reopen this thread before sending another message.' });
      const recipientIds = isAdmin ? [thread.parentUserId] : await this.adminRecipients(schoolId);
      return client.$transaction(async (tx) => {
        const message = await tx.communicationMessage.create({ data: { threadId, senderId, body: input.body.trim() } });
        await tx.communicationThread.update({ where: { id: threadId }, data: { lastMessageAt: message.createdAt } });
        await this.insertNotifications(tx, recipientIds.filter((id) => id !== senderId).map((userId) => ({ userId, dedupeKey: `message:${message.id}`, kind: 'MESSAGE' as const, titleHi: isAdmin ? 'विद्यालय ने आपके संदेश का उत्तर दिया' : 'परिवार से नया संदेश', title: isAdmin ? 'School replied to your message' : 'New family message', body: this.preview(input.body), target: isAdmin ? '/school/portal#communications' : `/school/communications?thread=${threadId}` })));
        await tx.schoolAuditLog.create({ data: { actorUserId: senderId, action: 'communications.message.create', entityType: 'CommunicationMessage', entityId: message.id, metadata: { threadId, senderRole: isAdmin ? 'SCHOOL' : 'PARENT' } } });
        return message;
      });
    });
  }

  async setThreadStatus(schoolId: string, actorId: string, threadId: string, input: UpdateThreadStatusDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const changed = await client.communicationThread.updateMany({ where: { id: threadId }, data: { status: input.status } });
      if (!changed.count) throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'The message thread was not found.' });
      await client.schoolAuditLog.create({ data: { actorUserId: actorId, action: `communications.thread.${input.status.toLowerCase()}`, entityType: 'CommunicationThread', entityId: threadId } });
      return { id: threadId, status: input.status };
    });
  }

  async markNotificationRead(schoolId: string, userId: string, notificationId?: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const where = { userId, readAt: null, ...(notificationId ? { id: notificationId } : {}) };
      if (notificationId) {
        const existing = await client.schoolNotification.findFirst({ where: { id: notificationId, userId }, select: { id: true } });
        if (!existing) throw new NotFoundException({ code: 'NOTIFICATION_NOT_FOUND', message: 'The notification was not found.' });
      }
      const result = await client.schoolNotification.updateMany({ where, data: { readAt: new Date() } });
      return notificationId ? { id: notificationId, read: true } : { updated: result.count };
    });
  }

  private async parentRecipients(schoolId: string, sectionId: string | null, client: Pick<Prisma.TransactionClient, 'studentGuardian'>) {
    const links = await client.studentGuardian.findMany({ where: { student: sectionId ? { status: 'ACTIVE', enrollments: { some: { status: 'ACTIVE', academicYear: { isCurrent: true }, sectionId } } } : { status: 'ACTIVE' } }, select: { guardian: { select: { portalAccounts: { select: { platformUserId: true } } } } } });
    const candidateIds = [...new Set(links.flatMap(({ guardian }) => guardian.portalAccounts.map(({ platformUserId }) => platformUserId)))];
    if (!candidateIds.length) return [];
    const memberships = await this.platform.schoolMembership.findMany({ where: { schoolId, platformUserId: { in: candidateIds }, status: 'ACTIVE', role: { code: 'PARENT' }, platformUser: { isActive: true } }, select: { platformUserId: true } });
    return [...new Set(memberships.map(({ platformUserId }) => platformUserId))];
  }

  private async adminRecipients(schoolId: string) {
    const memberships = await this.platform.schoolMembership.findMany({ where: { schoolId, status: 'ACTIVE', role: { code: 'SCHOOL_ADMIN' }, platformUser: { isActive: true } }, select: { platformUserId: true } });
    return [...new Set(memberships.map(({ platformUserId }) => platformUserId))];
  }

  private insertNotifications(client: Pick<Prisma.TransactionClient, 'schoolNotification'>, notifications: NotificationInput[]) {
    const unique = new Map<string, NotificationInput>();
    for (const notification of notifications) unique.set(`${notification.userId}:${notification.dedupeKey}`, notification);
    if (!unique.size) return Promise.resolve({ count: 0 });
    return client.schoolNotification.createMany({ data: [...unique.values()], skipDuplicates: true });
  }

  private preview(value: string): string {
    const compact = value.replace(/\s+/g, ' ').trim();
    return compact.length <= 440 ? compact : `${compact.slice(0, 437)}...`;
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must use YYYY-MM-DD format.` });
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must be a real calendar date.` });
    return result;
  }

  private todayDate(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  private dateDaysAgo(days: number): Date {
    const date = this.todayDate();
    date.setUTCDate(date.getUTCDate() - days);
    return date;
  }
}
