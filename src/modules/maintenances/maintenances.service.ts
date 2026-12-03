import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@/prisma/prisma.service";
import { ReportDamageDto, TriageMaintenanceDto } from "./dto/report-damage.dto";
import { AssetCondition, AssetStatus, MaintenanceStatus } from "@prisma/client";

const ACTIVE_MAINTENANCE_STATUSES: MaintenanceStatus[] = [
  MaintenanceStatus.REPORTED,
  MaintenanceStatus.INSPECTED,
  MaintenanceStatus.IN_PROGRESS,
];

@Injectable()
export class MaintenancesService {
  constructor(private prisma: PrismaService) {}

  async reportDamage(dto: ReportDamageDto, reporterId: string) {
    const asset = await this.prisma.assetItem.findUnique({
      where: { id: dto.assetItemId },
    });
    if (!asset) {
      throw new NotFoundException("Aset tidak ditemukan");
    }

    if (asset.isDisposed || asset.status === AssetStatus.DISPOSED) {
      throw new BadRequestException(
        "Aset yang sudah dimusnahkan tidak dapat dilaporkan rusak",
      );
    }

    const existingActive = await this.prisma.assetMaintenance.findFirst({
      where: {
        assetItemId: dto.assetItemId,
        status: { in: ACTIVE_MAINTENANCE_STATUSES },
      },
      select: { id: true, status: true },
    });
    if (existingActive) {
      throw new ConflictException(
        "Aset ini masih memiliki laporan kerusakan aktif yang belum diselesaikan",
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Create maintenance record
        const maintenance = await tx.assetMaintenance.create({
          data: {
            assetItemId: dto.assetItemId,
            reportedBy: reporterId,
            damageDescription: dto.damageDescription.trim(),
            damagePhotoUrl: dto.damagePhotoUrl.trim(),
            status: MaintenanceStatus.REPORTED,
          },
          include: {
            assetItem: { include: { item: true, currentRoom: true } },
            reporter: { select: { id: true, fullName: true, role: true } },
          },
        });

        // 2. Update asset status to UNDER_MAINTENANCE and condition to SLIGHTLY_DAMAGED
        await tx.assetItem.update({
          where: { id: dto.assetItemId },
          data: {
            status: AssetStatus.UNDER_MAINTENANCE,
            condition: AssetCondition.SLIGHTLY_DAMAGED,
          },
        });

        return maintenance;
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }

  async getMaintenances() {
    return this.prisma.assetMaintenance.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        assetItem: {
          include: { item: true, currentRoom: true },
        },
        reporter: {
          select: { id: true, fullName: true, role: true, phoneNumber: true },
        },
      },
    });
  }

  async triageMaintenance(id: string, dto: TriageMaintenanceDto) {
    const maintenance = await this.prisma.assetMaintenance.findUnique({
      where: { id },
      include: { assetItem: true },
    });
    if (!maintenance) {
      throw new NotFoundException("Laporan pemeliharaan tidak ditemukan");
    }

    if (
      maintenance.status === MaintenanceStatus.COMPLETED ||
      maintenance.status === MaintenanceStatus.ESCALATED_DISPOSAL
    ) {
      throw new BadRequestException("Laporan pemeliharaan ini sudah selesai diproses");
    }

    if (dto.cost !== undefined && dto.cost < 0) {
      throw new BadRequestException("Biaya pemeliharaan tidak boleh bernilai negatif");
    }

    if (!dto.escalateToDisposal && !dto.maintenanceType) {
      throw new BadRequestException(
        "Jenis pemeliharaan (SELF/VENDOR) wajib diisi jika tidak dieskalasi ke pemusnahan",
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        if (dto.escalateToDisposal) {
          // Escalate to disposal: heavily damaged
          await tx.assetMaintenance.update({
            where: { id },
            data: {
              status: MaintenanceStatus.ESCALATED_DISPOSAL,
            },
          });

          await tx.assetItem.update({
            where: { id: maintenance.assetItemId },
            data: {
              condition: AssetCondition.HEAVILY_DAMAGED,
            },
          });

          return {
            message: "Aset rusak berat dan dialihkan ke alur pemusnahan aset (Disposal)",
            status: MaintenanceStatus.ESCALATED_DISPOSAL,
          };
        }

        const updated = await tx.assetMaintenance.update({
          where: { id },
          data: {
            maintenanceType: dto.maintenanceType,
            vendorName: dto.vendorName,
            cost: dto.cost ?? 0,
            status: MaintenanceStatus.IN_PROGRESS,
          },
        });

        return updated;
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }

  async completeMaintenance(id: string, realCost?: number) {
    const maintenance = await this.prisma.assetMaintenance.findUnique({
      where: { id },
      include: { assetItem: true },
    });
    if (!maintenance) {
      throw new NotFoundException("Laporan pemeliharaan tidak ditemukan");
    }

    if (
      maintenance.status === MaintenanceStatus.COMPLETED ||
      maintenance.status === MaintenanceStatus.ESCALATED_DISPOSAL
    ) {
      throw new BadRequestException(
        "Laporan pemeliharaan ini sudah diselesaikan atau dialihkan ke pemusnahan",
      );
    }

    if (realCost !== undefined && realCost !== null && realCost < 0) {
      throw new BadRequestException(
        "Realisasi biaya pemeliharaan tidak boleh bernilai negatif",
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        const updated = await tx.assetMaintenance.update({
          where: { id },
          data: {
            status: MaintenanceStatus.COMPLETED,
            completedAt: new Date(),
            cost:
              realCost !== undefined && realCost !== null
                ? realCost
                : maintenance.cost,
          },
        });

        // Only restore asset to AVAILABLE/GOOD if not disposed and no other active tickets remain
        const remainingActiveTickets = await tx.assetMaintenance.count({
          where: {
            assetItemId: maintenance.assetItemId,
            id: { not: id },
            status: { in: ACTIVE_MAINTENANCE_STATUSES },
          },
        });

        if (remainingActiveTickets === 0 && !maintenance.assetItem?.isDisposed) {
          await tx.assetItem.update({
            where: { id: maintenance.assetItemId },
            data: {
              status: AssetStatus.AVAILABLE,
              condition: AssetCondition.GOOD,
            },
          });
        }

        return updated;
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }
}
