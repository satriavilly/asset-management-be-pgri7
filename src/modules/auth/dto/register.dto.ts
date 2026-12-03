import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import {
  PHONE_REGEX,
  Trim,
  TrimOptional,
} from "@/common/decorators/trim.decorator";

export class RegisterDto {
  @ApiProperty({ example: "guru_ipa" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Username tidak boleh kosong" })
  @MaxLength(50, { message: "Username maksimal 50 karakter" })
  username: string;

  @ApiProperty({ example: "guru.ipa@smppgri7bdg.sch.id" })
  @Trim()
  @IsEmail({}, { message: "Format email tidak valid" })
  @MaxLength(100, { message: "Email maksimal 100 karakter" })
  email: string;

  @ApiProperty({ example: "Rahasia#123" })
  @IsString()
  @IsNotEmpty({ message: "Password tidak boleh kosong" })
  @Matches(/\S/, { message: "Password tidak boleh hanya berisi spasi" })
  @MinLength(6, { message: "Password minimal 6 karakter" })
  @MaxLength(100, { message: "Password maksimal 100 karakter" })
  password: string;

  @ApiProperty({ example: "Siti Nurhaliza, S.Pd" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Nama lengkap tidak boleh kosong" })
  @MaxLength(100, { message: "Nama lengkap maksimal 100 karakter" })
  fullName: string;

  @ApiPropertyOptional({ example: "198501012010012001" })
  @TrimOptional()
  @IsString()
  @MaxLength(50, { message: "NIP/NUPTK maksimal 50 karakter" })
  @IsOptional()
  nipNuptk?: string;

  @ApiPropertyOptional({ example: "081234567890" })
  @TrimOptional()
  @IsString()
  @MaxLength(25, { message: "Nomor telepon maksimal 25 karakter" })
  @Matches(PHONE_REGEX, {
    message: "Format nomor telepon tidak valid (wajib mengandung 8-15 digit angka)",
  })
  @IsOptional()
  phoneNumber?: string;

  @ApiProperty({ enum: UserRole, default: UserRole.GURU })
  @IsEnum(UserRole)
  role: UserRole;
}
