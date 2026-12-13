import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

export class DirectoryQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @IsOptional() @IsString() @MaxLength(160) search = '';
}
export class SchoolsDirectoryQuery extends DirectoryQuery {
  @IsOptional() @IsIn(['PROVISIONING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED', 'FAILED']) status?: string;
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsString() @Matches(/^[A-Z0-9_-]{1,48}$/) moduleCode?: string;
}
export class AuditQuery extends DirectoryQuery {
  @IsOptional() @IsUUID() schoolId?: string;
}
export class SchoolAccessDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
}
export class MerchantDto {
  @IsIn(['CASHFREE', 'RAZORPAY']) provider!: string;
  @IsIn(['DRAFT', 'SUBMITTED', 'VERIFIED', 'NEEDS_ACTION']) stage!: string;
  @ValidateIf((o: MerchantDto) => o.stage === 'VERIFIED' || Boolean(o.merchantRef))
  @IsString() @Matches(/^[a-zA-Z0-9_-]{1,100}$/) merchantRef?: string;
}
export class DomainDto {
  @IsString() @MinLength(3) @MaxLength(253) hostname!: string;
}
export class SubscriptionTermDto {
  @IsIn(['TRIAL', 'ACTIVE']) status!: 'TRIAL' | 'ACTIVE';
  @IsDateString() version!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
}
export class CreateOperatorDto {
  @IsOptional() @IsIn(['SUPER_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_BILLING']) platformRole?: 'SUPER_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_BILLING';
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(320) email!: string;
  @IsString() @Matches(/\S/) @MaxLength(100) firstName!: string;
  @IsString() @Matches(/\S/) @MaxLength(100) lastName!: string;
  @IsString() @MinLength(16) @MaxLength(256) password!: string;
}
export class OperatorAccessDto {
  @IsBoolean() active!: boolean;
}

export class TrialDefaultDto {
  @IsInt() @Min(0) @Max(365) days!: number;
  @IsDateString() version!: string;
}

export class SettlementStatementDto {
  @IsString() @Matches(/^[A-Za-z0-9_.-]{1,100}$/) statementRef!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) statementDate!: string;
  @IsString() @Matches(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/) schoolAmount!: string;
  @IsString() @Matches(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/) platformFee!: string;
}
export class ConfirmTransferDto {
  @IsString() @Matches(/^[A-Za-z0-9_.-]{1,100}$/) transferRef!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) settledAt!: string;
}

export class SchoolInformationDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsDateString() version!: string;
  @IsIn(['PRIMARY', 'MIDDLE', 'HIGH', 'HIGHER_SECONDARY', '']) schoolType!: string;
  @IsString() @MaxLength(500) address!: string;
  @IsString() @MaxLength(120) state!: string;
  @IsString() @MaxLength(120) district!: string;
  @IsString() @Matches(/^(|\d{4,10})$/) pinCode!: string;
  @IsString() @Matches(/^(|\d{4}-\d{2})$/) academicSession!: string;
  @IsString() @Matches(/^(|[+0-9()\- ]{7,20})$/) adminMobile!: string;
}

export class PlanCatalogDto {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,63}$/) code!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @Matches(/^\d{1,10}(\.\d{1,2})?$/) monthlyPrice!: string;
  @IsString() @Matches(/^\d{1,10}(\.\d{1,2})?$/) halfYearlyPrice!: string;
  @IsString() @Matches(/^\d{1,10}(\.\d{1,2})?$/) annualPrice!: string;
  @IsInt() @Min(0) @Max(365) trialDays!: number;
  @IsInt() @Min(0) @Max(1000000) minimumStudentCount!: number;
  @IsInt() @Min(1) @Max(1000000) studentLimit!: number;
  @IsBoolean() isActive!: boolean;
  @IsOptional() @IsDateString() version?: string;
}

export class SchoolAdministratorDto {
  @IsDateString() version!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(320) email!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Matches(/\S/) @MaxLength(100) firstName!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Matches(/\S/) @MaxLength(100) lastName!: string;
}

export class OperatorRoleDto {
  @IsIn(['SUPER_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_BILLING']) platformRole!: 'SUPER_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_BILLING';
}
