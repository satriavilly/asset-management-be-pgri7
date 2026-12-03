import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { UsersService } from "./users.service";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { Roles } from "@/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";

@ApiTags("User Management")
@Controller("users")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({
    summary: "Daftar akun pengguna (Admin: lengkap; Sarpras: data minimal non-PII untuk pilihan PIC Ruangan)",
  })
  @ApiQuery({ name: "role", enum: UserRole, required: false })
  getUsers(
    @CurrentUser("role") requesterRole: UserRole,
    @Query("role") role?: UserRole,
  ) {
    return this.usersService.getUsers(role, requesterRole);
  }

  @Get(":id")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({ summary: "Detail akun pengguna & ruangan yang diampunya" })
  getUserById(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser("role") requesterRole: UserRole,
  ) {
    return this.usersService.getUserById(id, requesterRole);
  }

  @Patch(":id/toggle-active")
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: "Aktifkan / Nonaktifkan status akun (Khusus Admin)" })
  toggleUserActive(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser("id") currentUserId: string,
  ) {
    return this.usersService.toggleUserActive(id, currentUserId);
  }

  @Patch(":id/reset-password")
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: "Reset password akun pengguna oleh Admin dari menu Pengaturan" })
  resetPassword(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ResetPasswordDto,
  ) {
    return this.usersService.resetPassword(id, dto.newPassword);
  }
}
