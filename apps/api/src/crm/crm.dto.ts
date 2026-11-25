import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { leadStages, priorities, appointmentStages } from './crm.rules.js';
export class CrmQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(leadStages) status?: string;
  @IsOptional() @IsIn(priorities) priority?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() assignedStaffId?: string;
  @IsOptional() @IsIn(['true', 'false']) unassigned?: string;
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  from?: string;
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  to?: string;
  @IsOptional()
  @IsIn(['created_at', 'updated_at', 'name', 'lead_status', 'priority'])
  sort = 'created_at';
  @IsOptional() @IsIn(['asc', 'desc']) direction = 'desc';
  @IsOptional() @IsIn(appointmentStages) appointmentStatus?: string;
  @IsOptional()
  @IsIn(['OPEN', 'COMPLETED', 'CANCELLED', 'OVERDUE'])
  taskStatus?: string;
}
export class VersionDto {
  @IsInt() @Min(1) version!: number;
}
export class LeadEditDto extends VersionDto {
  @IsString() @Length(2, 100) @Matches(/\S/) name!: string;
  @ValidateIf((_o, v) => v !== null && v !== '')
  @IsEmail()
  @MaxLength(254)
  email!: string | null;
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(40)
  @Matches(/^[+\d ()-]*$/)
  phone!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() projectId!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() unitId!: string | null;
  @IsString() @Length(2, 80) @Matches(/^[a-z][a-z0-9_-]+$/) source!: string;
  @IsIn(priorities) priority!: string;
  @IsString() @MaxLength(4000) requirements!: string;
}
export class LeadCreateDto {
  @IsString() @Length(2, 100) @Matches(/\S/) name!: string;
  @ValidateIf((_o, v) => v !== null && v !== '')
  @IsEmail()
  @MaxLength(254)
  email!: string | null;
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(40)
  @Matches(/^[+\d ()-]*$/)
  phone!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() projectId!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() unitId!: string | null;
  @IsString() @Length(2, 80) @Matches(/^[a-z][a-z0-9_-]+$/) source!: string;
  @IsIn(priorities) priority!: string;
  @IsString() @MaxLength(4000) requirements!: string;
  @Equals(true) consent!: boolean;
  @IsString() @Length(5, 500) consentProvenance!: string;
  @IsUUID() requestKey!: string;
}
export class StageDto extends VersionDto {
  @IsIn(leadStages) status!: string;
  @ValidateIf((_o, v) => v !== null) @IsUUID() lossReasonId!: string | null;
  @IsString() @MaxLength(1000) note!: string;
}
export class AssignDto extends VersionDto {
  @ValidateIf((_o, v) => v !== null) @IsUUID() staffId!: string | null;
}
export class BulkItemDto extends VersionDto {
  @IsUUID() id!: string;
}
export class BulkLeadDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => BulkItemDto)
  items!: BulkItemDto[];
  @ValidateIf((_o, v) => v !== null) @IsIn(leadStages) status!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsIn(priorities) priority!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() lossReasonId!: string | null;
}
export class ActivityDto {
  @IsIn(['call', 'meeting', 'note', 'contact']) kind!: string;
  @IsString() @Length(2, 3000) @Matches(/\S/) body!: string;
}
export class FollowUpDto {
  @IsString() @Length(2, 160) title!: string;
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  dueAt!: string;
}
export class TaskStateDto extends VersionDto {
  @IsIn(['COMPLETED', 'CANCELLED']) status!: string;
  @IsString() @MaxLength(1000) note!: string;
}
export class TaskRescheduleDto extends FollowUpDto {
  @IsInt() @Min(1) version!: number;
}
export class AppointmentCreateDto {
  @IsUUID() leadId!: string;
  @IsString() @MaxLength(2000) notes!: string;
}
export class ScheduleDto extends VersionDto {
  @IsUUID() staffId!: string;
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  startsAt!: string;
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  endsAt!: string;
  @IsString() @MaxLength(2000) notes!: string;
}
export class AppointmentStateDto extends VersionDto {
  @IsIn(appointmentStages) status!: string;
  @IsString() @MaxLength(2000) notes!: string;
}
export class CrmSettingsDto extends VersionDto {
  @IsString() @Length(3, 80) timeZone!: string;
  @ValidateIf((_o, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(36500)
  retentionDays!: number | null;
}
export class LossReasonDto {
  @IsString() @Length(2, 160) @Matches(/\S/) name!: string;
  @IsBoolean() active!: boolean;
}
