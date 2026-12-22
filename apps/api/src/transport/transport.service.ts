import type {Prisma} from '@smart-school/database-clients/school'
import {road} from './road.js'
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateTransportAllocationDto } from './dto/create-transport-allocation.dto.js';
import type { CreateTransportDriverDto } from './dto/create-transport-driver.dto.js';
import type { CreateTransportRouteDto } from './dto/create-transport-route.dto.js';
import type { CreateTransportVehicleDto } from './dto/create-transport-vehicle.dto.js';
import type { UpdateTransportDriverStatusDto, UpdateTransportRouteStatusDto, UpdateTransportVehicleStatusDto } from './dto/update-transport-status.dto.js';

@Injectable()
export class TransportService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async adminOverview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [academicYears, vehicles, drivers, routes, allocations, students,campus,employees,staffSeats] = await Promise.all([
        client.academicYear.findMany({ orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }], select: { id: true, name: true, startDate: true, endDate: true, isCurrent: true } }),
        client.transportVehicle.findMany({ orderBy: [{ status: 'asc' }, { registrationNumber: 'asc' }] }),
        client.transportDriver.findMany({ orderBy: [{ status: 'asc' }, { lastName: 'asc' }, { firstName: 'asc' }] }),
        client.transportRoute.findMany({ include: { vehicle: true, driver: true, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } }, orderBy: [{ status: 'asc' }, { name: 'asc' }] }),
        client.studentTransportAllocation.findMany({ where: { status: 'ACTIVE' }, include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } }, academicYear: { select: { id: true, name: true, isCurrent: true } }, route: { include: { vehicle: { select: { registrationNumber: true } }, driver: { select: { firstName: true, lastName: true, phone: true } }, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } } }, pickupStop: true, dropoffStop: true }, orderBy: [{ academicYear: { startDate: 'desc' } }, { student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }] }),
        client.student.findMany({ where: { status: 'ACTIVE', enrollments: { some: { status: 'ACTIVE' } } }, select: { id: true, admissionNumber: true, firstName: true, lastName: true, guardians:{where:{isPrimary:true},select:{guardian:{select:{phone:true}}}}, enrollments: { where: { status: 'ACTIVE' }, select: { rollNumber:true,section:{select:{name:true,schoolClass:{select:{name:true}}}}, academicYearId: true, academicYear: { select: { name: true, isCurrent: true } } }, orderBy: { academicYear: { startDate: 'desc' } } } }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] }),
        client.schoolDatabaseMetadata.findUnique({where:{schoolId},select:{campusLat:true,campusLng:true}}),
        client.staffMember.findMany({where:{status:'ACTIVE'},select:{id:true,firstName:true,lastName:true,phone:true}}),
        client.staffRide.findMany({where:{endDate:null},select:{routeId:true,yearId:true}}),
      ]);
      return { academicYears, vehicles, drivers, routes, allocations, students,campus,employees,staffSeats };
    });
  }

  async parentAllocations(schoolId: string, parentId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const links = await client.portalGuardianAccount.findMany({ where: { platformUserId: parentId }, select: { guardianId: true } });
      const guardianIds = [...new Set(links.map(({ guardianId }) => guardianId))];
      if (!guardianIds.length) return { items: [] };
      const studentLinks = await client.studentGuardian.findMany({ where: { guardianId: { in: guardianIds }, student: { status: { in: ['ACTIVE', 'GRADUATED'] } } }, select: { studentId: true } });
      const studentIds = [...new Set(studentLinks.map(({ studentId }) => studentId))];
      if (!studentIds.length) return { items: [] };
      const items = await client.studentTransportAllocation.findMany({
        where: { studentId: { in: studentIds }, status: 'ACTIVE', startDate: { lte: this.todayDate() }, OR: [{ endDate: null }, { endDate: { gte: this.todayDate() } }], academicYear: { startDate: { lte: this.todayDate() }, endDate: { gte: this.todayDate() } } },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          academicYear: { select: { name: true } },
          route: { select: {code:true,name:true, vehicle: { select: { registrationNumber: true, vehicleType: true } }, driver: { select: { firstName: true, lastName: true, phone: true } } } },
          pickupStop: {select:{name:true,address:true,scheduledTime:true}},
          dropoffStop: {select:{name:true,address:true,scheduledTime:true,dropTime:true}},
        },
        orderBy: { student: { lastName: 'asc' } },
      });
      return { items };
    });
  }

  async createVehicle(schoolId: string, actorId: string, input: CreateTransportVehicleDto) {
    const registrationNumber = input.registrationNumber.trim().toUpperCase();
    if (registrationNumber.length < 4) throw new BadRequestException({ code: 'INVALID_REGISTRATION_NUMBER', message: 'Enter a valid vehicle registration number.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const vehicle = await tx.transportVehicle.create({ data: { busNumber:registrationNumber, registrationNumber, vehicleType: input.vehicleType, make: input.make?.trim() || null, model: input.model?.trim() || null, capacity: input.capacity } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.vehicle.create', entityType: 'TransportVehicle', entityId: vehicle.id, metadata: { registrationNumber, vehicleType: vehicle.vehicleType, capacity: vehicle.capacity } } });
        return vehicle;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'VEHICLE_ALREADY_EXISTS', message: 'A vehicle with this registration number already exists.' });
      throw error;
    }
  }

  async createDriver(schoolId: string, actorId: string, input: CreateTransportDriverDto) {
    const employeeNumber = input.employeeNumber.trim().toUpperCase();
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const phone = input.phone.trim();
    const licenseNumber = input.licenseNumber.trim().toUpperCase();
    if (!employeeNumber || !firstName || !lastName || !phone || !licenseNumber) throw new BadRequestException({ code: 'INVALID_DRIVER_DETAILS', message: 'Driver details cannot be blank.' });
    const licenseExpiresOn = this.parseDate(input.licenseExpiresOn, 'licenseExpiresOn');
    if (licenseExpiresOn < this.todayDate()) throw new BadRequestException({ code: 'DRIVER_LICENSE_EXPIRED', message: 'The driver license must not be expired.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const driver = await tx.transportDriver.create({ data: { employeeNumber, firstName, lastName, phone, licenseNumber, licenseExpiresOn } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.driver.create', entityType: 'TransportDriver', entityId: driver.id, metadata: { employeeNumber: driver.employeeNumber, licenseExpiresOn: input.licenseExpiresOn } } });
        return driver;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'DRIVER_ALREADY_EXISTS', message: 'The employee number, phone, or license number is already in use.' });
      throw error;
    }
  }

  async createRoute(schoolId: string, actorId: string, input: CreateTransportRouteDto) {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const path=input.approveRoad?await road(input.stops):undefined
    for(const [i,s] of input.stops.entries()){
      if((s.lat==null)!==(s.lng==null)||s.dropTime&&(s.dropTime<=s.scheduledTime||i>0&&(input.stops[i-1].dropTime??'23:59')<=s.dropTime))throw new BadRequestException('Check stop location and drop time')
    }
    const names = input.stops.map(({ name: stopName }) => stopName.trim().toLowerCase());
    if (code.length < 2 || name.length < 3 || names.some((stopName) => !stopName)) throw new BadRequestException({ code: 'INVALID_ROUTE_DETAILS', message: 'Enter a route code, route name, and non-empty stop names.' });
    if (new Set(names).size !== names.length) throw new BadRequestException({ code: 'DUPLICATE_ROUTE_STOP', message: 'Stop names must be unique on the route.' });
    for (let index = 1; index < input.stops.length; index += 1) {
      if (input.stops[index].scheduledTime <= input.stops[index - 1].scheduledTime) throw new BadRequestException({ code: 'STOP_TIME_ORDER', message: 'Stop times must follow the route order.' });
    }
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "TransportVehicle" WHERE "id" = ${input.vehicleId}::uuid FOR UPDATE`;
          await tx.$queryRaw`SELECT "id" FROM "TransportDriver" WHERE "id" = ${input.driverId}::uuid FOR UPDATE`;
          const [vehicle, driver, vehicleUse, driverUse] = await Promise.all([
            tx.transportVehicle.findUnique({ where: { id: input.vehicleId }, select: { id: true, assignedDriverId:true, status: true } }),
            tx.transportDriver.findUnique({ where: { id: input.driverId }, select: { id: true, status: true, licenseExpiresOn: true } }),
            tx.transportRoute.findUnique({ where: { vehicleId: input.vehicleId }, select: { id: true } }),
            tx.transportRoute.findUnique({ where: { driverId: input.driverId }, select: { id: true } }),
          ]);
          if (!vehicle || vehicle.status !== 'ACTIVE') throw new BadRequestException({ code: 'VEHICLE_UNAVAILABLE', message: 'Choose an active vehicle.' });
          if (!driver || driver.status !== 'ACTIVE' || driver.licenseExpiresOn < this.todayDate()) throw new BadRequestException({ code: 'DRIVER_UNAVAILABLE', message: 'Choose an active driver with a valid license.' });
          if (vehicleUse) throw new ConflictException({ code: 'VEHICLE_ASSIGNED', message: 'This vehicle is already assigned to a route.' });
          if (driverUse) throw new ConflictException({ code: 'DRIVER_ASSIGNED', message: 'This driver is already assigned to a route.' });
          if(vehicle.assignedDriverId&&vehicle.assignedDriverId!==driver.id)throw new ConflictException('Vehicle already has a driver')
          await tx.transportVehicle.update({where:{id:vehicle.id},data:{assignedDriverId:driver.id}})
          const route = await tx.transportRoute.create({
            data: {
              code,
              name,
              description: input.description?.trim() || null,
              vehicleId: vehicle.id,
              driverId: driver.id,
              createdBy: actorId,
              approvedPath:path?.approvedPath,distanceKm:path?.distanceKm,minutes:path?.minutes,
              stops: { create: input.stops.map((stop, index) => ({ lat:stop.lat,lng:stop.lng,dropTime:stop.dropTime,name: stop.name.trim(), sequence: index + 1, scheduledTime: stop.scheduledTime, address: stop.address?.trim() || null })) },
            },
            include: { vehicle: true, driver: true, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } },
          });
          await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.route.create', entityType: 'TransportRoute', entityId: route.id, metadata: { code, vehicleId: vehicle.id, driverId: driver.id, stopCount: route.stops.length } } });
          return route;
        });
      } catch (error) {
        if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'ROUTE_RESOURCE_CONFLICT', message: 'The route code, vehicle, or driver is already assigned.' });
        throw error;
      }
    });
  }

  async setVehicleStatus(schoolId: string, actorId: string, vehicleId: string, input: UpdateTransportVehicleStatusDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      return client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "TransportVehicle" WHERE "id" = ${vehicleId}::uuid FOR UPDATE`;
        const vehicle = await tx.transportVehicle.findUnique({ where: { id: vehicleId }, select: { id: true, status: true } });
        if (!vehicle) throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'The vehicle was not found.' });
        if (input.status !== 'ACTIVE') {
          const route = await tx.transportRoute.findUnique({ where: { vehicleId }, select: { status: true } });
          if (route?.status === 'ACTIVE') throw new ConflictException({ code: 'VEHICLE_ON_ACTIVE_ROUTE', message: 'Deactivate its route before placing this vehicle out of service.' });
        }
        const result = await tx.transportVehicle.update({ where: { id: vehicleId }, data: { status: input.status } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.vehicle.status', entityType: 'TransportVehicle', entityId: vehicleId, metadata: { from: vehicle.status, to: input.status } } });
        return result;
      });
    });
  }

  async setDriverStatus(schoolId: string, actorId: string, driverId: string, input: UpdateTransportDriverStatusDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      return client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "TransportDriver" WHERE "id" = ${driverId}::uuid FOR UPDATE`;
        const driver = await tx.transportDriver.findUnique({ where: { id: driverId }, select: { id: true, status: true } });
        if (!driver) throw new NotFoundException({ code: 'DRIVER_NOT_FOUND', message: 'The driver was not found.' });
        if (input.status !== 'ACTIVE') {
          const route = await tx.transportRoute.findUnique({ where: { driverId }, select: { status: true } });
          if (route?.status === 'ACTIVE') throw new ConflictException({ code: 'DRIVER_ON_ACTIVE_ROUTE', message: 'Deactivate the driver route before setting this driver inactive.' });
        }
        const result = await tx.transportDriver.update({ where: { id: driverId }, data: { status: input.status } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.driver.status', entityType: 'TransportDriver', entityId: driverId, metadata: { from: driver.status, to: input.status } } });
        return result;
      });
    });
  }

  async setRouteStatus(schoolId: string, actorId: string, routeId: string, input: UpdateTransportRouteStatusDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      return client.$transaction(async (tx) => {
        const resources = await tx.transportRoute.findUnique({ where: { id: routeId }, select: { vehicleId: true, driverId: true } });
        if (!resources) throw new NotFoundException({ code: 'ROUTE_NOT_FOUND', message: 'The route was not found.' });
        await tx.$queryRaw`SELECT "id" FROM "TransportVehicle" WHERE "id" = ${resources.vehicleId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "TransportDriver" WHERE "id" = ${resources.driverId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "TransportRoute" WHERE "id" = ${routeId}::uuid FOR UPDATE`;
        const route = await tx.transportRoute.findUnique({ where: { id: routeId }, include: { vehicle: { select: { status: true } }, driver: { select: { status: true, licenseExpiresOn: true } } } });
        if (!route) throw new NotFoundException({ code: 'ROUTE_NOT_FOUND', message: 'The route was not found.' });
        if (input.status === 'INACTIVE') {
          const count = await tx.studentTransportAllocation.count({ where: { routeId, status: 'ACTIVE' } });
          if (count) throw new ConflictException({ code: 'ROUTE_HAS_ALLOCATIONS', message: 'End all student allocations before deactivating this route.' });
        } else if (route.vehicle.status !== 'ACTIVE' || route.driver.status !== 'ACTIVE' || route.driver.licenseExpiresOn < this.todayDate()) {
          throw new ConflictException({ code: 'ROUTE_RESOURCE_UNAVAILABLE', message: 'The assigned vehicle and driver must be active and the driver license valid.' });
        }
        const updated = await tx.transportRoute.update({ where: { id: routeId }, data: { status: input.status } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: `transport.route.${input.status.toLowerCase()}`, entityType: 'TransportRoute', entityId: routeId, metadata: { from: route.status, to: input.status } } });
        return updated;
      });
    });
  }

  async allocateStudent(schoolId: string, actorId: string, input: CreateTransportAllocationDto, mayBill=false) {
    const startDate = input.startDate ? this.parseDate(input.startDate, 'startDate') : this.todayDate();
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [student, year, existing] = await Promise.all([
        client.student.findUnique({ where: { id: input.studentId }, select: { id: true, status: true, enrollments: { where: { academicYearId: input.academicYearId, status: 'ACTIVE' }, select: { id: true } } } }),
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true, name: true, startDate: true, endDate: true } }),
        client.studentTransportAllocation.findUnique({ where: { studentId_academicYearId: { studentId: input.studentId, academicYearId: input.academicYearId } }, select: { id: true, status: true } }),
      ]);
      if (!student || student.status !== 'ACTIVE') throw new NotFoundException({ code: 'ACTIVE_STUDENT_NOT_FOUND', message: 'Choose an active student.' });
      if (!student.enrollments.length || !year) throw new BadRequestException({ code: 'STUDENT_YEAR_MISMATCH', message: 'The student must have an active enrollment in the selected academic year.' });
      if (startDate < year.startDate || startDate > year.endDate) throw new BadRequestException({ code: 'ALLOCATION_OUTSIDE_YEAR', message: 'The allocation start date must fall within the selected academic year.' });
      if (existing?.status === 'ACTIVE') throw new ConflictException({ code: 'STUDENT_ALREADY_ALLOCATED', message: 'This student already has an active transport allocation for the selected year.' });
      try {
        return await client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('transport-operations'))`;
        await tx.$queryRaw`SELECT "id" FROM "TransportRoute" WHERE "id" = ${input.routeId}::uuid FOR UPDATE`;
        const route = await tx.transportRoute.findUnique({ where: { id: input.routeId }, include: { vehicle: true, driver: true, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } } });
        if (!route || route.status !== 'ACTIVE' || route.vehicle.status !== 'ACTIVE' || route.driver.status !== 'ACTIVE' || route.driver.licenseExpiresOn < startDate) throw new BadRequestException({ code: 'ROUTE_UNAVAILABLE', message: 'Choose an active route with an active vehicle and valid driver license.' });
        const pickup = route.stops.find(({ id }) => id === input.pickupStopId);
        const dropoff = route.stops.find(({ id }) => id === input.dropoffStopId);
        if (!pickup || !dropoff || pickup.sequence >= dropoff.sequence) throw new BadRequestException({ code: 'INVALID_ROUTE_STOPS', message: 'Choose pickup and drop-off stops on the route, with pickup before drop-off.' });
        const staffCount=await tx.staffRide.count({where:{routeId:route.id,yearId:year.id,endDate:null}});
        const allocatedCount = staffCount + await tx.studentTransportAllocation.count({ where: { routeId: route.id, academicYearId: year.id, status: 'ACTIVE' } });
        if (!existing || existing.status !== 'ACTIVE') {
          if (allocatedCount >= route.vehicle.capacity) throw new ConflictException({ code: 'VEHICLE_CAPACITY_REACHED', message: 'The route vehicle has reached its seating capacity.' });
        }
        const allocation = existing
          ? await tx.studentTransportAllocation.update({ where: { id: existing.id }, data: { routeId: route.id, pickupStopId: pickup.id, dropoffStopId: dropoff.id, status: 'ACTIVE', startDate, endDate: null, createdBy: actorId }, include: { student: { select: { admissionNumber: true, firstName: true, lastName: true } }, academicYear: { select: { name: true } }, route: { include: { vehicle: true, driver: true, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } } }, pickupStop: true, dropoffStop: true } })
          : await tx.studentTransportAllocation.create({ data: { studentId: student.id, academicYearId: year.id, routeId: route.id, pickupStopId: pickup.id, dropoffStopId: dropoff.id, status: 'ACTIVE', startDate, createdBy: actorId }, include: { student: { select: { admissionNumber: true, firstName: true, lastName: true } }, academicYear: { select: { name: true } }, route: { include: { vehicle: true, driver: true, stops: { where:{archived:false}, orderBy: { sequence: 'asc' } } } }, pickupStop: true, dropoffStop: true } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: existing ? 'transport.allocation.reactivate' : 'transport.allocation.create', entityType: 'StudentTransportAllocation', entityId: allocation.id, metadata: { studentId: student.id, academicYearId: year.id, routeId: route.id, pickupStopId: pickup.id, dropoffStopId: dropoff.id } } });
          await chargeRide(tx,pickup,route,student,year,startDate,mayBill)
          return allocation;
        });
      } catch (error) {
        if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'STUDENT_ALREADY_ALLOCATED', message: 'This student already has a transport allocation for the selected year.' });
        throw error;
      }
    });
  }

  async endAllocation(schoolId: string, actorId: string, allocationId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const current = await client.studentTransportAllocation.findUnique({ where: { id: allocationId }, select: { id: true, status: true, startDate: true } });
      if (!current) throw new NotFoundException({ code: 'ALLOCATION_NOT_FOUND', message: 'The student transport allocation was not found.' });
      if (current.status !== 'ACTIVE') throw new ConflictException({ code: 'ALLOCATION_ALREADY_ENDED', message: 'This allocation has already ended.' });
      const today = this.todayDate();
      const endDate = current.startDate > today ? current.startDate : today;
      return client.$transaction(async (tx) => {
        const updated = await tx.studentTransportAllocation.updateMany({ where: { id: allocationId, status: 'ACTIVE' }, data: { status: 'ENDED', endDate } });
        if (updated.count !== 1) throw new ConflictException({ code: 'ALLOCATION_ALREADY_ENDED', message: 'This allocation has already ended.' });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'transport.allocation.end', entityType: 'StudentTransportAllocation', entityId: allocationId, metadata: { endDate: endDate.toISOString().slice(0, 10) } } });
        return { id: allocationId, status: 'ENDED', endDate };
      });
    });
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must use YYYY-MM-DD format.` });
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must be a real calendar date.` });
    return result;
  }

  private todayDate(): Date {
    return new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()));
  }

  private isUniqueConstraint(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

export async function chargeRide(tx:Prisma.TransactionClient,pickup:{monthlyFee:number|null;sequence:number},route:{monthlyFee:number;code:string},student:{id:string},year:{id:string},startDate:Date,mayBill:boolean){
          const charge=pickup.monthlyFee ?? route.monthlyFee;
          if(charge>0){
            if(!mayBill)throw new BadRequestException('Transport charges require fee management permission');
            const period=startDate.toISOString().slice(0,7);
            const installmentNumber=Number(period.replace('-',''));
            const key={studentId:student.id,academicYearId:year.id,installmentNumber};
            if(!await tx.feeInvoice.findUnique({where:{studentId_academicYearId_installmentNumber:key}})){
              const category=await tx.feeCategory.upsert({where:{code:'TRANSPORT'},update:{},create:{code:'TRANSPORT',name:'Transport'}});
              const feeName='Transport '+route.code+' '+pickup.sequence;
              const filter={categoryId:category.id,academicYearId:year.id,name:feeName,totalAmount:charge,isActive:false};
              const structure=await tx.feeStructure.findFirst({where:filter})??await tx.feeStructure.create({data:filter});
              await tx.feeInvoice.create({data:{...key,invoiceNumber:'TR-'+period+'-'+student.id,installmentLabel:'Transport '+period,dueDate:startDate,totalAmount:charge,items:{create:{feeStructureId:structure.id,categoryName:category.name,feeName,amount:charge}}}});
            }
          }

}
