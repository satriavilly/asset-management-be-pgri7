import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MaintenanceType } from "@prisma/client";
import {
  ToOptionalNumber,
  Trim,
  TrimOptional,
} from "@/common/decorators/trim.decorator";

export class ReportDamageDto {
  @ApiProperty({ description: "ID AssetItem yang mengalami kerusakan" })
  @IsUUID()
  assetItemId: string;

  @ApiProperty({ example: "Layar monitor berkedip dan mati total saat dinyalakan", description: "Uraian gejala kerusakan" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Uraian gejala kerusakan tidak boleh kosong" })
  @MaxLength(1000, { message: "Uraian kerusakan maksimal 1000 karakter" })
  damageDescription: string;

  @ApiProperty({
    example: "https://aset.smppgri7bdg.sch.id/uploads/damage/img_01.jpg",
    description: "URL foto bukti kerusakan (http/https) atau Data URL gambar (data:image/...)",
  })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Foto bukti kerusakan tidak boleh kosong" })
  @Matches(/^(https?:\/\/|data:image\/|\/)/i, {
    message: "Foto bukti kerusakan harus berupa URL http(s) atau gambar base64 yang valid",
  })
  damagePhotoUrl: string;
}

export class TriageMaintenanceDto {
  @ApiPropertyOptional({ enum: MaintenanceType, example: MaintenanceType.SELF })
  @ValidateIf((o) => !o.escalateToDisposal)
  @IsEnum(MaintenanceType, {
    message: "Jenis pemeliharaan (SELF atau VENDOR) wajib diisi jika tidak dieskalasi ke pemusnahan",
  })
  maintenanceType?: MaintenanceType;

  @ApiPropertyOptional({ example: "CV. Citra Komputer Bandung", description: "Nama vendor/bengkel servis" })
  @TrimOptional()
  @IsString()
  @MaxLength(100, { message: "Nama vendor maksimal 100 karakter" })
  @IsOptional()
  vendorName?: string;

  @ApiPropertyOptional({ example: 350000, description: "Estimasi / realisasi biaya perbaikan (Rp)" })
  @ToOptionalNumber()
  @IsNumber({}, { message: "Biaya pemeliharaan harus berupa angka" })
  @Min(0, { message: "Biaya pemeliharaan tidak boleh bernilai negatif" })
  @IsOptional()
  cost?: number;

  @ApiPropertyOptional({ example: false, description: "Tandai jika kerusakan parah dan dialihkan ke pemusnahan aset" })
  @IsBoolean()
  @IsOptional()
  escalateToDisposal?: boolean;
}

export class CompleteMaintenanceDto {
  @ApiPropertyOptional({ example: 350000, description: "Realisasi biaya perbaikan akhir (Rp, minimal 0)" })
  @ToOptionalNumber()
  @IsNumber({}, { message: "Realisasi biaya harus berupa angka" })
  @Min(0, { message: "Realisasi biaya pemeliharaan tidak boleh bernilai negatif" })
  @IsOptional()
  cost?: number;
}
