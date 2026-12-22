interface AcademicYearOption {
  id: string;
  name: string;
  isCurrent: boolean;
  startDate: string;
  endDate: string;
}
interface TransportStop {
  dropTime?: string;
  lat?: number;
  lng?: number;
  monthlyFee?: number;
  id: string;
  name: string;
  sequence: number;
  scheduledTime: string;
  address: string | null;
}
interface TransportVehicle {
  name?: string;
  insuranceExpiry?: string;
  permitExpiry?: string;
  fitnessExpiry?: string;
  id: string;
  registrationNumber: string;
  vehicleType: string;
  make: string | null;
  model: string | null;
  capacity: number;
  status: string;
}
interface TransportDriver {
  staffId?: string;
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiresOn: string;
  status: string;
}
interface TransportRoute {
  conductorId?: string;
  monthlyFee: number;
  distanceKm: number;
  minutes: number;
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
  vehicle: TransportVehicle;
  driver: TransportDriver;
  stops: TransportStop[];
}
interface TransportStudent {
  id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  enrollments: {
    academicYearId: string;
    academicYear: { name: string; isCurrent: boolean };
  }[];
}
interface TransportAllocation {
  id: string;
  status: string;
  startDate: string;
  student: {
    id?: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
  };
  academicYear: { id: string; name: string; isCurrent: boolean };
  route: TransportRoute;
  pickupStop: TransportStop;
  dropoffStop: TransportStop;
}
export interface TransportOverview {
  academicYears: AcademicYearOption[];
  vehicles: TransportVehicle[];
  drivers: TransportDriver[];
  routes: TransportRoute[];
  allocations: TransportAllocation[];
  students: TransportStudent[];
}
