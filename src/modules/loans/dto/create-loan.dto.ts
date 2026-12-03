import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AssetCondition, BorrowerType } from "@prisma/client";
import {
  PHONE_REGEX,
  ToOptionalNumber,
  Trim,
  TrimOptional,
} from "@/common/decorators/trim.decorator";

export class CreateLoanDto {
  @ApiProperty({ example: "LOAN/2026/XI/001", description: "Nomor registrasi peminjaman" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nomor peminjaman tidak boleh kosong" })
  @MaxLength(50, { message: "Nomor peminjaman maksimal 50 karakter" })
  loanNo: string;

  @ApiProperty({ enum: BorrowerType, example: BorrowerType.INTERNAL })
  @IsEnum(BorrowerType)
  borrowerType: BorrowerType;

  @ApiPropertyOptional({ description: "ID User jika peminjam adalah guru/staf internal" })
  @TrimOptional()
  @IsUUID()
  @IsOptional()
  borrowerUserId?: string;

  @ApiProperty({ example: "Drs. Ahmad Hidayat", description: "Nama lengkap peminjam" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nama peminjam tidak boleh kosong" })
  @MaxLength(100, { message: "Nama peminjam maksimal 100 karakter" })
  borrowerName: string;

  @ApiProperty({ example: "081234567890", description: "Nomor HP aktif peminjam (8-15 digit angka)" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nomor HP peminjam tidak boleh kosong" })
  @MaxLength(25, { message: "Nomor HP peminjam maksimal 25 karakter" })
  @Matches(PHONE_REGEX, {
    message: "Format nomor HP peminjam tidak valid (wajib mengandung 8-15 digit angka)",
  })
  borrowerPhone: string;

  @ApiPropertyOptional({ example: "3273123456780001", description: "NIK/KTP jika peminjam pihak luar" })
  @TrimOptional()
  @IsString()
  @MaxLength(50, { message: "Nomor identitas/KTP maksimal 50 karakter" })
  @IsOptional()
  borrowerIdCard?: string;

  @ApiProperty({ example: "2026-11-15", description: "Tanggal mulai pinjam (YYYY-MM-DD)" })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: "2026-11-17", description: "Rencana tanggal pengembalian (YYYY-MM-DD)" })
  @IsDateString()
  expectedReturnDate: string;

  @ApiProperty({ example: "Kegiatan Pelatihan Guru Matematika se-Kecamatan", description: "Keperluan peminjaman" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Keperluan peminjaman tidak boleh kosong" })
  @MaxLength(500, { message: "Keperluan peminjaman maksimal 500 karakter" })
  purpose: string;

  @ApiProperty({ type: [String], description: "Daftar ID fisik AssetItem yang dipinjam" })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID("4", { each: true })
  assetItemIds: string[];
}

export class VerifyLoanDto {
  @ApiProperty({ example: true, description: "Setujui (true) atau tolak (false) permohonan peminjaman" })
  @IsBoolean({ message: "Field approve harus berupa boolean (true/false)" })
  approve: boolean;
}

export class ReturnLoanItemConditionDto {
  @ApiProperty({ description: "UUID AssetItem" })
  @IsUUID()
  assetItemId: string;

  @ApiProperty({ enum: AssetCondition, example: AssetCondition.GOOD })
  @IsEnum(AssetCondition)
  conditionAfter: AssetCondition;
}

export class ReturnLoanDto {
  @ApiPropertyOptional({ example: 250000, description: "Nominal sanksi / denda ganti rugi (Rp) jika aset rusak atau hilang" })
  @ToOptionalNumber()
  @IsNumber()
  @Min(0, { message: "Nominal denda tidak boleh bernilai negatif" })
  @IsOptional()
  penaltyAmount?: number;

  @ApiPropertyOptional({ example: "Ada lecet pada bodi belakang proyektor", description: "Catatan sanksi atau denda ganti rugi" })
  @TrimOptional()
  @IsString()
  @MaxLength(500, { message: "Catatan sanksi maksimal 500 karakter" })
  @IsOptional()
  penaltyNotes?: string;

  @ApiPropertyOptional({
    type: [ReturnLoanItemConditionDto],
    description: "Rincian kondisi fisik saat dikembalikan per asset_item_id",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnLoanItemConditionDto)
  @IsOptional()
  itemConditions?: ReturnLoanItemConditionDto[];
}
