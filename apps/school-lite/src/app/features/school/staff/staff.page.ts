import {ClassesService} from '../academics/classes/services/classes.service';
import {confirmAction} from '../../../../../../web/src/app/core/feedback/admin-alerts';
import {TranslateService} from '@ngx-translate/core';
import {SchoolDashboardService} from '../services/school-dashboard.service';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { canPerform } from '../../../core/navigation/sidebar.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { StaffService } from '../services/staff.service';
import { TeacherLoginComponent } from './teacher-login/teacher-login.component';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface SubjectRecord { id: string; code: string; name: string }
interface AcademicYear { id: string; name: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sections: { id: string; name: string }[] }
interface StaffAssignment {
  id: string;
  subject: SubjectRecord;
  academicYear: { id: string; name: string };
  section: { id: string; name: string; schoolClass: { id: string; name: string } };
}
interface StaffMember {
  updatedAt:string;
  id: string;
  employeeNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string | null;
  phone: string;
  type: 'TEACHING' | 'NON_TEACHING';
  designation: string;
  department: string | null;
  dateOfJoining: string;
  status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'RESIGNED';
  assignments: StaffAssignment[];
}
interface StaffPageData { items: StaffMember[]; page: number; pageSize: number; total: number; totalPages: number }
interface StaffSummary { activeTeachers: number; activeOtherStaff: number; subjects: number; assignments: number }

@Component({
  selector: 'app-staff-page',
  imports: [TranslatePipe, DatePipe, FormsModule, TitleCasePipe, TeacherLoginComponent, DatePickerComponent],
  templateUrl: './staff.page.html',


  styleUrl: './staff.page.scss',
})
export class StaffPage implements OnInit {
  private readonly grades=inject(ClassesService);
  private readonly yearContext=inject(SchoolDashboardService);
  readonly canWrite = canPerform('school:staff:manage');

  private readonly changes = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly api = inject(StaffService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  private readonly branding = inject(TenantBrandingService);
  get schoolName() { return this.branding.schoolName(); }
  userInitials = 'SA';
  summary: StaffSummary = { activeTeachers: 0, activeOtherStaff: 0, subjects: 0, assignments: 0 };
  subjects: SubjectRecord[] = [];
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  pageData: StaffPageData = { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 };
  currentYearName = '';
  loading = true;
  saving = false;
  profileLoading = false;
  private readonly manageLogins = canPerform('school:members:manage');
  get canManageLogins() { return this.manageLogins(); }
  error = '';
  search = '';
  typeFilter = '';
  statusFilter = '';
  page = 1;
  staffModalOpen = false;
  subjectModalOpen = false;
  selectedMember: StaffMember | null = null;
  private searchTimer?: ReturnType<typeof setTimeout>;
  newStaff = this.emptyStaff();
  newSubject = { code: '', name: '' };
  newAssignment = { subjectId: '', academicYearId: '', sectionId: '' };

  async ngOnInit(): Promise<void> { await this.loadWorkspace(); }

  async loadWorkspace(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [summary, subjects, years] = await Promise.all([
        firstValueFrom(this.api.get<StaffSummary>('/staff/summary')),
        firstValueFrom(this.api.get<SubjectRecord[]>('/subjects')),
        firstValueFrom(this.api.get<AcademicYear[]>('/academic-years')),
      ]);
      this.summary = summary;
      this.subjects = subjects;
      this.years = years;
      this.classes = await this.grades.active(this.yearContext.preferredYear(years));
      this.currentYearName = years.find((year) => year.id===this.yearContext.preferredYear(years))?.name ?? '';
      await this.loadStaff();
    } catch {
      this.error = 'The staff workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
      this.changes.markForCheck();
    }
  }

  async loadStaff(): Promise<void> {
    this.loading = true;
    this.error = '';
    let params = new HttpParams().set('page', this.page).set('pageSize', 10);
    if (this.search.trim()) params = params.set('q', this.search.trim());
    if (this.typeFilter) params = params.set('type', this.typeFilter);
    if (this.statusFilter) params = params.set('status', this.statusFilter);
    try {
      this.pageData = await firstValueFrom(this.api.get<StaffPageData>('/staff', { params }));
    } catch {
      this.error = 'Staff records could not be loaded. Please try again.';
    } finally { this.loading = false; this.changes.markForCheck(); }
  }

  onSearchChanged(): void {
    this.page = 1;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.loadStaff(), 250);
  }

  applyFilters(): void { this.page = 1; void this.loadStaff(); }
  changePage(delta: number): void { this.page = Math.max(1, this.pageData.page + delta); void this.loadStaff(); }
  initials(member: StaffMember): string { return `${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toUpperCase(); }
  async refresh(): Promise<void> { await this.loadWorkspace(); }

  editing:StaffMember|null=null;
  readonly tr=inject(TranslateService);
  editMember(member:StaffMember){
    this.openStaffForm();
    this.editing=member;
    this.selectedMember=null;
    this.newStaff={firstName:member.firstName,middleName:member.middleName??'',lastName:member.lastName,
      employeeNumber:member.employeeNumber,designation:member.designation,department:member.department??'',
      email:member.email??'',phone:member.phone.replace(/^\+91(?=\d{10}$)/,''),type:member.type,dateOfJoining:member.dateOfJoining.slice(0,10)};
  }
  async removeAssignment(member:StaffMember,assignment:StaffAssignment){
    if(this.saving||!await confirmAction(this.tr.instant('catalog.remove')+' — '+assignment.subject.name+' '+assignment.section.schoolClass.name+' '+assignment.section.name+'?'))return;
    this.saving=true;
    try {
      await firstValueFrom(this.api.delete('/staff/'+member.id+'/subjects/'+assignment.id));
      await this.loadWorkspace();
      await this.openProfile(member);
    } catch {this.error=this.tr.instant('catalog.IN_USE')}
    finally{this.saving=false;this.changes.markForCheck()}
  }
  openStaffForm(): void {
    this.editing=null;
    this.error = '';
    this.newStaff = this.emptyStaff();
    this.staffModalOpen = true;
  }

  onPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digits;
    this.newStaff.phone = digits;
  }

  async createStaff(): Promise<void> {
    const phone = this.newStaff.phone.replace(/\D/g, '');
    const email = this.newStaff.email.trim();
    if (!/^[0-9]{10}$/.test(phone)) {
      this.error = 'Enter a valid 10-digit phone number (digits 0–9 only).';
      return;
    }
    if (email && !/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(email)) {
      this.error = 'Enter a valid email address.';
      return;
    }
    this.saving = true;
    this.error = '';
    try {
      if(this.editing){
        const {firstName,lastName,middleName,designation,department,dateOfJoining}=this.newStaff;
        await firstValueFrom(this.api.put('/staff/'+this.editing.id,{firstName,lastName,middleName,designation,department,dateOfJoining,phone,expectedUpdatedAt:this.editing.updatedAt}));
      }else await firstValueFrom(this.api.post('/staff', {
        ...this.newStaff,
        phone,
        middleName: this.newStaff.middleName || undefined,
        email: email || undefined,
        department: this.newStaff.department || undefined,
      }));
      this.staffModalOpen = false;
      this.page = 1;
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Staff profile could not be saved. Check the employee number and contact details.');
    } finally { this.saving = false; this.changes.markForCheck(); }
  }

  async createSubject(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/subjects', this.newSubject));
      this.newSubject = { code: '', name: '' };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Subject could not be added. The code and name must be unique.');
    } finally { this.saving = false; this.changes.markForCheck(); }
  }

  async openProfile(member: StaffMember): Promise<void> {
    this.error = '';
    this.selectedMember = member;
    this.profileLoading = true;
    this.newAssignment = { subjectId: '', academicYearId: this.yearContext.preferredYear(this.years), sectionId: '' };
    try {
      const profile = await firstValueFrom(this.api.get<StaffMember>(`/staff/${member.id}`));
      if (this.selectedMember?.id === member.id) this.selectedMember = profile;
    } catch {
      if (this.selectedMember?.id !== member.id) return;
      this.selectedMember = null;
      this.error = 'The staff profile could not be loaded.';
    } finally {
      if (!this.selectedMember || this.selectedMember.id === member.id) this.profileLoading = false;
      this.changes.markForCheck();
    }
  }

  async assignSubject(): Promise<void> {
    if (!this.selectedMember) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/staff/${this.selectedMember.id}/subjects`, this.newAssignment));
      const memberId = this.selectedMember.id;
      await this.loadWorkspace();
      const directoryMember = this.pageData.items.find((member) => member.id === memberId);
      if (directoryMember) await this.openProfile(directoryMember);
      else this.selectedMember = await firstValueFrom(this.api.get<StaffMember>(`/staff/${memberId}`));
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Subject allocation could not be saved. Check the selected subject, year, and section.');
    } finally { this.saving = false; this.changes.markForCheck(); }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private emptyStaff() {
    return { employeeNumber: '', firstName: '', middleName: '', lastName: '', email: '', phone: '', type: '', designation: '', department: '', dateOfJoining: '' };
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }
}
