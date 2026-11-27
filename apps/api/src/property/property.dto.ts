import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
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
} from 'class-validator';

export class PropertyQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional()
  @IsIn(['Residential', 'Commercial', 'Mixed-use', 'Construction'])
  category?: string;
  @IsOptional() @IsIn(['draft', 'published', 'archived']) publication?: string;
  @IsOptional() @IsString() @MaxLength(80) type?: string;
  @IsOptional()
  @IsIn(['Demo', 'Available', 'Reserved', 'Sold', 'Withdrawn'])
  status?: string;
  @IsOptional() @IsIn(['identifier', 'area', 'status', 'created_at']) sort =
    'identifier';
  @IsOptional() @IsIn(['asc', 'desc']) direction = 'asc';
}
export class ProjectDto {
  @IsString() @Length(2, 120) @Matches(/\S/) name!: string;
  @IsString()
  @Length(3, 100)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;
  @IsIn(['Residential', 'Commercial', 'Mixed-use', 'Construction'])
  category!: string;
  @IsIn(['Concept', 'Planning', 'Construction', 'Completed']) status!: string;
  @IsBoolean() demo!: boolean;
  @IsString() @Length(2, 100) type!: string;
  @IsString() @MaxLength(200) tagline!: string;
  @IsString() @Length(10, 6000) description!: string;
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(180, { each: true })
  highlights!: string[];
  @IsString() @MaxLength(180) location!: string;
  @IsBoolean() locationVerified!: boolean;
  @IsString() @MaxLength(6000) internalNotes!: string;
  @IsOptional() @IsUUID() coverAssetId?: string | null;
  @IsOptional() @IsBoolean() hideReferenceGallery?: boolean;
}
export class PublicationDto {
  @IsIn(['draft', 'published', 'archived']) publication!: string;
}
export class AssignmentDto {
  @IsUUID() staffId!: string;
  @IsBoolean() assigned!: boolean;
}
export class BuildingDto {
  @IsString() @Length(1, 100) @Matches(/\S/) name!: string;
  @IsString() @Length(1, 40) @Matches(/^[A-Za-z0-9_.-]+$/) identifier!: string;
  @IsString() @Length(1, 80) type!: string;
  @IsString() @MaxLength(80) designation!: string;
  @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(300) floors!:
    number | null;
  @IsString() @MaxLength(3000) description!: string;
  @IsIn(['Planning', 'Construction', 'Completed', 'On hold']) status!: string;
  @IsInt() @Min(0) @Max(10000) position!: number;
  @IsBoolean() visible!: boolean;
}
export class UnitDto {
  @IsString() @Length(1, 60) @Matches(/\S/) identifier!: string;
  @ValidateIf((_o, v) => v !== null) @IsUUID() buildingId!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsUUID() floorPlanId!: string | null;
  @ValidateIf((_o, v) => v !== null) @IsInt() @Min(-20) @Max(300) floor!:
    number | null;
  @IsString() @Length(2, 80) type!: string;
  @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(30) bedrooms!:
    number | null;
  @IsInt() @Min(1) @Max(100000000) area!: number;
  @IsIn(['sq ft', 'sq m', 'sq yd', 'marla', 'kanal', 'acre'])
  measurement!: string;
  @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(2147483647) price!:
    number | null;
  @ValidateIf((_o, v) => v !== null) @Matches(/^[A-Z]{3}$/) currency!:
    string | null;
  @IsIn(['Demo', 'Available', 'Reserved', 'Sold', 'Withdrawn']) status!: string;
  @IsString() @MaxLength(3000) description!: string;
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  amenities!: string[];
  @IsString() @MaxLength(3000) specifications!: string;
  @IsBoolean() visible!: boolean;
}
export class BulkUnitDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
  @IsIn(['Demo', 'Available', 'Reserved', 'Sold', 'Withdrawn']) status!: string;
  @IsBoolean() visible!: boolean;
}
export class AmenityDto {
  @IsString() @Length(2, 100) @Matches(/\S/) name!: string;
}
export class PlanDto {
  @IsString() @Length(2, 120) name!: string;
  @IsUUID() assetId!: string;
  @IsBoolean() visible!: boolean;
}
export class MediaMetaDto {
  @IsString() @Length(2, 250) @Matches(/\S/) alt!: string;
  @IsString() @MaxLength(500) caption!: string;
  @IsString() @Length(3, 500) license!: string;
  @IsIn([
    'gallery',
    'construction',
    'floor-plan',
    'brochure',
    'model',
    'panorama',
  ])
  kind!: string;
  @IsBoolean() visible!: boolean;
  @IsInt() @Min(0) @Max(10000) position!: number;
}
export class UploadDto extends MediaMetaDto {
  @IsString() @Length(1, 150) filename!: string;
  @IsIn([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'model/gltf-binary',
  ])
  mime!: string;
  @IsString() @MaxLength(8400000) data!: string;
}
export class ProgressDto {
  @IsString() @Length(2, 160) title!: string;
  @IsString() @Length(5, 3000) description!: string;
  @IsDateString({ strict: true }) date!: string;
  @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(100) percent!:
    number | null;
  @IsIn(['Planned', 'In progress', 'Completed', 'On hold']) status!: string;
  @IsBoolean() visible!: boolean;
  @ValidateIf((_o, v) => v !== null) @IsUUID() assetId!: string | null;
}
