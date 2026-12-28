export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
}
export interface Bus {
  id: string;
  busNumber: string;
  registrationNumber: string;
  vehicleType: string;
  capacity: number;
  assignedDriverId: string;
  status: string;
  photo?: string;
  remarks?: string;
}
export interface Driver extends Person {
  staffId: string;
  licenseNumber: string;
  licenseExpiresOn: string;
  status: string;
  photo?: string;
  address?: string;
  emergency?: string;
}
export interface Place {placeId?:string;monthlyFee?:number|null;
  lat: number;
  lng: number;
  name: string;
  address?: string;
  id?: string;
  scheduledTime: string;
  dropTime?: string;
}
export interface Route {monthlyFee?:number;
  vehicle: Bus;
  id: string;
  name: string;
  code: string;
  vehicleId: string;
  driverId: string;
  distanceKm: number | null;
  minutes: number | null;
  status: string;
  stops: Place[];
  approvedPath?: string;
}
export interface Student extends Omit<Person, 'phone'> {
  admissionNumber: string;
  guardians: { guardian: { phone: string } }[];
  enrollments: {
    academicYearId: string;
    rollNumber: string;
    section: { name: string; schoolClass: { name: string } };
  }[];
}
export interface Ride {feePolicy?:{mode?:string;amount?:number;start?:string;end?:string};
  id: string;
  student: { id: string };
  route: { id: string };
  pickupStop: { id: string; name: string };
  academicYear: { id: string };
}
export interface Workspace {
  vehicles: Bus[];
  drivers: Driver[];
  routes: Route[];
  students: Student[];
  employees: Person[];
  academicYears: {
    id: string;
    name: string;
    isCurrent: boolean;
    startDate: string;
    endDate: string;
  }[];
  allocations: Ride[];
  staffSeats: { routeId: string; yearId: string }[];
  campus: { campusAddress?:string; campusPlaceId?:string; campusLat: number | null; campusLng: number | null };
}
export function full(p?: Pick<Person, 'firstName' | 'lastName'>) {
  return p ? (p.firstName + ' ' + p.lastName).trim() : '—';
}
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(
    new Date(),
  );
export function schoolYear(d: Workspace) {
  return (
    d.academicYears.find((y) => y.isCurrent) ??
    d.academicYears.find(
      (y) =>
        y.startDate.slice(0, 10) <= today() &&
        y.endDate.slice(0, 10) >= today(),
    ) ??
    d.academicYears[0]
  );
}
export function counts(d: Workspace, r?: Route, year = schoolYear(d)?.id) {
  const students = d.allocations.filter(
    (a) => a.route.id === r?.id && a.academicYear.id === year,
  ).length;
  const staff =
    d.staffSeats?.filter((a) => a.routeId === r?.id && a.yearId === year)
      .length ?? 0;
  return { students, total: students + staff };
}
