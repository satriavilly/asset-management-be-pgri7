import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { LoansService } from "./loans.service";
import { AssetsService } from "../assets/assets.service";
import { CreateLoanDto, ReturnLoanDto, VerifyLoanDto } from "./dto/create-loan.dto";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { Roles } from "@/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";

@ApiTags("Loans")
@Controller("loans")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class LoansController {
  constructor(
    private loansService: LoansService,
    private assetsService: AssetsService,
  ) {}

  @Get("available-assets")
  @Roles(
    UserRole.ADMIN,
    UserRole.SARPRAS,
    UserRole.KEPSEK,
    UserRole.GURU,
    UserRole.EKSTERNAL,
  )
  @ApiOperation({
    summary: "Daftar aset tersedia (proyeksi non-finansial) untuk pilihan form peminjaman",
  })
  @ApiQuery({ name: "search", required: false, description: "Cari kode inventaris, nama, atau merek barang" })
  @ApiQuery({ name: "roomId", required: false, description: "Filter per ruangan" })
  @ApiQuery({ name: "categoryId", required: false, description: "Filter per kategori utama" })
  getAvailableAssets(
    @Query("search") search?: string,
    @Query("roomId") roomId?: string,
    @Query("categoryId") categoryId?: string,
  ) {
    return this.assetsService.getLoanableAssets({ search, roomId, categoryId });
  }

  @Get("check-availability")
  @Roles(
    UserRole.ADMIN,
    UserRole.SARPRAS,
    UserRole.KEPSEK,
    UserRole.GURU,
    UserRole.EKSTERNAL,
  )
  @ApiOperation({ summary: "Pemeriksaan ketersediaan aset & deteksi bentrok jadwal peminjaman" })
  @ApiQuery({ name: "assetItemIds", type: [String], description: "ID fisik AssetItem" })
  @ApiQuery({ name: "startDate", example: "2026-11-15" })
  @ApiQuery({ name: "expectedReturnDate", example: "2026-11-17" })
  checkAvailability(
    @Query("assetItemIds") assetItemIds: string | string[],
    @Query("startDate") startDate: string,
    @Query("expectedReturnDate") expectedReturnDate: string,
  ) {
    const ids = Array.isArray(assetItemIds)
      ? assetItemIds
      : assetItemIds
        ? [assetItemIds]
        : [];
    return this.loansService.checkAvailability(ids, startDate, expectedReturnDate);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.GURU, UserRole.EKSTERNAL)
  @ApiOperation({ summary: "Ajukan permohonan peminjaman aset (Guru, Eksternal, Sarpras)" })
  createLoan(
    @Body() dto: CreateLoanDto,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.loansService.createLoan(dto, user);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK, UserRole.GURU, UserRole.EKSTERNAL)
  @ApiOperation({ summary: "Daftar riwayat transaksi peminjaman aset (Eksternal hanya melihat miliknya sendiri)" })
  getLoans(@CurrentUser() user: { id: string; role: UserRole }) {
    return this.loansService.getLoans(user);
  }

  @Patch(":id/verify")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({ summary: "Verifikasi persetujuan peminjaman & serah terima fisik (Sarpras)" })
  verifyLoan(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: VerifyLoanDto,
    @CurrentUser("id") approverId: string,
  ) {
    return this.loansService.verifyLoan(id, dto.approve, approverId);
  }

  @Patch(":id/return")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({ summary: "Pengembalian aset, pengecekan kelengkapan & pencatatan denda sanksi" })
  returnLoan(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReturnLoanDto,
  ) {
    return this.loansService.returnLoan(id, dto);
  }
}
