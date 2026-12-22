import { Injectable } from "@angular/core";
import { ApiClientService } from "../../../core/http/api-client.service";
export interface AdmissionLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  source: string;
  message: string;
  status: string;
  remarks: string;
  followUp: string | null;
  updatedAt?: string;
  student?: { admissionNumber: string } | null;
}
@Injectable({ providedIn: "root" })
export class AdmissionsService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  list() {
    return this.get<AdmissionLead[]>("/admissions");
  }
  add(data: { name: string; phone: string; message: string; email?: string }) {
    return this.post("/admissions", data);
  }
  decide(
    id: string,
    data: {
      status: string;
      remarks: string;
      followUp?: string;
      updatedAt?: string;
    },
  ) {
    return this.put("/admissions/" + id, data);
  }
}
