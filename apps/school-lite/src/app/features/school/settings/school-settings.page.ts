import { ThemePicker } from '../../../../../../web/src/app/core/theme/theme-picker';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { SchoolDashboardService } from '../services/school-dashboard.service';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';

interface SchoolDashboardData {
  school: { id: string; name: string; slug: string; status: string };
  role: string;
  permissions: string[];
  enabledModules: string[];
}

interface SchoolDashboardSnapshot {
  students: { active: number };
  staff: { active: number };
  attendance: { rate: number | null };
  fees: { outstanding: number };
}

interface SchoolMemberRow {
  status: string;
  user: { id: string; email: string; firstName: string; lastName: string; isActive?: boolean };
  role: { code: string; displayName: string };
}

interface PortalGuardian {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string;
  linkedAccounts: { id: string; platformUserId: string; createdAt: string }[];
  students: { id: string; admissionNumber: string; firstName: string; lastName: string }[];
}

interface PortalLeaveRequest {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  createdAt: string;
  student: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    guardians: { guardian: { firstName: string; lastName: string; email: string | null; phone: string } }[];
    enrollments: { section: { name: string; schoolClass: { name: string } }; academicYear: { name: string; isCurrent: boolean } }[];
  };
}

interface SchoolBrandingData {
  browserTitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  headerColor: string;
  sidebarColor: string;
  allowUserThemeOverride?: boolean;
  themeMode: 'LIGHT' | 'DARK' | 'SYSTEM';
  defaultLanguage: 'EN' | 'HI';
  approvedFont: string;
  loginPageVariant: string;
}

@Component({
  selector: 'app-school-settings-page',
  imports: [ThemePicker, TranslatePipe, DatePipe, FormsModule],
  templateUrl: './school-settings.page.html',
  styleUrl: './school-settings.page.scss',
})
export class SchoolSettingsPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly api = inject(SchoolDashboardService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly branding = inject(TenantBrandingService);
  school: SchoolDashboardData['school'] | null = null;
  snapshot: SchoolDashboardSnapshot | null = null;
  role = '';
  enabledModules: string[] = [];
  canManageMembers = false;
  members: SchoolMemberRow[] = [];
  canManagePortal = false;
  canManageCommunications = false;
  canManageTransport = false;
  canManageLibrary = false;
  canManageInventory = false;
  canViewAnalytics = false;
  portalGuardians: PortalGuardian[] = [];
  portalLeaveRequests: PortalLeaveRequest[] = [];
  portalLinkForm = { guardianId: '', parentUserId: '' };
  portalLinkSaving = false;
  portalReviewNotes: Record<string, string> = {};
  reviewingLeaveId: string | null = null;
  memberForm = { email: '', firstName: '', lastName: '', roleCode: 'FINANCE_CLERK', initialPassword: '' };
  memberSaving = false;
  memberSuccess = '';
  settings: SchoolBrandingData | null = null;
  loading = true;
  saving = false;
  saved = false;
  error = '';

  async ngOnInit(): Promise<void> {
    try {
      const dashboard = await firstValueFrom(this.api.get<SchoolDashboardData>('/dashboard'));
      this.school = dashboard.school;
      this.role = dashboard.role;
      this.enabledModules = dashboard.enabledModules;
      if (dashboard.permissions.includes('school:branding:read')) {
        this.settings = await firstValueFrom(this.api.get<SchoolBrandingData>('/branding'));
      }
      this.canManageMembers = dashboard.permissions.includes('school:members:manage');
      if (this.canManageMembers) await this.loadMembers();
      this.canManagePortal = dashboard.permissions.includes('school:portal:manage') && dashboard.enabledModules.includes('portal');
      this.canManageCommunications = dashboard.permissions.includes('school:communications:manage') && dashboard.enabledModules.includes('communications');
      this.canManageTransport = dashboard.permissions.includes('school:transport:manage') && dashboard.enabledModules.includes('transport');
      this.canManageLibrary = dashboard.permissions.includes('school:library:manage') && dashboard.enabledModules.includes('library');
      this.canManageInventory = dashboard.permissions.includes('school:inventory:manage') && dashboard.enabledModules.includes('inventory');
      this.canViewAnalytics = dashboard.permissions.includes('school:analytics:read') && dashboard.enabledModules.includes('analytics');

      if (this.canManagePortal) await Promise.all([this.loadPortalGuardians(), this.loadPortalLeaveRequests()]);
      this.preview();
    } catch {
      this.error = 'The school workspace could not be loaded for this domain.';
    } finally {
      this.loading = false;
      this.changes.markForCheck();
    }
  }

  async loadMembers(): Promise<void> {
    const response = await firstValueFrom(this.api.get<{ items: SchoolMemberRow[] }>('/members'));
    this.members = response.items;
  }

  private async loadSnapshot(): Promise<void> {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const toDate = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    try {
      this.snapshot = await firstValueFrom(this.api.get<SchoolDashboardSnapshot>('/analytics', {
        params: {
          from: toDate(monthStart),
          to: toDate(today),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        },
      }));
    } catch {
      this.snapshot = null;
    } finally {
      this.changes.markForCheck();
    }
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat('en-IN').format(value);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);
  }

  async loadPortalGuardians(): Promise<void> {
    const response = await firstValueFrom(this.api.get<{ items: PortalGuardian[] }>('/portal/admin/guardians'));
    this.portalGuardians = response.items;
  }

  async loadPortalLeaveRequests(): Promise<void> {
    const response = await firstValueFrom(this.api.get<{ items: PortalLeaveRequest[] }>('/portal/admin/leave-requests'));
    this.portalLeaveRequests = response.items;
  }

  matchingParentAccounts(): SchoolMemberRow[] {
    const email = this.portalGuardians.find(({ id }) => id === this.portalLinkForm.guardianId)?.email?.trim().toLowerCase();
    if (!email) return [];
    return this.members.filter(({ status, role, user }) => status === 'ACTIVE' && role.code === 'PARENT' && user.isActive !== false && user.email.trim().toLowerCase() === email);
  }

  parentAccountName(platformUserId: string): string {
    const member = this.members.find(({ user }) => user.id === platformUserId);
    return member ? `${member.user.firstName} ${member.user.lastName} (${member.user.email})` : 'Parent account';
  }

  async linkGuardian(): Promise<void> {
    if (!this.portalLinkForm.guardianId || !this.portalLinkForm.parentUserId) return;
    this.portalLinkSaving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/portal/admin/guardian-links', this.portalLinkForm));
      this.portalLinkForm = { guardianId: '', parentUserId: '' };
      await this.loadPortalGuardians();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'Parent access could not be granted.';
    } finally {
      this.portalLinkSaving = false;
      this.changes.markForCheck();
    }
  }

  async unlinkGuardian(linkId: string): Promise<void> {
    this.portalLinkSaving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.delete(`/portal/admin/guardian-links/${linkId}`));
      await this.loadPortalGuardians();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'Parent access could not be removed.';
    } finally {
      this.portalLinkSaving = false;
      this.changes.markForCheck();
    }
  }

  async reviewLeaveRequest(request: PortalLeaveRequest, status: 'APPROVED' | 'REJECTED'): Promise<void> {
    this.reviewingLeaveId = request.id;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/portal/admin/leave-requests/${request.id}/review`, {
        status,
        note: this.portalReviewNotes[request.id]?.trim() || undefined,
      }));
      await this.loadPortalLeaveRequests();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'The leave request could not be reviewed.';
    } finally {
      this.reviewingLeaveId = null;
      this.changes.markForCheck();
    }
  }

  async addMember(): Promise<void> {
    this.memberSaving = true;
    this.memberSuccess = '';
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/members', this.memberForm));
      this.memberForm = { email: '', firstName: '', lastName: '', roleCode: 'FINANCE_CLERK', initialPassword: '' };
      await this.loadMembers();
      this.memberSuccess = 'School member added. Share any new account password securely.';
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'The school member could not be added.';
    } finally {
      this.memberSaving = false;
      this.changes.markForCheck();
    }
  }

  private memberApiMessage(error: unknown): string | null {
    if (typeof error !== 'object' || error === null || !('error' in error)) return null;
    const body = error.error;
    return typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string' ? body.message : null;
  }

  preview(): void {
    if (!this.settings) return;
    this.branding.apply({
      schoolName: this.school?.name,
      browserTitle: this.settings.browserTitle,
      logoUrl: this.settings.logoUrl,
      faviconUrl: this.settings.faviconUrl,
      primaryColor: this.settings.primaryColor,
      secondaryColor: this.settings.secondaryColor,
      accentColor: this.settings.accentColor,
      backgroundColor: this.settings.backgroundColor,
      headerColor: this.settings.headerColor,
      sidebarColor: this.settings.sidebarColor,
      themeMode: this.settings.themeMode === 'DARK' ? 'dark' : 'light',
      defaultLanguage: this.settings.defaultLanguage === 'HI' ? 'hi' : 'en',
    });
  }

  async uploadLogo(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.settings) return;
    this.saving = true;
    this.saved = false;
    this.error = '';
    try {
      const data = new FormData();
      data.append('file', file);
      const result = await firstValueFrom(this.api.post<{ objectKey: string; url: string }>('/branding/logo', data));
      this.settings.logoUrl = result.url;
      this.preview();
      this.saved = true;
    } catch {
      this.error = 'Logo upload failed. Use a PNG, JPEG, or WebP image up to 3 MB.';
    } finally {
      this.saving = false;
      input.value = '';
      this.changes.markForCheck();
    }
  }

  async saveBranding(): Promise<void> {
    if (!this.settings) return;
    this.saving = true;
    this.saved = false;
    this.error = '';
    try {
      this.settings = await firstValueFrom(
        this.api.patch<SchoolBrandingData>('/branding', {
          browserTitle: this.settings.browserTitle,
          primaryColor: this.settings.primaryColor,
          secondaryColor: this.settings.secondaryColor,
          accentColor: this.settings.accentColor,
          backgroundColor: this.settings.backgroundColor,
          headerColor: this.settings.headerColor,
          sidebarColor: this.settings.sidebarColor,
          approvedFont: this.settings.approvedFont,
          defaultLanguage: this.settings.defaultLanguage,
          loginPageVariant: this.settings.loginPageVariant,
          themeMode: this.settings.themeMode,
        }),
      );
      this.preview();
      this.saved = true;
    } catch {
      this.error = 'Branding could not be saved. Check your school permissions and try again.';
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }
}
