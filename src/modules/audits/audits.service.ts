import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { isUUID } from "class-validator";
import { PrismaService } from "@/prisma/prisma.service";
import { CreateAuditSessionDto, ScanAuditItemDto } from "./dto/create-audit-session.dto";
import { AuditMatch, AuditStatus } from "@prisma/client";

@Injectable()
export class AuditsService {
  constructor(private prisma: PrismaService) {}

  async createSession(dto: CreateAuditSessionDto, auditorId: string) {
    return this.prisma.auditSession.create({
      data: {
        sessionName: dto.sessionName.trim(),
        auditYear: dto.auditYear,
        startDate: new Date(dto.startDate),
        auditorId,
        status: AuditStatus.OPEN,
      },
      include: {
        auditor: { select: { id: true, fullName: true } },
      },
    });
  }

  async getSessions() {
    return this.prisma.auditSession.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        auditor: { select: { id: true, fullName: true } },
        _count: { select: { items: true } },
      },
    });
  }

  async scanItem(sessionId: string, dto: ScanAuditItemDto) {
    const session = await this.prisma.auditSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      throw new NotFoundException("Sesi audit tidak ditemukan");
    }
    if (session.status === AuditStatus.COMPLETED) {
      throw new BadRequestException("Sesi audit ini sudah ditutup");
    }

    const identifier = dto.assetIdentifier.trim();
    if (!identifier) {
      throw new BadRequestException("Kode inventaris atau ID aset tidak boleh kosong");
    }

    // Lookup asset cleanly: avoid querying UUID `id` column when identifier is an inventory code
    const asset = await this.prisma.assetItem.findFirst({
      where: isUUID(identifier)
        ? { id: identifier }
        : { inventoryCode: { equals: identifier, mode: "insensitive" } },
      include: { currentRoom: true, item: true },
    });

    if (!asset) {
      throw new NotFoundException(`Aset '${identifier}' tidak terdaftar di sistem`);
    }

    if (asset.isDisposed) {
      throw new BadRequestException(
        "Aset ini sudah dimusnahkan/dihapus dan tidak dapat dipindai pada stock opname",
      );
    }

    const scannedRoom = await this.prisma.room.findUnique({
      where: { id: dto.scannedRoomId },
    });
    if (!scannedRoom) {
      throw new NotFoundException("Ruangan scan tidak ditemukan");
    }

    // Calculate match status: MATCH or MISPLACED
    const matchStatus =
      asset.currentRoomId !== null && asset.currentRoomId === dto.scannedRoomId
        ? AuditMatch.MATCH
        : AuditMatch.MISPLACED;

    // Deduplicate / upsert audit item within the same session
    const existingScan = await this.prisma.auditItem.findFirst({
      where: {
        auditSessionId: session.id,
        assetItemId: asset.id,
      },
      orderBy: { scannedAt: "desc" },
    });

    const auditItem = existingScan
      ? await this.prisma.auditItem.update({
          where: { id: existingScan.id },
          data: {
            scannedRoomId: dto.scannedRoomId,
            systemRoomId: asset.currentRoomId ?? null,
            physicalCondition: dto.physicalCondition,
            matchStatus,
            scannedAt: new Date(),
          },
          include: {
            assetItem: { include: { item: true } },
            scannedRoom: true,
            systemRoom: true,
          },
        })
      : await this.prisma.auditItem.create({
          data: {
            auditSessionId: session.id,
            assetItemId: asset.id,
            scannedRoomId: dto.scannedRoomId,
            systemRoomId: asset.currentRoomId ?? null,
            physicalCondition: dto.physicalCondition,
            matchStatus,
          },
          include: {
            assetItem: { include: { item: true } },
            scannedRoom: true,
            systemRoom: true,
          },
        });

    // Update asset condition to match physical condition if changed
    if (asset.condition !== dto.physicalCondition) {
      await this.prisma.assetItem.update({
        where: { id: asset.id },
        data: { condition: dto.physicalCondition },
      });
    }

    return {
      message:
        matchStatus === AuditMatch.MATCH
          ? "Aset sesuai dengan ruangan tercatat"
          : "Peringatan: Aset ditemukan di ruangan berbeda dari data sistem",
      data: auditItem,
    };
  }

  async getReconciliation(sessionId: string, roomId?: string) {
    const session = await this.prisma.auditSession.findUnique({
      where: { id: sessionId },
      include: {
        items: {
          orderBy: { scannedAt: "desc" },
          include: {
            assetItem: { include: { item: true } },
            scannedRoom: true,
            systemRoom: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException("Sesi audit tidak ditemukan");
    }

    if (roomId) {
      const room = await this.prisma.room.findUnique({ where: { id: roomId } });
      if (!room) {
        throw new NotFoundException("Ruangan tidak ditemukan");
      }
    }

    // Deduplicate scans per assetItemId (keeping the latest scan) to guard against legacy duplicates
    const latestScanByAsset = new Map<string, (typeof session.items)[number]>();
    for (const item of session.items) {
      if (!latestScanByAsset.has(item.assetItemId)) {
        latestScanByAsset.set(item.assetItemId, item);
      }
    }
    const allDedupedScans = Array.from(latestScanByAsset.values());

    // Find all active assets in scope that were not scanned (MISSING)
    const allActiveAssets = await this.prisma.assetItem.findMany({
      where: {
        isDisposed: false,
        ...(roomId ? { currentRoomId: roomId } : {}),
      },
      include: { item: true, currentRoom: true },
    });

    const scopedScans = roomId
      ? allDedupedScans.filter(
          (item) => item.scannedRoomId === roomId || item.systemRoomId === roomId,
        )
      : allDedupedScans;

    const missingAssets = allActiveAssets
      .filter((a) => !latestScanByAsset.has(a.id))
      .map((a) => ({
        id: a.id,
        inventoryCode: a.inventoryCode,
        itemName: a.item.name,
        brand: a.item.brand || "-",
        systemRoom: a.currentRoom?.name || "Belum ditempatkan",
        matchStatus: AuditMatch.MISSING,
      }));

    const matchedCount = roomId
      ? scopedScans.filter(
          (i) => i.systemRoomId === roomId && i.matchStatus === AuditMatch.MATCH,
        ).length
      : scopedScans.filter((i) => i.matchStatus === AuditMatch.MATCH).length;

    const misplacedCount = scopedScans.filter(
      (i) => i.matchStatus === AuditMatch.MISPLACED,
    ).length;
    const missingCount = missingAssets.length;

    return {
      sessionId: session.id,
      sessionName: session.sessionName,
      auditYear: session.auditYear,
      status: session.status,
      ...(roomId ? { roomId } : {}),
      stats: {
        totalSystemAssets: allActiveAssets.length,
        totalScanned: scopedScans.length,
        matched: matchedCount,
        misplaced: misplacedCount,
        missing: missingCount,
        reconciliationPercentage:
          allActiveAssets.length > 0
            ? Number(((matchedCount / allActiveAssets.length) * 100).toFixed(1))
            : 0,
      },
      scannedItems: scopedScans,
      missingItems: missingAssets,
    };
  }

  async closeSession(sessionId: string) {
    const session = await this.prisma.auditSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      throw new NotFoundException("Sesi audit tidak ditemukan");
    }

    return this.prisma.auditSession.update({
      where: { id: sessionId },
      data: {
        status: AuditStatus.COMPLETED,
        endDate: new Date(),
      },
    });
  }
}
