import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { it, expect } from 'vitest';
import { StudentAllocation } from './student-allocation';
import type { Workspace } from './models';

it('reserves staff seats, excludes duplicate riders and checks pickup ownership and capacity when transferring', () => {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideTranslateService()],
  });
  const fixture = TestBed.createComponent(StudentAllocation);
  const driver = {
    id: 'd',
    firstName: 'Driver',
    lastName: 'Example',
    phone: '',
    staffId: 'e',
    licenseNumber: 'test',
    licenseExpiresOn: '2099-01-01',
    status: 'ACTIVE',
  };
  const vehicles = ['a', 'b'].map((id) => ({
    id,
    busNumber: id,
    registrationNumber: id,
    vehicleType: 'BUS',
    capacity: 1,
    assignedDriverId: 'd',
    status: 'ACTIVE',
  }));
  const data: Workspace = {
    vehicles,
    drivers: [driver],
    employees: [],
    campus: { campusLat: null, campusLng: null },
    routes: vehicles.map((vehicle) => ({
      id: vehicle.id,
      name: vehicle.id,
      vehicle,
      vehicleId: vehicle.id,
      code: 'A',
      driverId: 'd',
      distanceKm: null,
      minutes: null,
      status: 'ACTIVE',
      stops: [
        { id: vehicle.id, lat: 25, lng: 80, name: 'Stop', scheduledTime: '' },
      ],
    })),
    students: ['one', 'two'].map((id) => ({
      id,
      firstName: id,
      lastName: 'Example',
      admissionNumber: id,
      guardians: [],
      enrollments: [
        {
          academicYearId: 'y',
          rollNumber: '1',
          section: { name: 'A', schoolClass: { name: '8' } },
        },
      ],
    })),
    academicYears: [
      {
        id: 'y',
        name: 'Test',
        isCurrent: true,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      },
    ],
    allocations: [
      {
        id: 'old',
        student: { id: 'one' },
        academicYear: { id: 'y' },
        route: { id: 'a' },
        pickupStop: { id: 'a', name: 'Stop' },
      },
    ],
    staffSeats: [{ routeId: 'b', yearId: 'y' }],
  };
  fixture.componentRef.setInput('data', data);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  component.bus = 'a';
  expect(component.rows.map((s) => s.id)).toEqual(['two']);
  component.change(data.allocations[0]);
  expect(component.ready).toBe(true);
  component.bus = 'b';
  expect(component.left).toBe(-1);
  component.bulk('b');
  expect(component.ready).toBe(false);
  data.staffSeats = [];
  component.bulk('a');
  expect(component.ready).toBe(false);
  component.bulk('b');
  expect(component.ready).toBe(true);
});
