import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MutationsService } from "./mutations.service";
import { CreateMutationDto, ReviewMutationDto } from "./dto/create-mutation.dto";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { Roles } from "@/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { RolesGuard } from "@/common/guards/roles.guard";

@ApiTags("Mutations")
@Controller("mutations")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MutationsController {
  constructor(private mutationsService: MutationsService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.GURU)
  @ApiOperation({ summary: "Ajukan permohonan mutasi aset antar ruangan (Guru / Sarpras)" })
  createMutation(
    @Body() dto: CreateMutationDto,
    @CurrentUser("id") proposerId: string,
  ) {
    return this.mutationsService.createMutation(dto, proposerId);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK, UserRole.GURU)
  @ApiOperation({ summary: "Daftar seluruh permohonan & histori mutasi ruangan" })
  getMutations() {
    return this.mutationsService.getMutations();
  }

  @Patch(":id/review")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({ summary: "Persetujuan permohonan mutasi ruangan (Wakasek Sarpras)" })
  reviewMutation(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReviewMutationDto,
    @CurrentUser("id") approverId: string,
  ) {
    return this.mutationsService.reviewMutation(
      id,
      dto.approve,
      approverId,
      dto.executeImmediately ?? false,
    );
  }

  @Post(":id/execute")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS)
  @ApiOperation({ summary: "Konfirmasi pemindahan fisik tuntas, update lokasi aset, & update DIR" })
  executeMutation(@Param("id", ParseUUIDPipe) id: string) {
    return this.mutationsService.executeMutation(id);
  }

  @Get(":id/bast")
  @Roles(UserRole.ADMIN, UserRole.SARPRAS, UserRole.KEPSEK, UserRole.GURU)
  @ApiOperation({ summary: "Ambil data siap cetak Berita Acara Serah Terima (BAST) Mutasi Aset" })
  getMutationBast(@Param("id", ParseUUIDPipe) id: string) {
    return this.mutationsService.getMutationBast(id);
  }
}
