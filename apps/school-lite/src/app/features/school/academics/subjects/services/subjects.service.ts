import { Injectable } from "@angular/core";
import { ApiClientService } from "../../../../../core/http/api-client.service";
export interface Assignment {
  id: string;
  staffMemberId: string;
  staffMember: { firstName: string; lastName: string };
  section: { name: string; schoolClass: { name: string } };
}
export interface SubjectRecord {
  id: string;
  name: string;
  code: string;
  archivedAt: string | null;
  assignments: Assignment[];
}
@Injectable({ providedIn: "root" })
export class SubjectsService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  list(year: string) {
    return this.get<SubjectRecord[]>("/subjects/catalog?year=" + year);
  }
  save(id: string, body: { name: string; code: string }) {
    return id
      ? this.put("/subjects/" + id, body)
      : this.post("/subjects", body);
  }
  change(id: string, action: string) {
    return action === "delete"
      ? this.delete("/subjects/" + id)
      : this.put("/subjects/" + id + "/status/" + action, {});
  }
  remove(a: Assignment) {
    return this.delete("/staff/" + a.staffMemberId + "/subjects/" + a.id);
  }
}
