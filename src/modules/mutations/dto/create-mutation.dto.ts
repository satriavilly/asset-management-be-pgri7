import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Trim } from "@/common/decorators/trim.decorator";

export class CreateMutationDto {
  @ApiProperty({ example: "MUT/2026/XI/001", description: "Nomor Berita Acara Mutasi" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nomor mutasi tidak boleh kosong" })
  @MaxLength(50, { message: "Nomor mutasi maksimal 50 karakter" })
  mutationNo: string;

  @ApiProperty({ description: "ID AssetItem yang akan dipindahkan" })
  @IsUUID()
  assetItemId: string;

  @ApiProperty({ description: "ID Ruangan tujuan pemindahan" })
  @IsUUID()
  toRoomId: string;

  @ApiProperty({ example: "Kebutuhan proyektor tambahan untuk ruang Lab Bahasa", description: "Alasan mutasi aset" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Alasan mutasi tidak boleh kosong" })
  @MaxLength(500, { message: "Alasan mutasi maksimal 500 karakter" })
  reason: string;
}

export class ReviewMutationDto {
  @ApiProperty({ example: true, description: "Setujui (true) atau tolak (false) permohonan mutasi" })
  @IsBoolean({ message: "Field approve harus berupa boolean (true/false)" })
  approve: boolean;

  @ApiPropertyOptional({ example: false, description: "Langsung selesaikan pemindahan fisik jika disetujui" })
  @IsBoolean()
  @IsOptional()
  executeImmediately?: boolean;
}
