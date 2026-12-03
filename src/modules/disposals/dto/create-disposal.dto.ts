import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { DisposalMethod, DisposalReason } from "@prisma/client";
import { Trim } from "@/common/decorators/trim.decorator";

export class CreateDisposalDto {
  @ApiProperty({ example: "BAST-HAPUS/2026/XI/001", description: "Nomor resmi Berita Acara Pemusnahan Aset" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nomor berita acara pemusnahan tidak boleh kosong" })
  @MaxLength(50, { message: "Nomor berita acara maksimal 50 karakter" })
  disposalNo: string;

  @ApiProperty({ description: "ID AssetItem yang akan dimusnahkan/dihapus" })
  @IsUUID()
  assetItemId: string;

  @ApiProperty({ example: "2026-11-10", description: "Tanggal eksekusi pemusnahan fisik (YYYY-MM-DD)" })
  @IsDateString()
  disposalDate: string;

  @ApiProperty({ enum: DisposalMethod, example: DisposalMethod.SCRAP_DESTROY })
  @IsEnum(DisposalMethod)
  disposalMethod: DisposalMethod;

  @ApiProperty({ enum: DisposalReason, example: DisposalReason.DAMAGED_BEYOND_REPAIR })
  @IsEnum(DisposalReason)
  reason: DisposalReason;

  @ApiProperty({ example: "Drs. Maman Sutarman", description: "Nama Saksi 1 (Wakil Kepala Sekolah / Guru Senior)" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nama Saksi 1 tidak boleh kosong" })
  @MaxLength(100, { message: "Nama Saksi 1 maksimal 100 karakter" })
  witness1Name: string;

  @ApiProperty({ example: "Wakil Kepala Sekolah Bidang Kurikulum", description: "Jabatan Saksi 1" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Jabatan Saksi 1 tidak boleh kosong" })
  @MaxLength(100, { message: "Jabatan Saksi 1 maksimal 100 karakter" })
  witness1Role: string;

  @ApiProperty({ example: "Hj. Endang Rahayu", description: "Nama Saksi 2 (Staf Tata Usaha / Perwakilan Komite)" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nama Saksi 2 tidak boleh kosong" })
  @MaxLength(100, { message: "Nama Saksi 2 maksimal 100 karakter" })
  witness2Name: string;

  @ApiProperty({ example: "Kepala Tata Usaha SMP PGRI 7", description: "Jabatan Saksi 2" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Jabatan Saksi 2 tidak boleh kosong" })
  @MaxLength(100, { message: "Jabatan Saksi 2 maksimal 100 karakter" })
  witness2Role: string;

  @ApiProperty({
    example: "https://aset.smppgri7bdg.sch.id/uploads/disposal/bast_doc_001.pdf",
    description: "URL scan dokumen BAST bertanda tangan & foto pemusnahan (wajib http:// atau https://)",
  })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "URL dokumen bukti BAST tidak boleh kosong" })
  @IsUrl(
    { protocols: ["http", "https"], require_protocol: true },
    { message: "URL dokumen bukti harus berupa tautan http:// atau https:// yang valid" },
  )
  evidenceDocUrl: string;
}
