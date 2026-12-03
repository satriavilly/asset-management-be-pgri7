import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { AssetCondition } from "@prisma/client";
import { Trim } from "@/common/decorators/trim.decorator";

export class CreateAuditSessionDto {
  @ApiProperty({ example: "Audit Fisik Semester Ganjil 2026/2027", description: "Nama sesi stock opname" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nama sesi stock opname tidak boleh kosong" })
  @MaxLength(100, { message: "Nama sesi maksimal 100 karakter" })
  sessionName: string;

  @ApiProperty({ example: 2026, description: "Tahun periode audit" })
  @IsInt()
  @Min(2020)
  @Max(2100)
  auditYear: number;

  @ApiProperty({ example: "2026-11-10", description: "Tanggal mulai pelaksanaan audit (YYYY-MM-DD)" })
  @IsDateString()
  startDate: string;
}

export class ScanAuditItemDto {
  @ApiProperty({ description: "ID AssetItem (UUID) yang di-scan atau Kode Inventaris (misal C.01.001.PGRI7.2026)" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Kode inventaris atau ID aset tidak boleh kosong" })
  @MaxLength(100, { message: "Identifier aset maksimal 100 karakter" })
  assetIdentifier: string; // can be UUID or inventoryCode

  @ApiProperty({ description: "ID Ruangan tempat auditor sedang berdiri/memindai" })
  @IsUUID()
  scannedRoomId: string;

  @ApiProperty({ enum: AssetCondition, example: AssetCondition.GOOD })
  @IsEnum(AssetCondition)
  physicalCondition: AssetCondition;
}
