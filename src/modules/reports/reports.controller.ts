import { Controller, Get, Param, ParseUUIDPipe, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ReportsService } from "./reports.service";
import { Response } from "express";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";
import { Roles } from "@/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";

@ApiTags("Dashboard & Reports")
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get("dashboard/executive")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK, UserRole.GURU)
  @ApiOperation({ summary: "Metrik ringkasan eksekutif postur aset sekolah (Read Only, terblokir untuk EKSTERNAL)" })
  getExecutiveDashboard() {
    return this.reportsService.getExecutiveDashboard();
  }

  @Get("reports/buku-induk/excel")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK)
  @ApiOperation({ summary: "Ekspor Buku Induk Inventaris lengkap ke format Microsoft Excel (.xlsx)" })
  exportBukuIndukExcel(@Res() res: Response) {
    return this.reportsService.exportBukuIndukExcel(res);
  }

  @Get("reports/dir/:roomId")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK, UserRole.GURU)
  @ApiOperation({ summary: "Ambil lembar Daftar Inventaris Ruangan (DIR) per ruangan" })
  getDirReport(@Param("roomId", ParseUUIDPipe) roomId: string) {
    return this.reportsService.getDirReport(roomId);
  }
}
