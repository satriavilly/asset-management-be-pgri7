import { Transform } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Trim, TrimNullable } from "@/common/decorators/trim.decorator";

const parseNullableInt = ({ value }: { value: unknown }) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    return Number.isNaN(parsed) ? value : parsed;
  }
  return value;
};

export class UpdateSubCategoryDto {
  @ApiPropertyOptional({ example: "c2c5c962-d3d0-40e1-bbcb-123456789abc", description: "ID Kategori induk" })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({ example: "09", description: "Kode sub-kategori (unik per kategori)" })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5)
  @IsOptional()
  code?: string;

  @ApiPropertyOptional({ example: "Kamera CCTV", description: "Nama sub-kategori" })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    example: "Perangkat kamera pengawas dan DVR sekolah",
    nullable: true,
    description: "Keterangan / deskripsi sub-kategori",
  })
  @TrimNullable()
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @IsOptional()
  description?: string | null;

  @ApiPropertyOptional({
    example: 5,
    nullable: true,
    description: "Umur aset / masa manfaat standar dalam satuan tahun (isi null untuk tanpa batas seperti Tanah)",
  })
  @Transform(parseNullableInt)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsInt({ message: "Umur aset harus berupa bilangan bulat (tahun)" })
  @Min(1, { message: "Umur aset minimal 1 tahun" })
  @Max(100, { message: "Umur aset maksimal 100 tahun" })
  @IsOptional()
  usefulLifeYears?: number | null;
}
