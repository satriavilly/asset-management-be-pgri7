import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ToNumber, Trim, TrimOptional } from "@/common/decorators/trim.decorator";

export class ProcurementItemInputDto {
  @ApiProperty({ description: "ID Master Barang" })
  @IsUUID()
  itemId: string;

  @ApiProperty({ example: 10, description: "Jumlah unit barang yang dibeli" })
  @ToNumber()
  @IsInt()
  @Min(1, { message: "Jumlah unit minimal 1" })
  @Max(500, { message: "Jumlah unit maksimal 500 per item pengadaan" })
  quantity: number;

  @ApiProperty({ example: 7500000, description: "Harga perolehan satuan (Rp)" })
  @ToNumber()
  @IsNumber({}, { message: "Harga satuan harus berupa angka" })
  @Min(0, { message: "Harga satuan tidak boleh bernilai negatif" })
  unitPrice: number;

  @ApiPropertyOptional({
    example: "a1b2c3d4-e5f6-7890-abcd-1234567890ab",
    nullable: true,
    description: "ID Ruangan penempatan awal fisik barang (opsional, dapat dikosongkan untuk Tanah/Bangunan atau aset belum ditempatkan)",
  })
  @TrimOptional()
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsUUID()
  @IsOptional()
  targetRoomId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    example: ["SN-2026-001", "SN-2026-002"],
    description: "Daftar nomor seri masing-masing unit aset",
  })
  @IsArray()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  @IsOptional()
  serialNumbers?: string[];

  @ApiPropertyOptional({
    example: "https://aset.smppgri7bdg.sch.id/uploads/assets/laptop-01.jpg",
    description: "URL foto fisik barang (wajib skema http:// atau https://)",
  })
  @TrimOptional()
  @IsUrl(
    { protocols: ["http", "https"], require_protocol: true },
    { message: "URL foto harus berupa tautan http:// atau https:// yang valid" },
  )
  @IsOptional()
  photoUrl?: string;
}

export class CreateProcurementDto {
  @ApiProperty({ example: "PROC/2026/XI/001", description: "Nomor faktur / referensi pengadaan" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nomor pengadaan tidak boleh kosong" })
  @MaxLength(50, { message: "Nomor pengadaan maksimal 50 karakter" })
  procurementNo: string;

  @ApiProperty({ description: "ID Sumber Dana (BOS, RMP, Swadaya, Hibah)" })
  @IsUUID()
  fundingSourceId: string;

  @ApiProperty({ example: "2026-11-10", description: "Tanggal realisasi pengadaan (YYYY-MM-DD, tidak boleh di masa depan)" })
  @IsDateString()
  procurementDate: string;

  @ApiPropertyOptional({ example: "BAST/2026/042", description: "Nomor Berita Acara Serah Terima" })
  @TrimOptional()
  @IsString()
  @MaxLength(100, { message: "Nomor BAST maksimal 100 karakter" })
  @IsOptional()
  receiptBastNo?: string;

  @ApiProperty({ type: [ProcurementItemInputDto], description: "Daftar rincian item pengadaan" })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ProcurementItemInputDto)
  items: ProcurementItemInputDto[];
}
