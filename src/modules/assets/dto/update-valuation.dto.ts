import { IsNumber, IsOptional, IsString, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ToNumber, TrimOptional } from "@/common/decorators/trim.decorator";

export class UpdateValuationDto {
  @ApiProperty({ example: 4500000, description: "Nilai buku aktual barang terkini (diinput manual, 0 <= nilai <= harga perolehan)" })
  @ToNumber()
  @IsNumber({}, { message: "Nilai buku terkini harus berupa angka" })
  @Min(0, { message: "Nilai buku terkini tidak boleh bernilai negatif" })
  currentValue: number;

  @ApiPropertyOptional({ example: "Penurunan nilai fisik pasca-servis engsel layar", description: "Alasan penyesuaian nilai" })
  @TrimOptional()
  @IsString()
  @MaxLength(500, { message: "Catatan maksimal 500 karakter" })
  @IsOptional()
  notes?: string;
}
