import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class ResetPasswordDto {
  @ApiProperty({
    example: "Pgri7Baru#2026!",
    description: "Password baru pengguna (6-100 karakter, tidak boleh hanya spasi)",
  })
  @IsString()
  @IsNotEmpty({ message: "Password baru tidak boleh kosong" })
  @Matches(/\S/, { message: "Password baru tidak boleh hanya berisi spasi" })
  @MinLength(6, { message: "Password baru minimal 6 karakter" })
  @MaxLength(100, { message: "Password baru maksimal 100 karakter" })
  newPassword: string;
}
