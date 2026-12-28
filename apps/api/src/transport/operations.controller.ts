import { effectiveModules, checkModule } from '../navigation/access.js';
import { randomUUID } from 'node:crypto';
import {rideFees,lock,json} from '../fees/ledger.js'
import {currentDate} from '../fees/fee-math.js'
import {EndRide} from './dto/workspace.dto.js'
import { reverseAddress } from './reverse-address.js';
import { road } from './road.js';
import {
  BusInput,
  EmployeeDriver,
  LoopInput,
  Campus,
  MapCoordinates,
  AllocationBatch,
} from './dto/workspace.dto.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TrackingService, metres } from './tracking.service.js';
import { PositionInput } from './operations.dto.js';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Header,
  StreamableFile,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiConflictResponse,
  ApiBadRequestResponse,
  ApiConsumes,
} from '@nestjs/swagger';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest as Request,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { Prisma } from '@smart-school/database-clients/school';
import {
  documentFormat,
  documentLimit,
  type DocumentUpload,
} from '../students/student-documents.service.js';
import {
  Assignment,
  Decision,
  DriverInput,
  FleetInput,
  PlanInput,
  RequestInput,
  StopInput,
  TripInput,
  VehicleInput,
} from './operations.dto.js';
type Tx = Prisma.TransactionClient;
const today = () =>
  new Date(
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(
      new Date(),
    ),
  );
const live = ['STARTED', 'DELAYED', 'INTERRUPTED'];
const names = { id: true, firstName: true, lastName: true };
function simulationEnabled() {
  return !(
    process.env.NODE_ENV !== 'development' ||
    process.env.TRANSPORT_SIMULATION !== 'true' ||
    !['localhost', '127.0.0.1'].includes(
      new URL(process.env.PLATFORM_DATABASE_URL || 'https://invalid').hostname,
    )
  );
}
async function occupied(tx: Tx, routeId: string, academicYearId: string) {
  return (
    (await tx.staffRide.count({
      where: { routeId, yearId: academicYearId, endDate: null },
    })) +
    (await tx.studentTransportAllocation.count({
      where: { routeId, academicYearId, status: 'ACTIVE',OR:[{endDate:null},{endDate:{gte:today()}}] },
    }))
  );
}
async function validateDriver(
  tx: Tx,
  id: string,
  busId?: string,
  routeId?: string,
) {
  const d = await tx.transportDriver.findUniqueOrThrow({
    where: { id },
    include: { route: true, bus: true },
  });
  check(d.status === 'ACTIVE' && d.licenseExpiresOn >= today(), 'expired');
  check(
    (!d.bus || busId === d.bus.id) && (!d.route || routeId === d.route.id),
    'inUse',
  );
}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ConflictException(message);
}
async function available(tx: Tx, id: string, day: Date) {
  const staff = await tx.staffMember.findFirst({
    where: {
      id,
      status: 'ACTIVE',
      leaveRequests: {
        none: {
          fromDate: { lte: day },
          toDate: { gte: day },
          status: 'APPROVED',
        },
      },
    },
  });
  check(staff, 'Employee unavailable or on leave');
  return staff;
}
async function resources(
  tx: Tx,
  day: Date,
  vehicleId: string,
  driverId: string,
  conductorId: string | null,
) {
  const v = await tx.transportVehicle.findUnique({ where: { id: vehicleId } });
  check(
    v?.status === 'ACTIVE' &&
      [v.insuranceExpiry, v.permitExpiry, v.fitnessExpiry].every(
        (x) => !x || x >= day,
      ),
    'Vehicle unavailable or documents expired',
  );
  const d = await tx.transportDriver.findUnique({ where: { id: driverId } });
  check(
    d?.status === 'ACTIVE' && d.licenseExpiresOn >= day,
    'Driver unavailable or licence expired',
  );
  if (d.staffId) await available(tx, d.staffId, day);
  if (conductorId) {
    check(conductorId !== d.staffId, 'Driver cannot serve as conductor');
    await available(tx, conductorId, day);
  }
  check(
    !(await tx.fleetRecord.count({
      where: {
        vehicleId,
        kind: 'MAINTENANCE',
        status: 'OPEN',
        day: { lte: day },
      },
    })),
    'Vehicle under maintenance',
  );
  return v;
}
async function children(tx: Tx, platformUserId: string) {
  const guardians = await tx.portalGuardianAccount.findMany({
    where: { platformUserId },
  });
  return (
    await tx.studentGuardian.findMany({
      where: {
        guardianId: { in: guardians.map((g) => g.guardianId) },
        student: { status: 'ACTIVE' },
      },
    })
  ).map((x) => x.studentId);
}
async function crew(
  tx: Tx,
  r: Request,
  id: string,
  role: 'DRIVER' | 'HELPER',
  allowAdmin = true,
) {
  const u = r.schoolUser;
  if (allowAdmin && u.permissions.includes('school:transport:manage')) return;
  if (u.role !== role) throw new ForbiddenException();
  const staff = { transportUserId: u.id, status: 'ACTIVE' as const };
  if (
    !(await tx.transportTrip.count({
      where: {
        id,
        day: today(),
        ...(role === 'DRIVER'
          ? { driver: { staff, status: 'ACTIVE' } }
          : { conductor: staff }),
      },
    }))
  )
    throw new ForbiddenException();
}
async function authorizedTrips(tx: Tx, r: Request) {
  const user = r.schoolUser;
  if (user.permissions.includes('school:transport:manage')) return ['fleet'];
  if (
    user.role !== 'PARENT' ||
    !user.permissions.includes('school:transport:read')
  )
    throw new ForbiddenException();
  const linked = await children(tx, user.id);
  return (
    await tx.transportTrip.findMany({
      where: {
        day: today(),
        status: { in: live },
        startedAt: { not: null },
        riders: {
          some: {
            studentId: { in: linked },
            status: { in: ['SCHEDULED', 'BOARDED', 'PENDING'] },
          },
        },
      },
      select: { id: true },
    })
  ).map((x) => x.id);
}
async function arrival(
  tx: Tx,
  id: string,
  fix: { lat: number; lng: number; simulated: boolean },
) {
  const riders = await tx.tripRider.findMany({
    where: {
      tripId: id,
      studentId: { not: null },
      status: { in: ['SCHEDULED', 'BOARDED'] },
    },
    select: { studentId: true, sequence: true },
  });
  const stops = await tx.transportStop.findMany({
    where: { route: { trips: { some: { id } } } },
  });
  const near = riders.flatMap((r) =>
    r.studentId &&
    stops.some(
      (s) =>
        s.sequence === r.sequence &&
        s.lat != null &&
        s.lng != null &&
        metres({ lat: s.lat, lng: s.lng }, fix) <= 300,
    )
      ? [r.studentId]
      : [],
  );
  if (!near.length) return;
  const guardians = await tx.studentGuardian.findMany({
    where: { studentId: { in: near } },
  });
  const accounts = await tx.portalGuardianAccount.findMany({
    where: { guardianId: { in: guardians.map((g) => g.guardianId) } },
  });
  await tx.schoolNotification.createMany({
    data: accounts.map((a) => ({
      userId: a.platformUserId,
      dedupeKey: 'approach-' + id + '-' + a.guardianId,
      kind: 'TRANSPORT',
      title: fix.simulated ? 'Demo bus nearby' : 'Bus nearby',
      titleHi: fix.simulated ? 'डेमो बस पास है' : 'बस पास है',
      body: 'Within 300 m of the stop',
      bodyHi: 'पड़ाव से 300 मीटर के अंदर',
      target: '/parent',
    })),
    skipDuplicates: true,
  });
}
@ApiTags('Transport operations')
@ApiBearerAuth()
@ApiConflictResponse({
  description: 'Conflict with capacity, availability or current status',
})
@ApiBadRequestResponse({ description: 'Invalid date, quantity or command' })
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('transport')
@RequirePermissions('school:transport:manage')
@Controller('school/transport')
export class OperationsController {
  constructor(
    private db: TenantDatabaseClientManager,
    private stream: TrackingService,
    private platform: PlatformPrismaService,
  ) {}
  private run<T>(
    req: Request,
    action: string,
    fn: (tx: Tx, actor: string) => Promise<T>,
  ) {
    const { schoolId, id } = req.schoolUser;
    return this.db.withSchoolClient(schoolId, (c) =>
      c.$transaction(
        async (tx) => {
          if (action)
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('transport-operations'))`;
          const value = await fn(tx, id);
          if (action)
            await tx.schoolAuditLog.create({
              data: {
                actorUserId: id,
                action: 'transport.' + action,
                entityType: 'Transport',
                entityId: req.params?.['id']?.toString() || id,
                metadata: { action },
              },
            });
          return value;
        },
        { timeout: 120000 },
      ),
    );
  }
  @Post('trips/:id/sos')
  @RequirePermissions()
  async sos(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    const role = r.schoolUser.role;
    if (role !== 'DRIVER' && role !== 'HELPER') throw new ForbiddenException();
    const recipients = await this.platform.schoolMembership.findMany({
      where: {
        schoolId: r.schoolUser.schoolId,
        status: 'ACTIVE',
        role: { code: 'SCHOOL_ADMIN' },
        platformUser: { isActive: true },
      },
      select: { platformUserId: true },
    });
    check(recipients.length, 'No active school administrators');
    return this.run(r, 'sos', async (tx) => {
      await crew(tx, r, id, role, false);
      const trip = await tx.transportTrip.findFirst({
        where: { id, startedAt: { not: null }, status: { in: live } },
        include: { vehicle: true },
      });
      check(trip, 'Trip inactive');
      const plate = trip.vehicle.registrationNumber;
      return tx.schoolNotification.createMany({
        data: recipients.map((u) => ({
          userId: u.platformUserId,
          dedupeKey: 'sos-' + id + '-' + Math.floor(Date.now() / 60000),
          kind: 'TRANSPORT',
          title: 'Bus emergency',
          titleHi: 'बस आपातकाल',
          body: plate + ' · ' + role,
          bodyHi: plate + ' · ' + role,
          target: '/school/transport/tracking',
        })),
        skipDuplicates: true,
      });
    });
  }
  @Get('crew')
  @RequirePermissions()
  crewList(@Req() r: Request) {
    return this.run(r, '', (tx) => {
      const u = r.schoolUser;
      if (!['DRIVER', 'HELPER'].includes(u.role))
        throw new ForbiddenException();
      const staff = { transportUserId: u.id, status: 'ACTIVE' as const };
      return tx.transportTrip.findMany({
        where: {
          day: today(),
          ...(u.role === 'DRIVER'
            ? { driver: { staff, status: 'ACTIVE' } }
            : { conductor: staff }),
        },
        orderBy: { start: 'asc' },
        select: {
          id: true,
          start: true,
          end: true,
          status: true,
          direction: true,
          startedAt: true,
          vehicle: { select: { registrationNumber: true } },
          route: {
            select: {
              name: true,
              stops: {
                orderBy: { sequence: 'asc' },
                select: { name: true, scheduledTime: true, dropTime: true },
              },
            },
          },
        },
      });
    });
  }
  private async requireFeed(r: Request) {
    const enabled = await effectiveModules(
      this.platform,
      r.schoolUser.schoolId,
    );
    if (
      !enabled.includes('transport-gps') ||
      (r.schoolUser.role === 'PARENT' && !enabled.includes('transport-parent'))
    )
      throw new ForbiddenException();
  }
  @Post('stream-ticket')
  @RequirePermissions()
  async ticket(@Req() r: Request) {
    await this.requireFeed(r);
    return this.run(r, '', (tx) => authorizedTrips(tx, r)).then((ids) =>
      this.stream.issue(r.schoolUser.schoolId, ids),
    );
  }
  @Get('live')
  @RequirePermissions()
  async feed(@Req() r: Request) {
    await this.requireFeed(r);
    return this.run(r, '', async (tx) => {
      const allowed = await authorizedTrips(tx, r),
        admin = allowed[0] === 'fleet';
      const linked = admin ? [] : await children(tx, r.schoolUser.id);
      const rows = await tx.transportTrip.findMany({
        where: {
          day: today(),
          startedAt: { not: null },
          status: { in: live },
          ...(admin ? {} : { id: { in: allowed } }),
        },
        include: {
          vehicle: true,
          fixes: { take: 1, orderBy: { createdAt: 'desc' } },
          route: { include: { stops: true } },
          riders: { where: { studentId: { in: linked } } },
        },
      });
      return rows.flatMap((t) => {
        const fix = t.fixes[0] ?? null;
        return (
          admin
            ? [null]
            : t.riders.filter((x) =>
                ['SCHEDULED', 'BOARDED', 'PENDING'].includes(x.status),
              )
        ).map((p) => {
          const s = t.route.stops.find((x) => x.sequence === p?.sequence);
          const distance =
            fix && s?.lat != null && s.lng != null
              ? metres({ lat: s.lat, lng: s.lng }, fix)
              : null;
          return {
            id: t.id,
            studentId: p?.studentId,
            vehicle: t.vehicle.registrationNumber,
            direction: t.direction,
            status: t.status,
            attendance: p?.status,
            fix,
            distance,
          };
        });
      });
    });
  }
  @Get('trips/:id/history')
  async history(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    await checkModule(this.platform, r.schoolUser.schoolId, 'transport-replay');
    return this.run(r, '', (tx) =>
      tx.tripFix.findMany({
        where: { tripId: id },
        orderBy: { createdAt: 'asc' },
        take: 5000,
      }),
    );
  }
  @Post('trips/:id/location')
  @RequirePermissions()
  async position(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: PositionInput,
  ) {
    await this.requireFeed(r);
    const alerts = (
      await effectiveModules(this.platform, r.schoolUser.schoolId)
    ).includes('transport-alerts');
    return this.run(r, 'position', async (tx) => {
      await crew(tx, r, id, 'DRIVER', false);
      const trip = await tx.transportTrip.findUniqueOrThrow({
        where: { id },
        include: { fixes: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      const time = new Date(b.measuredAt),
        age = Date.now() - time.getTime();
      check(
        trip.startedAt &&
          live.includes(trip.status) &&
          time >= trip.startedAt &&
          age >= -5000 &&
          age <= 120000,
        'Invalid trip or timestamp',
      );
      const prev = trip.fixes[0];
      if (prev?.measuredAt) {
        const delta = (+time - +prev.measuredAt) / 1000;
        check(
          delta >= 2 &&
            metres(prev, b) <= delta * 42 + (prev.accuracy ?? 0) + b.accuracy,
          'Stale or implausible reading',
        );
      }
      const fix = await tx.tripFix.create({
        data: {
          lat: b.lat,
          lng: b.lng,
          speed: b.speed,
          heading: b.heading,
          accuracy: b.accuracy,
          tripId: id,
          measuredAt: time,
          simulated: simulationEnabled(),
        },
      });
      if (alerts) await arrival(tx, id, fix);
      return fix;
    }).then((fix) => {
      this.stream.changed(r.schoolUser.schoolId, id, fix);
      return fix;
    });
  }
  @Get('map-config')
  @ApiOperation({ summary: 'Transport map browser settings. Server credentials stay private.' })
  @ApiOkResponse({ schema: { type: 'object', properties: {
    key: { type: 'string' }, mapId: { type: 'string' }, roads: { type: 'boolean' }, geocoding: { type: 'boolean' },
  } } })
  mapConfig() {
    return {
      key: process.env.GOOGLE_MAPS_BROWSER_API_KEY || '',
      mapId: process.env.GOOGLE_MAPS_MAP_ID || '',
      roads: !!(process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_ROUTES_SERVER_KEY),
      geocoding: !!process.env.GOOGLE_GEOCODING_API_KEY,
    };
  }

  @Post('reverse-geocode')
  @ApiOperation({ summary: 'Find an optional address, name and place ID for a map pin (en or hi)' })
  async reverse(@Body() point: MapCoordinates) {
    return reverseAddress(point);
  }

  @ApiOperation({ summary: 'Confirm school location once for all transport routes' })
  @Post('campus')
  campus(@Req() r: Request, @Body() b: Campus) {
    return this.run(r, 'campus', async (tx) => {
      const result = await tx.schoolDatabaseMetadata.updateMany({
        where: {
          schoolId: r.schoolUser.schoolId,
          campusLat: null,
          campusLng: null,
        },
        data: { campusLat: b.lat, campusLng: b.lng, campusAddress: b.address, campusPlaceId: b.placeId },
      });
      check(result.count === 1, 'campus');
      return result;
    });
  }
  @Post('buses')
  bus(@Req() r: Request, @Body() b: BusInput) {
    return this.run(r, 'bus.save', async (tx) => {
      const old = b.id
        ? await tx.transportVehicle.findUniqueOrThrow({
            where: { id: b.id },
            include: { route: true },
          })
        : null;
      const busNumber = b.busNumber.trim().toUpperCase(),
        registrationNumber = b.registrationNumber.trim().toUpperCase();
      check(registrationNumber.length >= 4, 'registration');
      check(
        !(await tx.transportVehicle.count({
          where: {
            id: b.id ? { not: b.id } : undefined,
            OR: [{ busNumber }, { registrationNumber }],
          },
        })),
        'duplicateBus',
      );
      const route = b.routeId
        ? await tx.transportRoute.findUniqueOrThrow({
            where: { id: b.routeId },
          })
        : null;
      check(!old?.route || route?.id === old.route.id, 'linkedRoute');
      if (route) {
        const rid = route.id;
        const years = await tx.academicYear.findMany({ select: { id: true } });
        for (const year of years) {
          const count = await occupied(tx, rid, year.id);
          check(count <= b.capacity, 'capacity');
          if (count)
            check(b.active && old?.id === route.vehicleId, 'allocated');
        }
        check(b.driverId, 'needDriver');
        if (route.vehicleId !== old?.id) {
          check(
            !(await tx.transportTrip.count({
              where: {
                routeId: rid,
                status: { notIn: ['COMPLETED', 'CANCELLED'] },
              },
            })),
            'inUse',
          );
        }
      }
      if (b.driverId) await validateDriver(tx, b.driverId, b.id, route?.id);
      const data = {
        busNumber,
        registrationNumber,
        assignedDriverId: b.driverId ?? null,
        vehicleType: b.vehicleType,
        capacity: b.capacity,
        photo: b.photo,
        remarks: b.remarks,
        status: b.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
      };
      const bus = old
        ? await tx.transportVehicle.update({ where: { id: old.id }, data })
        : await tx.transportVehicle.create({ data });
      if (route)
        await tx.transportRoute.update({
          where: { id: route.id },
          data: { vehicleId: bus.id, driverId: b.driverId },
        });
      return { id: bus.id };
    });
  }
  @Post('driver-profile')
  profile(@Req() r: Request, @Body() b: EmployeeDriver) {
    return this.run(r, 'driver.save', async (tx) => {
      const old = b.id
        ? await tx.transportDriver.findUniqueOrThrow({
            where: { id: b.id },
            include: { route: true, bus: true },
          })
        : null;
      const licenseNumber = b.licenseNumber.trim().toUpperCase(),
        licenseExpiresOn = new Date(b.licenseExpiresOn);
      check(
        !(await tx.transportDriver.count({
          where: {
            id: b.id ? { not: b.id } : undefined,
            OR: [{ phone: b.phone }, { licenseNumber }],
          },
        })),
        'duplicateDriver',
      );
      if (old?.route)
        check(b.active && b.busId === old.route.vehicleId, 'linkedRoute');
      if (b.busId) {
        check(b.active && licenseExpiresOn >= today(), 'expired');
        const bus = await tx.transportVehicle.findUniqueOrThrow({
          where: { id: b.busId },
        });
        check(
          bus.status === 'ACTIVE' &&
            (!bus.assignedDriverId || bus.assignedDriverId === b.id),
          'inUse',
        );
      }
      const staffId = old?.staffId ?? b.staffId;
      const [firstName, ...rest] = b.name.trim().split(/\s+/);
      let staff = staffId
        ? await tx.staffMember.findUniqueOrThrow({ where: { id: staffId } })
        : null;
      if (staff)
        check(
          staff.status === 'ACTIVE' &&
            staff.phone === b.phone &&
            !(await tx.transportDriver.count({
              where: {
                staffId: staff.id,
                id: b.id ? { not: b.id } : undefined,
              },
            })),
          'employee',
        );
      else if (!old) {
        check(
          !(await tx.staffMember.count({ where: { phone: b.phone } })),
          'employee',
        );
        staff = await tx.staffMember.create({
          data: {
            firstName,
            lastName: rest.join(' '),
            phone: b.phone,
            designation: 'Driver',
            employeeNumber: 'DRV-' + randomUUID().slice(0, 10),
            type: 'NON_TEACHING',
            dateOfJoining: today(),
          },
        });
      }
      const data = {
        staffId: staff?.id,
        employeeNumber: staff?.employeeNumber ?? old?.employeeNumber ?? '',
        firstName: staff?.firstName ?? firstName,
        lastName: staff?.lastName ?? rest.join(' '),
        phone: b.phone,
        licenseNumber,
        licenseExpiresOn,
        address: b.address,
        emergency: b.emergency ?? null,
        photo: b.photo,
        status: b.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
      };
      const driver = old
        ? await tx.transportDriver.update({ where: { id: old.id }, data })
        : await tx.transportDriver.create({ data });
      if (old?.bus && old.bus.id !== b.busId)
        await tx.transportVehicle.update({
          where: { id: old.bus.id },
          data: { assignedDriverId: null },
        });
      if (b.busId)
        await tx.transportVehicle.update({
          where: { id: b.busId },
          data: { assignedDriverId: driver.id },
        });
      return { id: driver.id };
    });
  }
  @ApiOperation({ summary: 'Save ordered pickup points, monthly fares and fixed school endpoints' })
  @Post('routes/save')
  async loop(@Req() r: Request, @Body() b: LoopInput) {
    const campus = await this.run(r, '', (tx) =>
      tx.schoolDatabaseMetadata.findUniqueOrThrow({
        where: { schoolId: r.schoolUser.schoolId },
      }),
    );
    check(campus.campusLat != null && campus.campusLng != null, 'campus');
    const end = {
      lat: campus.campusLat,
      lng: campus.campusLng,
      name: 'School',
      scheduledTime: '',
    };
    let path: Awaited<ReturnType<typeof road>> | undefined;
    if (process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_ROUTES_SERVER_KEY) {
      await checkModule(this.platform, r.schoolUser.schoolId, 'transport-road');
      path = await road([end, ...b.stops, end]);
    } else check(process.env.NODE_ENV === 'development', 'maps');
    return this.run(r, 'route.save', async (tx) => {
      const bus = await tx.transportVehicle.findUniqueOrThrow({
        where: { id: b.busId },
        include: { route: true },
      });
      check(bus.status === 'ACTIVE' && bus.assignedDriverId, 'needDriver');
      check(!bus.route || bus.route.id === b.id, 'inUse');
      await validateDriver(tx, bus.assignedDriverId, bus.id, b.id);
      const old = b.id
        ? await tx.transportRoute.findUniqueOrThrow({
            where: { id: b.id },
            include: { stops: true },
          })
        : null;
      if (old && (!b.active || old.vehicleId !== bus.id)) {
        check(
          !(await tx.studentTransportAllocation.count({
            where: { routeId: old.id, status: 'ACTIVE' },
          })) &&
            !(await tx.staffRide.count({
              where: { routeId: old.id, endDate: null },
            })),
          'allocated',
        );
      }
      if (old)
        check(
          !(await tx.transportTrip.count({
            where: {
              routeId: old.id,
              status: { notIn: ['CANCELLED', 'COMPLETED'] },
            },
          })),
          'inUse',
        );
      let archiveIndex = Math.min(
        0,
        ...(old?.stops.map((s) => s.sequence) ?? []),
      );
      const ids = b.stops.flatMap((s) => (s.id ? [s.id] : []));
      check(
        new Set(ids).size === ids.length &&
          ids.every((id) => old?.stops.some((s) => s.id === id && !s.archived)),
        'invalidStop',
      );
      check(!b.stops.some((s) => s.name.trim() === 'School'), 'invalidStop');
      check(
        new Set(b.stops.map((s) => s.lat + ',' + s.lng)).size ===
          b.stops.length &&
          !b.stops.some(
            (s) => s.lat === campus.campusLat && s.lng === campus.campusLng,
          ),
        'duplicateStop',
      );
      check(
        new Set(b.stops.map((s) => s.name.trim().toLowerCase())).size ===
          b.stops.length,
        'duplicateStop',
      );
      const pricesChanged=b.monthlyFee!==undefined && (b.monthlyFee!==(old?.monthlyFee??0)||b.stops.some(s=>(s.monthlyFee??null)!==(old?.stops.find(p=>p.id===s.id)?.monthlyFee??null)))
 if(pricesChanged)check(!!b.effective&&r.schoolUser.permissions.includes('school:fees:manage'),'fees')
 const data = {
 monthlyFee:b.monthlyFee,
 name:b.name.trim(),
 driverId:bus.assignedDriverId,
        vehicleId: bus.id,
        status: b.active ? ('ACTIVE' as const) : ('INACTIVE' as const),
        distanceKm: path?.distanceKm ?? null,
        minutes: path?.minutes ?? null,
        approvedPath: process.env.GOOGLE_ROUTES_STORE_GEOMETRY === 'true' ? path?.approvedPath ?? null : null,
      };
      const route = old
        ? await tx.transportRoute.update({ where: { id: old.id }, data })
        : await tx.transportRoute.create({
            data: {
              ...data,
              code: 'R-' + randomUUID().slice(0, 6).toUpperCase(),
              createdBy: r.schoolUser.id,
            },
          });
      for (const stop of old?.stops ?? []) {
        if (stop.archived) continue;
        if (
          stop.name === 'School' &&
          !!old &&
          !ids.includes(stop.id) &&
          old?.stops.every((x) => x.sequence <= stop.sequence)
        ) {
          await tx.transportStop.update({
            where: { id: stop.id },
            data: { sequence: 10001 + stop.sequence },
          });
          continue;
        }
        const archived = !ids.includes(stop.id);
        if (archived)
          check(
            !(await tx.studentTransportAllocation.count({
              where: {
                status: 'ACTIVE',
                OR: [{ pickupStopId: stop.id }, { dropoffStopId: stop.id }],
              },
            })) &&
              !(await tx.staffRide.count({
                where: { stopId: stop.id, endDate: null },
              })),
            'stopUsed',
          );
        await tx.transportStop.update({
          where: { id: stop.id },
          data: {
            archived,
            sequence: archived ? --archiveIndex : 10000 + stop.sequence,
          },
        });
      }
      for (const [i, s] of b.stops.entries()) {
        const row = {
          name: s.name.trim(), monthlyFee:b.monthlyFee!==undefined?s.monthlyFee??null:undefined,
          scheduledTime: s.scheduledTime,
          dropTime: s.dropTime || null,
          lat: s.lat,
          lng: s.lng,
          address: s.address ?? null,
          placeId: s.placeId ?? null,
          sequence: i + 1,
        };
        if (s.id)
          await tx.transportStop.update({ where: { id: s.id }, data: row });
        else
          await tx.transportStop.create({
            data: { ...row, routeId: route.id },
          });
      }
      // Older routes store the school drop-off as a referenced stop. Keep its identity.
      const terminal = old?.stops.find(
        (s) =>
          s.name === 'School' &&
          !s.archived &&
          !ids.includes(s.id) &&
          old.stops.every((x) => x.sequence <= s.sequence),
      );
      if (terminal)
        await tx.transportStop.update({
          where: { id: terminal.id },
          data: { sequence: b.stops.length + 1 },
        });
if(pricesChanged&&b.effective){
 await lock(tx)
 const points=await tx.transportStop.findMany({where:{routeId:route.id,archived:false}})
 const rates={default:route.monthlyFee,...Object.fromEntries(points.filter(p=>p.monthlyFee!=null).map(p=>[p.id,p.monthlyFee]))}
 if(old&&!(await tx.ridePrice.count({where:{routeId:route.id}})))await tx.ridePrice.create({data:{routeId:route.id,effective:'0001-01',rates:{default:old.monthlyFee,...Object.fromEntries(old.stops.filter(s=>s.monthlyFee!=null).map(s=>[s.id,s.monthlyFee]))}}})
 await tx.ridePrice.create({data:{routeId:route.id,effective:b.effective,rates}})
 const riders=await tx.studentTransportAllocation.findMany({include:{academicYear:true},where:{routeId:route.id,status:'ACTIVE',academicYear:{endDate:{gte:new Date(b.effective+'-01')}}}})
 for(const rider of riders)await rideFees(tx,rider.id,r.schoolUser.id,[b.effective,rider.academicYear.startDate.toISOString().slice(0,7)].sort()[1])
 }
 return {id:route.id}
 })
 }
 @Post('student-allocations/:id/stop')
 endFeeRide(@Req() r:Request,@Param('id',ParseUUIDPipe) id:string,@Body() b:EndRide){
 return this.run(r,'ride.'+b.action,async(tx,actor)=>{
 check(r.schoolUser.permissions.includes('school:fees:manage'),'fees')
 const a=await tx.studentTransportAllocation.findUniqueOrThrow({where:{id}})
 check(a.status==='ACTIVE'&&b.effective>=a.startDate.toISOString().slice(0,7),'inactive')
 const endDate=new Date(b.effective+'-01')
 await rideFees(tx,id,actor,b.effective,true)
 return tx.studentTransportAllocation.update({where:{id},data:{status:b.effective<=currentDate().slice(0,7)?'ENDED':'ACTIVE',endDate:new Date(endDate.getTime()-86400000),feePolicy:{...(a.feePolicy&&typeof a.feePolicy==='object'&&!Array.isArray(a.feePolicy)?a.feePolicy:{}),end:new Date(endDate.getTime()-86400000).toISOString().slice(0,7),action:b.action}}})
 })
 }
 @Post('student-allocations/bulk')
  batch(@Req() r: Request, @Body() b: AllocationBatch) {
    return this.run(r, 'allocation.batch', async (tx, actor) => {
      const { academicYearId, items, routeId } = b;
      const year = await tx.academicYear.findUniqueOrThrow({
        where: { id: academicYearId },
      });
      const route = await tx.transportRoute.findUniqueOrThrow({
        where: { id: routeId },
        include: {
          vehicle: true,
          driver: true,
          stops: { where: { archived: false } },
        },
      });
      check(
        route.vehicleId === b.busId &&
          route.status === 'ACTIVE' &&
          route.vehicle.status === 'ACTIVE',
        'inactive',
      );
      await validateDriver(tx, route.driverId, b.busId, routeId);
      const ids = items.map((x) => x.studentId);
      check(new Set(ids).size === ids.length, 'duplicate');
      await tx.studentTransportAllocation.updateMany({where:{academicYearId,studentId:{in:ids},status:'ACTIVE',endDate:{lt:today()}},data:{status:'ENDED'}})
      const existing = await tx.studentTransportAllocation.findMany({
        where: { academicYearId, studentId: { in: ids } },
      });
      check(
        (await tx.studentEnrollment.count({
          where: {
            academicYearId,
            status: 'ACTIVE',
            studentId: { in: ids },
            student: { status: 'ACTIVE' },
          },
        })) === ids.length,
        'enrollment',
      );
      const startDate = year.startDate > today() ? year.startDate : today();
      check(startDate <= year.endDate, 'year');
      check(route.driver.licenseExpiresOn >= startDate, 'expired');
      let seats = await occupied(tx, routeId, academicYearId);
      for (const item of items) {
        const prev = existing.find((x) => x.studentId === item.studentId);
        const pickup = route.stops.find((s) => s.id === item.pickupStopId);
        check(pickup, 'invalidStop');
        if (prev?.status === 'ACTIVE')
          check(prev.id === item.allocationId, 'duplicate');
        else check(!item.allocationId, 'duplicate');
        if (prev?.status !== 'ACTIVE' || prev.routeId !== routeId) seats++;
        check(seats <= route.vehicle.capacity, 'capacity');
        const start=item.start??startDate.toISOString().slice(0,7)
 check(!item.end||item.end>=start,'year');check(!['DISCOUNT','CUSTOM'].includes(item.mode??'')||item.amount!=null,'fees')
 check(pickup.name!=='School','invalidStop')
 check(r.schoolUser.permissions.includes('school:fees:manage')||(!item.mode&&!item.amount&&!item.start&&!item.end&&!(pickup.monthlyFee??route.monthlyFee)&&!prev),'fees')
 const row = {
 feePolicy:json({start,end:item.end,mode:item.mode,amount:item.amount}),
 studentId: item.studentId,
          academicYearId,
          routeId,
          pickupStopId: pickup.id,
          dropoffStopId: pickup.id,
          status: 'ACTIVE' as const,
          startDate:new Date(start+'-01'),
          endDate:item.end?new Date(Date.UTC(Number(item.end.slice(0,4)),Number(item.end.slice(5)),0)):null,
          createdBy: actor,
        };
        const a = prev
          ? await tx.studentTransportAllocation.update({
              where: { id: prev.id },
              data: row,
            })
          : await tx.studentTransportAllocation.create({ data: row });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId: actor,
            action: 'transport.allocation.save',
            entityType: 'StudentTransportAllocation',
            entityId: a.id,
            metadata: {
              before: prev ? JSON.stringify(prev) : null,
              routeId,
              pickupStopId: pickup.id,
            },
          },
        });
        await rideFees(tx,a.id,actor,start);
      }
      return { count: items.length };
    });
  }
  @Get('students/:id')
  studentTransport(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) studentId: string,
  ) {
    return this.run(r, '', (tx) =>
      tx.studentTransportAllocation.findMany({
        where: { studentId, status: 'ACTIVE' },
        select: {
          id: true,
          academicYear: { select: { name: true } },
          route: {
            select: {
              name: true,
              vehicle: {
                select: { busNumber: true, registrationNumber: true },
              },
              driver: {
                select: { firstName: true, lastName: true, phone: true },
              },
            },
          },
          pickupStop: { select: { name: true, scheduledTime: true } },
          dropoffStop: { select: { name: true, dropTime: true } },
        },
      }),
    );
  }
  @Get('operations')
  async dashboard(@Req() r: Request) {
    const features = await effectiveModules(
      this.platform,
      r.schoolUser.schoolId,
    );
    const gps = features.includes('transport-gps');
    return this.run(r, '', async (tx) => ({
      simulationEnabled: gps && simulationEnabled(),
      replayEnabled: features.includes('transport-replay'),
      staff: await tx.staffMember.findMany({
        select: {
          ...names,
          employeeNumber: true,
          status: true,
          designation: true,
        },
      }),
      rides: await tx.staffRide.findMany({
        include: { staff: { select: names }, stop: true },
      }),
      trips: await tx.transportTrip.findMany({
        orderBy: [{ day: 'desc' }, { start: 'desc' }],
        take: 500,
        include: {
          _count: { select: { riders: true } },
          fixes: gps ? { orderBy: { createdAt: 'desc' }, take: 1 } : false,
        },
      }),
      records: await tx.fleetRecord.findMany({
        omit: { attachment: true },
        orderBy: { day: 'desc' },
      }),
      requests: await tx.rideRequest.findMany({
        include: { student: { select: names } },
        orderBy: { createdAt: 'desc' },
      }),
      invoices: !r.schoolUser.permissions.includes('school:fees:read')
        ? []
        : await tx.feeInvoice.findMany({
            where: { invoiceNumber: { startsWith: 'TR-' } },
            include: {
              payments: {
                select: {
                  amount: true,
                  receivedAt: true,
                  refundedAmount: true,
                },
              },
            },
          }),
    }));
  }
  @Post('vehicles/:id')
  vehicle(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: VehicleInput,
  ) {
    return this.run(r, 'vehicle.edit', async (tx) => {
      await tx.$queryRaw`SELECT id FROM "TransportVehicle" WHERE id=${id}::uuid FOR UPDATE`;
      const route = await tx.transportRoute.findUnique({
        where: { vehicleId: id },
      });
      if (route) {
        await tx.$queryRaw`SELECT id FROM "TransportRoute" WHERE id=${route.id}::uuid FOR UPDATE`;
        const passengers =
          (await tx.studentTransportAllocation.count({
            where: { routeId: route.id, status: 'ACTIVE' },
          })) +
          (await tx.staffRide.count({
            where: { routeId: route.id, endDate: null },
          }));
        check(passengers <= b.capacity, 'Capacity below assigned passengers');
      }
      return tx.transportVehicle.update({
        where: { id },
        data: {
          name: b.name,
          capacity: b.capacity,
          insuranceExpiry: b.insuranceExpiry
            ? new Date(b.insuranceExpiry)
            : undefined,
          permitExpiry: b.permitExpiry ? new Date(b.permitExpiry) : undefined,
          fitnessExpiry: b.fitnessExpiry
            ? new Date(b.fitnessExpiry)
            : undefined,
        },
      });
    });
  }
  @Post('drivers')
  driver(@Req() r: Request, @Body() b: DriverInput) {
    return this.run(r, 'driver.link', async (tx) => {
      const s = await available(tx, b.staffId, today());
      check(
        new Date(b.licenseExpiresOn) >= today() &&
          b.licenseNumber.trim().length >= 5,
        'Invalid licence',
      );
      const licenseNumber = b.licenseNumber.trim().toUpperCase();
      check(
        !(await tx.transportDriver.count({
          where: {
            OR: [
              { phone: s.phone },
              { employeeNumber: s.employeeNumber },
              { licenseNumber },
            ],
          },
        })),
        'Driver already registered',
      );
      return tx.transportDriver.create({
        data: {
          staffId: s.id,
          firstName: s.firstName,
          lastName: s.lastName,
          phone: s.phone,
          employeeNumber: s.employeeNumber,
          licenseNumber,
          licenseExpiresOn: new Date(b.licenseExpiresOn),
        },
      });
    });
  }
  @Post('conductors')
  conductor(@Req() r: Request, @Body() b: Assignment) {
    return this.run(r, 'conductor.assign', async (tx) => {
      await available(tx, b.staffId, today());
      check(
        !(await tx.transportDriver.count({
          where: { staffId: b.staffId, status: 'ACTIVE' },
        })) &&
          !(await tx.transportRoute.count({
            where: { conductorId: b.staffId, id: { not: b.routeId } },
          })),
        'Employee already assigned',
      );
      return tx.transportRoute.update({
        where: { id: b.routeId },
        data: { conductorId: b.staffId },
      });
    });
  }
  @Post('staff-allocations')
  staff(@Req() r: Request, @Body() b: Assignment) {
    return this.run(r, 'staff.assign', async (tx, createdBy) => {
      const { yearId, staffId, routeId, stopId } = b;
      check(yearId && stopId, 'Year and stop required');
      await available(tx, staffId, today());
      await tx.$queryRaw`SELECT id FROM "TransportRoute" WHERE id=${routeId}::uuid FOR UPDATE`;
      const route = await tx.transportRoute.findFirst({
        where: {
          id: routeId,
          status: 'ACTIVE',
          stops: { some: { id: stopId } },
        },
        include: { driver: true },
      });
      check(
        route &&
          route.driver.staffId !== staffId &&
          route.conductorId !== staffId,
        'Invalid assignment',
      );
      const v = await resources(
        tx,
        today(),
        route.vehicleId,
        route.driverId,
        route.conductorId,
      );
      check(
        !(await tx.staffRide.count({
          where: { yearId, staffId, endDate: null },
        })),
        'Already allocated',
      );
      const occupied =
        (await tx.staffRide.count({
          where: { routeId, yearId, endDate: null },
        })) +
        (await tx.studentTransportAllocation.count({
          where: { routeId, academicYearId: yearId, status: 'ACTIVE' },
        }));
      check(occupied < v.capacity, 'No available seats');
      return tx.staffRide.create({
        data: {
          createdBy,
          staffId,
          yearId,
          routeId,
          stopId,
          startDate: today(),
        },
      });
    });
  }
  @Post('staff-allocations/:id/end')
  end(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.run(r, 'staff.end', (tx) =>
      tx.staffRide.updateMany({
        where: { id, endDate: null },
        data: { endDate: today() },
      }),
    );
  }
  @Post('routes/:id/plan')
  plan(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: PlanInput,
  ) {
    return this.run(r, 'route.plan', (tx) =>
      tx.transportRoute.update({
        where: { id },
        data: {
          minutes: b.minutes,
          distanceKm: b.distanceKm,
          monthlyFee: b.monthlyFee,
        },
      }),
    );
  }
  @Post('stops/:id')
  stop(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: StopInput,
  ) {
    return this.run(r, 'stop.edit', async (tx) => {
      const stop = await tx.transportStop.findUniqueOrThrow({ where: { id } });
      const stops = await tx.transportStop.findMany({
        where: { routeId: stop.routeId, id: { not: id } },
      });
      check(
        b.pickup < b.drop &&
          stops.every((s) =>
            s.sequence < stop.sequence
              ? s.scheduledTime < b.pickup &&
                (!s.dropTime || s.dropTime > b.drop)
              : s.scheduledTime > b.pickup &&
                (!s.dropTime || s.dropTime < b.drop),
          ),
        'Check pickup and reverse drop order',
      );
      if (b.lat !== stop.lat || b.lng !== stop.lng)
        await tx.transportRoute.updateMany({
          where: { id: stop.routeId, approvedPath: { not: null } },
          data: { approvedPath: null, distanceKm: null, minutes: null },
        });
      return tx.transportStop.update({
        where: { id },
        data: {
          scheduledTime: b.pickup,
          dropTime: b.drop,
          lat: b.lat,
          lng: b.lng,
          monthlyFee: b.fee,
        },
      });
    });
  }

  @Post('trips')
  trip(@Req() r: Request, @Body() b: TripInput) {
    return this.run(r, 'trip.schedule', async (tx, createdBy) => {
      const day = new Date(b.day);
      check(day >= today() && b.start < b.end, 'Invalid date or time');
      const route = await tx.transportRoute.findFirst({
        where: { id: b.routeId, status: 'ACTIVE' },
      });
      check(route, 'Route unavailable');
      const vehicleId = b.vehicleId || route.vehicleId,
        driverId = b.driverId || route.driverId,
        conductorId = b.conductorId || route.conductorId;
      const vehicle = await resources(
        tx,
        day,
        vehicleId,
        driverId,
        conductorId,
      );
      const crew = [
        { routeId: route.id },
        { vehicleId },
        { driverId },
        ...(conductorId ? [{ conductorId }] : []),
      ];
      check(
        !(await tx.transportTrip.count({
          where: {
            day,
            status: { not: 'CANCELLED' },
            start: { lt: b.end },
            end: { gt: b.start },
            OR: crew,
          },
        })),
        'Overlapping assignment',
      );
      const year = await tx.academicYear.findFirst({
        where: { startDate: { lte: day }, endDate: { gte: day } },
        orderBy: { isCurrent: 'desc' },
      });
      check(year, 'Outside academic year');
      const routeId = route.id;
      const students = await tx.studentTransportAllocation.findMany({
        where: {
          academicYearId: year.id,
          routeId,
          status: 'ACTIVE',
          student: { status: 'ACTIVE' },
          startDate: { lte: day },
          OR: [{ endDate: null }, { endDate: { gte: day } }],
        },
        include: { pickupStop: true, dropoffStop: true },
      });
      const staff = await tx.staffRide.findMany({
        where: {
          routeId,
          yearId: year.id,
          startDate: { lte: day },
          endDate: null,
          staff: { status: 'ACTIVE' },
        },
        include: { stop: true },
      });
      check(students.length + staff.length <= vehicle.capacity, 'Vehicle full');
      const drop = b.direction === 'DROP';
      const riders = [
        ...students.map((s) => {
          const point = drop ? s.dropoffStop : s.pickupStop;
          return {
            studentId: s.studentId,
            stop: point.name,
            sequence: point.sequence,
          };
        }),
        ...staff.map((s) => ({
          staffId: s.staffId,
          stop: s.stop.name,
          sequence: s.stop.sequence,
        })),
      ];
      return tx.transportTrip.create({
        data: {
          routeId,
          driverId,
          vehicleId,
          conductorId,
          day,
          start: b.start,
          end: b.end,
          direction: b.direction,
          createdBy,
          riders: { create: riders },
        },
      });
    });
  }
  @Get('trips/:id')
  @RequirePermissions()
  manifest(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.run(r, '', async (tx) => {
      const trip = await tx.transportTrip.findUniqueOrThrow({ where: { id } });
      await crew(tx, r, id, 'HELPER');
      return tx.tripRider.findMany({
        where: { tripId: id },
        include: { student: { select: names }, staff: { select: names } },
        orderBy: { sequence: trip.direction === 'DROP' ? 'desc' : 'asc' },
      });
    });
  }
  @Post('trips/:id')
  @RequirePermissions()
  transition(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: Decision,
  ) {
    return this.run(r, 'trip.' + b.status, async (tx) => {
      const t = await tx.transportTrip.findUniqueOrThrow({ where: { id } });
      await crew(tx, r, id, 'DRIVER');
      const { status } = b;
      check(
        [
          'STARTED',
          'DELAYED',
          'INTERRUPTED',
          'COMPLETED',
          'CANCELLED',
        ].includes(status),
        'Invalid operation',
      );
      if (status === 'STARTED') {
        check(
          ['SCHEDULED', 'INTERRUPTED', 'DELAYED'].includes(t.status) &&
            +t.day === +today(),
          'Not scheduled today',
        );
        const v = await resources(
          tx,
          t.day,
          t.vehicleId,
          t.driverId,
          t.conductorId,
        );
        check(
          (await tx.tripRider.count({ where: { tripId: id } })) <= v.capacity,
          'Over capacity',
        );
        check(
          !(await tx.transportTrip.count({
            where: {
              id: { not: id },
              status: { in: live },
              startedAt: { not: null },
              OR: [
                { vehicleId: t.vehicleId },
                { driverId: t.driverId },
                ...(t.conductorId ? [{ conductorId: t.conductorId }] : []),
              ],
            },
          })),
          'Resource in use',
        );
      } else if (status === 'CANCELLED')
        check(
          !t.startedAt && ['SCHEDULED', 'DELAYED'].includes(t.status),
          'Trip has started',
        );
      else if (status === 'COMPLETED') {
        check(t.startedAt && live.includes(t.status), 'Trip not running');
        check(
          !(await tx.tripRider.count({
            where: {
              tripId: id,
              status: { in: ['SCHEDULED', 'BOARDED', 'PENDING'] },
            },
          })),
          'Resolve all passengers before completing',
        );
      } else
        check(
          (live.includes(t.status) ||
            (status === 'DELAYED' && t.status === 'SCHEDULED')) &&
            b.note?.trim(),
          'Add an incident note',
        );
      return tx.transportTrip.update({
        where: { id },
        data: {
          status,
          startedAt:
            status === 'STARTED' && !t.startedAt ? new Date() : undefined,
          endedAt: status === 'COMPLETED' ? new Date() : undefined,
          note: b.note || undefined,
        },
      });
    }).then((result) => {
      this.stream.changed(r.schoolUser.schoolId, id);
      return result;
    });
  }
  @Post('attendance/:id')
  @RequirePermissions()
  attendance(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: Decision,
  ) {
    return this.run(r, 'attendance.' + b.status, async (tx, recordedBy) => {
      const p = await tx.tripRider.findUniqueOrThrow({
        where: { id },
        include: { trip: true },
      });
      await crew(tx, r, p.tripId, 'HELPER');
      check(
        p.trip.startedAt && live.includes(p.trip.status),
        'Trip not active',
      );
      check(
        p.status === 'BOARDED'
          ? b.status === 'DROPPED'
          : ['SCHEDULED', 'PENDING'].includes(p.status) &&
              [
                'BOARDED',
                'ABSENT',
                'PARENT_PICKUP',
                'NOT_TRAVELLING',
                'PENDING',
              ].includes(b.status),
        'Invalid boarding sequence',
      );
      const x = await tx.tripRider.update({
        where: { id },
        data: {
          status: b.status,
          recordedBy,
          boardedAt: b.status === 'BOARDED' ? new Date() : undefined,
          droppedAt: b.status === 'DROPPED' ? new Date() : undefined,
        },
      });
      if (p.studentId) {
        const guardians = await tx.studentGuardian.findMany({
          where: { studentId: p.studentId },
        });
        const accounts = await tx.portalGuardianAccount.findMany({
          where: { guardianId: { in: guardians.map((g) => g.guardianId) } },
        });
        const hindi: Record<string, string> = {
          BOARDED: 'वाहन में सवार',
          DROPPED: 'वाहन से उतरे',
          ABSENT: 'अनुपस्थित',
          PARENT_PICKUP: 'अभिभावक के साथ',
          NOT_TRAVELLING: 'यात्रा नहीं कर रहे',
          PENDING: 'पुष्टि लंबित',
        };
        await tx.schoolNotification.createMany({
          data: accounts.map((a) => ({
            userId: a.platformUserId,
            dedupeKey: 'ride-' + id + '-' + b.status,
            kind: 'TRANSPORT',
            title: 'Transport attendance',
            titleHi: 'परिवहन उपस्थिति',
            body: p.stop + ' · ' + b.status,
            bodyHi: p.stop + ' · ' + hindi[b.status],
            target: '/parent',
          })),
          skipDuplicates: true,
        });
      }
      return x;
    }).then((result) => {
      this.stream.changed(r.schoolUser.schoolId, result.tripId);
      return result;
    });
  }
  @Post('records')
  record(@Req() r: Request, @Body() b: FleetInput) {
    return this.run(r, 'record.' + b.kind, async (tx, createdBy) => {
      const vehicle = await tx.transportVehicle.findUniqueOrThrow({
        where: { id: b.vehicleId },
      });
      const day = new Date(b.day);
      if (b.kind === 'FUEL')
        check(
          day <= today() &&
            b.quantity &&
            b.odometer != null &&
            b.odometer >= vehicle.odometer,
          'Check quantity, date and odometer',
        );
      if (b.kind === 'MAINTENANCE')
        check(
          !(await tx.transportTrip.count({
            where: {
              vehicleId: vehicle.id,
              status: { in: live },
              startedAt: { not: null },
            },
          })),
          'Resolve active trip first',
        );
      if (b.odometer != null && b.odometer >= vehicle.odometer)
        await tx.transportVehicle.update({
          where: { id: vehicle.id },
          data: { odometer: b.odometer },
        });
      return tx.fleetRecord.create({
        data: {
          vehicleId: b.vehicleId,
          createdBy,
          day,
          kind: b.kind,
          label: b.label,
          quantity: b.quantity,
          amount: b.amount,
          odometer: b.odometer,
          expiry: b.expiry ? new Date(b.expiry) : null,
          status: b.kind === 'MAINTENANCE' ? 'OPEN' : 'RECORDED',
        },
      });
    });
  }
  @Post('records/:id/complete')
  complete(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.run(r, 'service.complete', (tx) =>
      tx.fleetRecord.updateMany({
        where: { id, kind: 'MAINTENANCE', status: 'OPEN' },
        data: { status: 'DONE' },
      }),
    );
  }
  @Post('records/:id/file')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: documentLimit, files: 1 } }),
  )
  upload(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: DocumentUpload,
  ) {
    if (!file) throw new BadRequestException();
    const mime = documentFormat(file.buffer).mimeType;
    return this.run(r, 'file.upload', (tx) =>
      tx.fleetRecord.update({
        where: { id },
        data: { attachment: new Uint8Array(file.buffer), mime },
        select: { id: true },
      }),
    );
  }
  @Get('records/:id/file')
  @Header('Cache-Control', 'private, no-store')
  async file(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    const f = await this.run(r, '', (tx) =>
      tx.fleetRecord.findUnique({ where: { id } }),
    );
    if (!f?.attachment || !f.mime) throw new NotFoundException();
    return new StreamableFile(f.attachment, {
      type: f.mime,
      disposition: 'attachment',
    });
  }
  @Post('requests/:id')
  reply(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: Decision,
  ) {
    return this.run(r, 'request.' + b.status, async (tx) => {
      check(
        ['REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED'].includes(b.status),
        'Invalid decision',
      );
      const request = await tx.rideRequest.update({
        where: { id, status: { in: ['PENDING', 'REVIEW', 'APPROVED'] } },
        data: { status: b.status, reply: b.note },
      });
      await tx.schoolNotification.createMany({
        skipDuplicates: true,
        data: [
          {
            userId: request.createdBy,
            dedupeKey: id + b.status,
            kind: 'TRANSPORT',
            title: 'Transport request',
            titleHi: 'परिवहन अनुरोध',
            body: b.note || b.status,
            bodyHi:
              b.note ||
              ({
                APPROVED: 'स्वीकृत',
                REJECTED: 'अस्वीकृत',
                COMPLETED: 'पूर्ण',
                REVIEW: 'समीक्षाधीन',
              }[b.status] ??
                ''),
            target: '/parent',
          },
        ],
      });
      return request;
    });
  }
  @Post('portal/requests')
  @RequirePermissions('school:transport:read')
  request(@Req() r: Request, @Body() b: RequestInput) {
    return this.run(r, 'request.create', async (tx, createdBy) => {
      if (
        r.schoolUser.role !== 'PARENT' ||
        !(await children(tx, createdBy)).includes(b.studentId)
      )
        throw new ForbiddenException();
      return tx.rideRequest.create({
        data: {
          createdBy,
          studentId: b.studentId,
          message: b.message,
          kind: b.kind,
        },
      });
    });
  }
  @Get('portal/activity')
  @RequirePermissions('school:transport:read')
  activity(@Req() r: Request) {
    return this.run(r, '', async (tx, createdBy) => {
      if (r.schoolUser.role !== 'PARENT') throw new ForbiddenException();
      const studentId = { in: await children(tx, createdBy) };
      return {
        notices: await tx.schoolNotification.findMany({
          where: { userId: createdBy, kind: 'TRANSPORT' },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            title: true,
            titleHi: true,
            body: true,
            bodyHi: true,
          },
        }),
        requests: await tx.rideRequest.findMany({
          where: { createdBy, studentId },
        }),
        attendance: await tx.tripRider.findMany({
          where: { studentId },
          select: {
            studentId: true,
            status: true,
            boardedAt: true,
            droppedAt: true,
            trip: { select: { day: true, status: true, direction: true } },
          },
          orderBy: { trip: { day: 'desc' } },
          take: 100,
        }),
      };
    });
  }
  @Post('trips/:id/simulate')
  async simulate(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    await this.requireFeed(r);
    const alerts = (
      await effectiveModules(this.platform, r.schoolUser.schoolId)
    ).includes('transport-alerts');
    return this.run(r, 'simulation', async (tx) => {
      if (!simulationEnabled()) throw new ForbiddenException();
      const t = await tx.transportTrip.findUniqueOrThrow({
        where: { id },
        include: { _count: { select: { fixes: true } } },
      });
      check(t.startedAt && live.includes(t.status), 'Trip not running');
      const stops = await tx.transportStop.findMany({
        where: { routeId: t.routeId, lat: { not: null }, lng: { not: null } },
        orderBy: { sequence: t.direction === 'PICKUP' ? 'asc' : 'desc' },
      });
      check(stops.length >= 2, 'Map two stops before simulation');
      const i = t._count.fixes % ((stops.length - 1) * 10);
      const a = stops[Math.floor(i / 10)],
        b = stops[Math.floor(i / 10) + 1],
        f = (i % 10) / 10;

      const fix = await tx.tripFix.create({
        data: {
          tripId: id,
          lat: a.lat! + (b.lat! - a.lat!) * f,
          lng: a.lng! + (b.lng! - a.lng!) * f,
          speed: 22,
          simulated: true,
        },
      });
      if (alerts) await arrival(tx, id, fix);
      return fix;
    }).then((fix) => {
      this.stream.changed(r.schoolUser.schoolId, id, fix);
      return fix;
    });
  }
}
