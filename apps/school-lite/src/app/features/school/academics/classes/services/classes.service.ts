import { firstValueFrom } from "rxjs";
import { Injectable } from "@angular/core";
import { ApiClientService } from "../../../../../core/http/api-client.service";
interface Entry {
  yearSpecific: boolean;
  id: string;
  name: string;
  archived: boolean;
}
export interface Grade extends Entry {
  sortOrder: number;
  sections: Group[];
}
export interface Group extends Entry {
  students: number;
  teacher: string;
  room: string;
  capacity: number | null;
}
@Injectable({ providedIn: "root" })
export class ClassesService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  list(year: string) {
    return this.get<Grade[]>("/academic-years/" + year + "/classes");
  }
  async active(year: string) {
    if (!year) return [];
    const grades = await firstValueFrom(this.list(year));
    return grades
      .filter((c) => !c.archived)
      .map((c) => ({ ...c, sections: c.sections.filter((s) => !s.archived) }));
  }
  owners(academicYearId: string, sectionId: string) {
    const date = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    return this.get<{
      teachers: { id: string; firstName: string; lastName: string }[];
      homeroom?: { staffMemberId: string; room: string };
    }>("/attendance/students/roster", {
      params: { academicYearId, sectionId, date },
    });
  }
  save(
    year: string,
    parent: string | undefined,
    id: string | undefined,
    remove: boolean,
    body: {
      name: string;
      archived: boolean;
      sortOrder?: number;
      capacity?: number | null;
    },
  ) {
    const path =
      "/academic-years/" +
      year +
      "/classes" +
      (parent ? "/" + parent + "/sections" : "");
    if (!id) return this.post(path, body);
    return remove
      ? this.delete(path + "/" + id)
      : this.put(path + "/" + id, body);
  }
}
