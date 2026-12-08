import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateAnnouncementDto } from './dto/create-announcement.dto.js';
import { CreateCalendarEventDto } from './dto/create-calendar-event.dto.js';
import { CreateMessageThreadDto } from './dto/create-message-thread.dto.js';
import { CreateThreadMessageDto } from './dto/create-thread-message.dto.js';
import { UpdateThreadStatusDto } from './dto/update-thread-status.dto.js';
import { CommunicationsService } from './communications.service.js';

@ApiTags('School communications')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('communications')
@Controller('school/communications')
export class CommunicationsController {
  constructor(private readonly communications: CommunicationsService) {}

  @Get('portal')
  @RequirePermissions('school:communications:read')
  @ApiOperation({ summary: 'Get parent announcements, events, messages and notifications' })
  parentPortal(@Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.communications.parentPortal(request.schoolUser.schoolId, request.schoolUser.id);
  }

  @Post('portal/threads')
  @RequirePermissions('school:communications:message')
  @ApiOperation({ summary: 'Start a message thread with the school' })
  createParentThread(@Body() input: CreateMessageThreadDto, @Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.communications.createParentThread(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('portal/threads/:threadId/messages')
  @RequirePermissions('school:communications:read')
  @ApiOperation({ summary: 'Read messages in a linked family thread' })
  parentThreadMessages(@Param('threadId', new ParseUUIDPipe()) threadId: string, @Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.communications.threadMessages(request.schoolUser.schoolId, request.schoolUser.id, threadId, false);
  }

  @Post('portal/threads/:threadId/messages')
  @RequirePermissions('school:communications:message')
  @ApiOperation({ summary: 'Reply to a school message thread' })
  parentReply(@Param('threadId', new ParseUUIDPipe()) threadId: string, @Body() input: CreateThreadMessageDto, @Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.communications.sendThreadMessage(request.schoolUser.schoolId, request.schoolUser.id, threadId, input, false);
  }

  @Get('notifications')
  @RequirePermissions('school:communications:read')
  @ApiOperation({ summary: 'List notifications for the authenticated school account' })
  notifications(@Req() request: AuthenticatedSchoolRequest) {
    return this.communications.notifications(request.schoolUser.schoolId, request.schoolUser.id);
  }

  @Patch('notifications/read-all')
  @RequirePermissions('school:communications:read')
  @ApiOperation({ summary: 'Mark current user notifications as read' })
  markAllRead(@Req() request: AuthenticatedSchoolRequest) {
    return this.communications.markNotificationRead(request.schoolUser.schoolId, request.schoolUser.id);
  }

  @Patch('notifications/:notificationId/read')
  @RequirePermissions('school:communications:read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  markNotificationRead(@Param('notificationId', new ParseUUIDPipe()) notificationId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.markNotificationRead(request.schoolUser.schoolId, request.schoolUser.id, notificationId);
  }

  @Get('admin')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Get school announcements, calendar and parent message inbox' })
  adminOverview(@Req() request: AuthenticatedSchoolRequest) {
    return this.communications.adminOverview(request.schoolUser.schoolId);
  }

  @Post('admin/announcements')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Create a school or section announcement draft' })
  createAnnouncement(@Body() input: CreateAnnouncementDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.createAnnouncement(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/announcements/:announcementId/publish')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Publish an announcement to eligible parent accounts' })
  publishAnnouncement(@Param('announcementId', new ParseUUIDPipe()) announcementId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.publishAnnouncement(request.schoolUser.schoolId, request.schoolUser.id, announcementId);
  }

  @Post('admin/announcements/:announcementId/archive')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Archive a school announcement' })
  archiveAnnouncement(@Param('announcementId', new ParseUUIDPipe()) announcementId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.archiveAnnouncement(request.schoolUser.schoolId, request.schoolUser.id, announcementId);
  }

  @Post('admin/calendar')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Create a school or section calendar event' })
  createCalendarEvent(@Body() input: CreateCalendarEventDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.createCalendarEvent(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/calendar/:eventId/cancel')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Cancel a school calendar event' })
  cancelCalendarEvent(@Param('eventId', new ParseUUIDPipe()) eventId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.cancelCalendarEvent(request.schoolUser.schoolId, request.schoolUser.id, eventId);
  }

  @Get('admin/threads')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'List parent-school message threads' })
  adminThreads(@Req() request: AuthenticatedSchoolRequest) {
    return this.communications.adminThreads(request.schoolUser.schoolId);
  }

  @Get('admin/threads/:threadId/messages')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Read messages in a parent-school thread' })
  adminThreadMessages(@Param('threadId', new ParseUUIDPipe()) threadId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.threadMessages(request.schoolUser.schoolId, request.schoolUser.id, threadId, true);
  }

  @Post('admin/threads/:threadId/messages')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Reply to a parent-school message thread' })
  adminReply(@Param('threadId', new ParseUUIDPipe()) threadId: string, @Body() input: CreateThreadMessageDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.sendThreadMessage(request.schoolUser.schoolId, request.schoolUser.id, threadId, input, true);
  }

  @Patch('admin/threads/:threadId/status')
  @RequirePermissions('school:communications:manage')
  @ApiOperation({ summary: 'Open or close a parent-school message thread' })
  setThreadStatus(@Param('threadId', new ParseUUIDPipe()) threadId: string, @Body() input: UpdateThreadStatusDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.communications.setThreadStatus(request.schoolUser.schoolId, request.schoolUser.id, threadId, input);
  }

  private assertParent(request: AuthenticatedSchoolRequest): void {
    if (request.schoolUser.role !== 'PARENT') throw new ForbiddenException({ code: 'PARENT_ROLE_REQUIRED', message: 'This communication route is available to Parent school accounts.' });
  }
}
