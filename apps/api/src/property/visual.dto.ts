import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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

export class VisualMappingDto {
  @IsIn(['building', 'floor', 'unit']) kind!: 'building' | 'floor' | 'unit';
  @IsUUID() id!: string;
  @IsString() @Length(1, 100) @Matches(/^[A-Za-z0-9_.-]+$/) node!: string;
}
export class VisualizationDto {
  @IsInt() @Min(0) version!: number;
  @ValidateIf((_o, v) => v !== null) @IsUUID() modelAssetId!: string | null;
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => VisualMappingDto)
  mappings!: VisualMappingDto[];
  @IsString() @MaxLength(2000) description!: string;
  @IsBoolean() visible!: boolean;
}
export class VisualFloorDto {
  @IsUUID() buildingId!: string;
  @IsInt() @Min(-20) @Max(300) level!: number;
  @IsString() @Length(1, 80) label!: string;
  @ValidateIf((_o, v) => v !== null) @IsUUID() planId!: string | null;
  @IsBoolean() visible!: boolean;
}
export class PanoramaDto {
  @IsUUID() assetId!: string;
  @IsString() @Length(2, 120) title!: string;
  @IsString() @MaxLength(2000) description!: string;
  @IsInt() @Min(0) @Max(10000) position!: number;
  @IsBoolean() visible!: boolean;
}
export class VisualUnitsQuery {
  @IsOptional() @IsString() @MaxLength(80) type?: string;
  @IsOptional() @IsUUID() unitId?: string;
  @IsOptional() @IsUUID() buildingId?: string;
  @IsOptional() @IsUUID() floorId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
