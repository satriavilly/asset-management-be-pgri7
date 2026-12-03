import { IsNotEmpty, IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Trim } from "@/common/decorators/trim.decorator";

export class LoginDto {
  @ApiProperty({ example: "admin", description: "Username atau email terdaftar" })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Identifier (username/email) tidak boleh kosong" })
  @MaxLength(100, { message: "Identifier maksimal 100 karakter" })
  identifier: string;

  @ApiProperty({ example: "Pgri7Bdg#2026!", description: "Password akun" })
  @IsString()
  @MinLength(6, { message: "Password minimal 6 karakter" })
  @MaxLength(100, { message: "Password maksimal 100 karakter" })
  password: string;
}
