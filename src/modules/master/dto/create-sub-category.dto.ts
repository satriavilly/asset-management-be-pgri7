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
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trim, TrimOptional } from "@/common/decorators/trim.decorator";

const parseOptionalInt = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    const parsed = Number(trimmed);
    return Number.isNaN(parsed) ? value : parsed;
  }
  return value;
};

export class CreateSubCategoryDto {
  @ApiProperty({ example: "c2c5c962-d3d0-40e1-bbcb-123456789abc", description: "ID Kategori induk" })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ example: "09", description: "Kode sub-kategori (unik per kategori, misal 01, 02)" })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5)
  code: string;

  @ApiProperty({ example: "Kamera CCTV", description: "Nama sub-kategori" })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    example: "Perangkat kamera pengawas dan DVR sekolah",
    description: "Keterangan / deskripsi sub-kategori",
  })
  @TrimOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: 5,
    description: "Umur aset / masa manfaat standar dalam satuan tahun (opsional, misal 5 untuk Kursi/Laptop)",
  })
  @Transform(parseOptionalInt)
  @IsInt({ message: "Umur aset harus berupa bilangan bulat (tahun)" })
  @Min(1, { message: "Umur aset minimal 1 tahun" })
  @Max(100, { message: "Umur aset maksimal 100 tahun" })
  @IsOptional()
  usefulLifeYears?: number;
}
