import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { CreateTransportAllocationDto } from './dto/create-transport-allocation.dto.js';
import { CreateTransportDriverDto } from './dto/create-transport-driver.dto.js';
import { checkModule } from '../navigation/access.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { road } from './road.js';
import {
  PreviewRouteDto,
  CreateTransportRouteDto,
} from './dto/create-transport-route.dto.js';
import { CreateTransportVehicleDto } from './dto/create-transport-vehicle.dto.js';
import {
  UpdateTransportDriverStatusDto,
  UpdateTransportRouteStatusDto,
  UpdateTransportVehicleStatusDto,
} from './dto/update-transport-status.dto.js';
import { TransportService } from './transport.service.js';

@ApiTags('School transport')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('transport')
@Controller('school/transport')
export class TransportController {
  constructor(
    private readonly transport: TransportService,
    private platform: PlatformPrismaService,
  ) {}

  @ApiOperation({summary:'Compute road distance, duration and encoded path in submitted order unless optimization is explicitly requested'})
  @Post('route-preview')
  @RequirePermissions('school:transport:manage')
  async preview(
    @Req() r: AuthenticatedSchoolRequest,
    @Body() b: PreviewRouteDto,
  ) {
    await checkModule(this.platform, r.schoolUser.schoolId, 'transport-road');
    if (b.optimize)
      await checkModule(
        this.platform,
        r.schoolUser.schoolId,
        'transport-optimize',
      );
    return road(b.stops, b.optimize);
  }
  @Get('portal')
  @RequirePermissions('school:transport:read')
  @ApiOperation({
    summary: 'List current transport arrangements for linked children',
  })
  parentPortal(@Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.transport.parentAllocations(
      request.schoolUser.schoolId,
      request.schoolUser.id,
    );
  }

  @Get('admin')
  @RequirePermissions('school:transport:manage')
  @ApiOperation({
    summary: 'Get transport resources, routes, students, and allocations',
  })
  adminOverview(@Req() request: AuthenticatedSchoolRequest) {
    return this.transport.adminOverview(request.schoolUser.schoolId);
  }

  @Post('admin/vehicles')
  @RequirePermissions('school:transport:manage')
  createVehicle(
    @Body() input: CreateTransportVehicleDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.createVehicle(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      input,
    );
  }

  @Patch('admin/vehicles/:vehicleId/status')
  @RequirePermissions('school:transport:manage')
  setVehicleStatus(
    @Param('vehicleId', new ParseUUIDPipe()) vehicleId: string,
    @Body() input: UpdateTransportVehicleStatusDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.setVehicleStatus(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      vehicleId,
      input,
    );
  }

  @Post('admin/drivers')
  @RequirePermissions('school:transport:manage')
  createDriver(
    @Body() input: CreateTransportDriverDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.createDriver(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      input,
    );
  }

  @Patch('admin/drivers/:driverId/status')
  @RequirePermissions('school:transport:manage')
  setDriverStatus(
    @Param('driverId', new ParseUUIDPipe()) driverId: string,
    @Body() input: UpdateTransportDriverStatusDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.setDriverStatus(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      driverId,
      input,
    );
  }

  @Post('admin/routes')
  @RequirePermissions('school:transport:manage')
  async createRoute(
    @Body() input: CreateTransportRouteDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    if (input.approveRoad)
      await checkModule(
        this.platform,
        request.schoolUser.schoolId,
        'transport-road',
      );
    return this.transport.createRoute(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      input,
    );
  }

  @Patch('admin/routes/:routeId/status')
  @RequirePermissions('school:transport:manage')
  setRouteStatus(
    @Param('routeId', new ParseUUIDPipe()) routeId: string,
    @Body() input: UpdateTransportRouteStatusDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.setRouteStatus(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      routeId,
      input,
    );
  }

  @Post('admin/allocations')
  @RequirePermissions('school:transport:manage')
  allocateStudent(
    @Body() input: CreateTransportAllocationDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.allocateStudent(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      input,
      request.schoolUser.permissions.includes('school:fees:manage'),
    );
  }

  @Post('admin/allocations/:allocationId/end')
  @RequirePermissions('school:transport:manage')
  endAllocation(
    @Param('allocationId', new ParseUUIDPipe()) allocationId: string,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.transport.endAllocation(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      allocationId,
    );
  }

  private assertParent(request: AuthenticatedSchoolRequest): void {
    if (request.schoolUser.role !== 'PARENT')
      throw new ForbiddenException({
        code: 'PARENT_ROLE_REQUIRED',
        message: 'This transport route is available to Parent school accounts.',
      });
  }
}
