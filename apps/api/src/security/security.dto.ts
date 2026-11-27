import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
export class ProofDto {
  @IsString() @Length(1, 200) password!: string;
  @IsOptional() @IsString() @Length(6, 64) code?: string;
}
export class CodeDto {
  @IsString() @Length(6, 64) code!: string;
}
export class PasswordChangeDto extends ProofDto {
  @IsString() @Length(15, 72) newPassword!: string;
}
export class RecoveryAddressDto extends ProofDto {
  @IsEmail() @MaxLength(254) email!: string;
}
export class RecoveryRequestDto {
  @IsString() @Length(3, 64) username!: string;
}
export class RecoveryUseDto {
  @IsString() @Length(64, 64) token!: string;
  @IsIn(['verify-email', 'reset-password']) purpose!: string;
  @IsOptional() @IsString() @Length(15, 72) newPassword?: string;
  @IsOptional() @IsString() @Length(6, 64) code?: string;
}
export class AssistedRequestDto extends ProofDto {
  @IsUUID() targetId!: string;
  @IsIn(['MFA_RESET', 'PASSWORD_RECOVERY']) kind!: string;
  @IsString() @Length(10, 500) verification!: string;
  @IsString() @Length(10, 1000) reason!: string;
}
export class ApprovalDto extends ProofDto {
  @IsBoolean() approve!: boolean;
}
export class PrivacyRequestDto extends ProofDto {
  @IsIn(['EXPORT', 'ANONYMIZE']) kind!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(10, 500) verification!: string;
  @IsString() @Length(10, 1000) reason!: string;
}
export class PolicyDto extends ProofDto {
  @IsInt() @Min(1) version!: number;
  @ValidateIf((_o, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(36500)
  retentionDays!: number | null;
  @IsString() @Length(10, 1000) reference!: string;
  @Equals(true) legallyApproved!: boolean;
}
