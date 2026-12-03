import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "@/prisma/prisma.service";
import { UpdateValuationDto } from "./dto/update-valuation.dto";
import { AssetCondition, AssetStatus, UserRole } from "@prisma/client";
import { withAssetLifespan } from "@/common/utils/asset-lifespan.util";

const INTERNAL_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.SARPRAS,
  UserRole.KEPSEK,
  UserRole.GURU,
];

const SAFE_USER_SELECT = {
  id: true,
  fullName: true,
  role: true,
} as const;

@Injectable()
export class AssetsService {
  constructor(private prisma: PrismaService) {}

  async getAssets(params: {
    search?: string;
    roomId?: string;
    categoryId?: string;
    condition?: AssetCondition;
    status?: AssetStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page ? Number(params.page) : 1);
    const limit = Math.min(500, Math.max(1, params.limit ? Number(params.limit) : 20));
    const skip = (page - 1) * limit;

    const where: any = {
      isDisposed: false,
    };

    if (params.roomId) {
      where.currentRoomId = params.roomId === "unassigned" ? null : params.roomId;
    }
    if (params.condition) where.condition = params.condition;
    if (params.status) where.status = params.status;
    if (params.categoryId) {
      where.item = { subCategory: { categoryId: params.categoryId } };
    }
    if (params.search) {
      where.OR = [
        { inventoryCode: { contains: params.search, mode: "insensitive" } },
        { serialNumber: { contains: params.search, mode: "insensitive" } },
        { item: { name: { contains: params.search, mode: "insensitive" } } },
        { item: { brand: { contains: params.search, mode: "insensitive" } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.assetItem.count({ where }),
      this.prisma.assetItem.findMany({
        where,
        skip,
        take: limit,
        orderBy: { inventoryCode: "asc" },
        include: {
          item: {
            include: { subCategory: { include: { category: true } } },
          },
          currentRoom: true,
          procurement: {
            include: { fundingSource: true },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      items: items.map((asset) => withAssetLifespan(asset)),
    };
  }

  /**
   * Non-financial projection of AVAILABLE assets for loan request dropdowns
   * (safe for EKSTERNAL and GURU without exposing acquisitionPrice, currentValue, or funding source).
   */
  async getLoanableAssets(params?: {
    search?: string;
    roomId?: string;
    categoryId?: string;
  }) {
    const where: any = {
      isDisposed: false,
      status: AssetStatus.AVAILABLE,
      condition: { not: AssetCondition.LOST },
    };

    if (params?.roomId) {
      where.currentRoomId = params.roomId === "unassigned" ? null : params.roomId;
    }
    if (params?.categoryId) {
      where.item = { subCategory: { categoryId: params.categoryId } };
    }
    if (params?.search) {
      where.OR = [
        { inventoryCode: { contains: params.search, mode: "insensitive" } },
        { item: { name: { contains: params.search, mode: "insensitive" } } },
        { item: { brand: { contains: params.search, mode: "insensitive" } } },
      ];
    }

    const rows = await this.prisma.assetItem.findMany({
      where,
      orderBy: { inventoryCode: "asc" },
      select: {
        id: true,
        inventoryCode: true,
        condition: true,
        status: true,
        photoUrl: true,
        item: {
          select: {
            id: true,
            name: true,
            brand: true,
            modelType: true,
            unit: true,
            specifications: true,
            subCategory: {
              select: {
                id: true,
                code: true,
                name: true,
                usefulLifeYears: true,
                category: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
        currentRoom: {
          select: {
            id: true,
            code: true,
            name: true,
            buildingName: true,
            floor: true,
          },
        },
        procurement: {
          select: {
            procurementDate: true,
          },
        },
      },
    });

    const items = rows.map((row) => {
      const enriched = withAssetLifespan(row);
      const { procurement, ...safeAsset } = enriched;
      return {
        ...safeAsset,
        procurementDate: procurement?.procurementDate ?? null,
      };
    });

    return {
      total: items.length,
      items,
    };
  }

  async getAssetById(id: string) {
    const asset = await this.prisma.assetItem.findUnique({
      where: { id },
      include: {
        item: {
          include: { subCategory: { include: { category: true } } },
        },
        currentRoom: {
          include: {
            picUser: { select: SAFE_USER_SELECT },
          },
        },
        procurement: {
          include: {
            fundingSource: true,
            creator: { select: SAFE_USER_SELECT },
          },
        },
        mutations: {
          orderBy: { createdAt: "desc" },
          include: {
            fromRoom: true,
            toRoom: true,
            proposer: { select: SAFE_USER_SELECT },
          },
        },
        maintenances: {
          orderBy: { createdAt: "desc" },
          include: {
            reporter: { select: SAFE_USER_SELECT },
          },
        },
        loanItems: {
          orderBy: { id: "desc" },
          include: { loan: true },
        },
        disposal: true,
      },
    });

    if (!asset) {
      throw new NotFoundException("Aset tidak ditemukan");
    }

    return withAssetLifespan(asset);
  }

  /**
   * QR code lookup endpoint:
   * - Authenticated internal staff (ADMIN, SARPRAS, KEPSEK, GURU) receive full asset details
   *   so the in-app Scan QR modal renders funding source & valuation cleanly.
   * - Unauthenticated public scans and EKSTERNAL callers receive non-financial fields only.
   */
  async lookupByCode(inventoryCode: string, requesterRole?: UserRole) {
    const cleanCode = inventoryCode.trim();
    const isInternalStaff =
      Boolean(requesterRole) && INTERNAL_ROLES.includes(requesterRole);

    const asset = isInternalStaff
      ? await this.prisma.assetItem.findFirst({
          where: {
            inventoryCode: { equals: cleanCode, mode: "insensitive" },
          },
          include: {
            item: {
              include: { subCategory: { include: { category: true } } },
            },
            currentRoom: true,
            procurement: {
              include: { fundingSource: true },
            },
          },
        })
      : await this.prisma.assetItem.findFirst({
          where: {
            inventoryCode: { equals: cleanCode, mode: "insensitive" },
          },
          select: {
            id: true,
            inventoryCode: true,
            serialNumber: true,
            condition: true,
            status: true,
            qrCodeUrl: true,
            photoUrl: true,
            isDisposed: true,
            createdAt: true,
            updatedAt: true,
            item: {
              include: { subCategory: { include: { category: true } } },
            },
            currentRoom: {
              select: {
                id: true,
                code: true,
                name: true,
                buildingName: true,
                floor: true,
              },
            },
            procurement: {
              select: {
                procurementDate: true,
              },
            },
          },
        });

    if (!asset) {
      throw new NotFoundException(`Aset dengan kode ${cleanCode} tidak ditemukan`);
    }

    return withAssetLifespan(asset);
  }

  async updateValuation(id: string, dto: UpdateValuationDto) {
    const asset = await this.prisma.assetItem.findUnique({ where: { id } });
    if (!asset) {
      throw new NotFoundException("Aset tidak ditemukan");
    }

    if (asset.isDisposed) {
      throw new BadRequestException(
        "Nilai buku aset yang sudah dimusnahkan tidak dapat diperbarui",
      );
    }

    if (dto.currentValue < 0) {
      throw new BadRequestException("Nilai buku terkini tidak boleh bernilai negatif");
    }

    const acquisitionPrice = Number(asset.acquisitionPrice);
    if (dto.currentValue > acquisitionPrice) {
      throw new BadRequestException(
        `Nilai buku terkini (Rp ${dto.currentValue.toLocaleString("id-ID")}) tidak boleh melebihi harga perolehan awal (Rp ${acquisitionPrice.toLocaleString("id-ID")})`,
      );
    }

    const updated = await this.prisma.assetItem.update({
      where: { id },
      data: {
        currentValue: dto.currentValue,
      },
      include: {
        item: {
          include: { subCategory: { include: { category: true } } },
        },
        currentRoom: true,
        procurement: {
          select: { procurementDate: true },
        },
      },
    });

    return {
      message: "Nilai buku aset berhasil diperbarui",
      data: withAssetLifespan(updated),
    };
  }

  async getLabelData(id: string) {
    const asset = await this.getAssetById(id);

    return {
      schoolName: "SMP PGRI 7 BANDUNG",
      schoolAddress: "Jl. Kencanawangi Utara No. 20a, Bandung 40257",
      inventoryCode: asset.inventoryCode,
      itemName: asset.item.name,
      brand: asset.item.brand || "-",
      roomName: asset.currentRoom?.name || "Belum ditempatkan",
      fundingSource: asset.procurement.fundingSource.name,
      procurementYear: new Date(asset.procurement.procurementDate).getFullYear(),
      usefulLifeYears: asset.usefulLifeYears,
      usefulLifeEndDate: asset.usefulLifeEndDate,
      qrCodeUrl: asset.qrCodeUrl,
      printDimensions: {
        widthMm: 100,
        heightMm: 50,
        orientation: "landscape",
      },
    };
  }
}
