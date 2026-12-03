import { BadRequestException } from "@nestjs/common";
import { AssetCondition, AssetStatus, UserRole } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssetsService } from "./assets.service";
import {
  computeAssetLifespan,
  formatIsoToDmy,
} from "@/common/utils/asset-lifespan.util";

const ASSET_ID = "11111111-1111-4111-8111-111111111111";

function createMockPrisma() {
  return {
    assetItem: {
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
}

describe("Asset Lifespan Utility (Umur Aset)", () => {
  it("computes exact usefulLifeEndDate: 2026-11-20 + 5 years = 2031-11-20", () => {
    const info = computeAssetLifespan(new Date("2026-11-20T00:00:00.000Z"), 5, "2026-12-03");
    expect(info.usefulLifeYears).toBe(5);
    expect(info.usefulLifeEndDate).toBe("2031-11-20");
    expect(info.isUsefulLifeExpired).toBe(false);
    expect(info.remainingUsefulLifeDays).toBeGreaterThan(0);
    expect(formatIsoToDmy(info.usefulLifeEndDate)).toBe("20/11/2031");
  });

  it("handles leap-year Feb 29 procurement date cleanly", () => {
    const info = computeAssetLifespan("2024-02-29", 5, "2026-12-03");
    expect(info.usefulLifeEndDate).toBe("2029-02-28");
    expect(info.isUsefulLifeExpired).toBe(false);
  });

  it("marks asset as expired once past usefulLifeEndDate", () => {
    const info = computeAssetLifespan("2020-01-10", 5, "2026-12-03");
    expect(info.usefulLifeEndDate).toBe("2025-01-10");
    expect(info.isUsefulLifeExpired).toBe(true);
    expect(info.remainingUsefulLifeDays).toBeLessThan(0);
  });

  it("returns null lifespan fields when sub-category has no usefulLifeYears (e.g., Tanah)", () => {
    const info = computeAssetLifespan("2020-01-10", null, "2026-12-03");
    expect(info).toEqual({
      usefulLifeYears: null,
      usefulLifeEndDate: null,
      remainingUsefulLifeDays: null,
      isUsefulLifeExpired: false,
    });
  });
});

describe("AssetsService Security, Valuation, & Loanable Projection (BUG-004, BUG-008)", () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: AssetsService;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new AssetsService(prisma as never);
  });

  it("rejects currentValue > acquisitionPrice and disposed assets in updateValuation (BUG-008)", async () => {
    prisma.assetItem.findUnique.mockResolvedValueOnce({
      id: ASSET_ID,
      acquisitionPrice: 5000000,
      isDisposed: false,
    });

    await expect(
      service.updateValuation(ASSET_ID, { currentValue: 6000000 }),
    ).rejects.toThrow(BadRequestException);

    prisma.assetItem.findUnique.mockResolvedValueOnce({
      id: ASSET_ID,
      acquisitionPrice: 5000000,
      isDisposed: true,
    });

    await expect(
      service.updateValuation(ASSET_ID, { currentValue: 2000000 }),
    ).rejects.toThrow(BadRequestException);

    prisma.assetItem.findUnique.mockResolvedValueOnce({
      id: ASSET_ID,
      acquisitionPrice: 5000000,
      isDisposed: false,
    });
    prisma.assetItem.update.mockResolvedValueOnce({
      id: ASSET_ID,
      acquisitionPrice: 5000000,
      currentValue: 4000000,
      item: { subCategory: { usefulLifeYears: 5 } },
      procurement: { procurementDate: new Date("2026-11-20T00:00:00.000Z") },
    });

    const res = await service.updateValuation(ASSET_ID, { currentValue: 4000000 });
    expect(res.data.currentValue).toBe(4000000);
    expect(res.data.usefulLifeEndDate).toBe("2031-11-20");
  });

  it("returns non-financial loanable assets with lifespan metadata for EKSTERNAL dropdowns", async () => {
    prisma.assetItem.findMany.mockResolvedValue([
      {
        id: ASSET_ID,
        inventoryCode: "B.02.001.PGRI7.2026",
        condition: AssetCondition.GOOD,
        status: AssetStatus.AVAILABLE,
        photoUrl: null,
        item: {
          id: "item-1",
          name: "Kursi Siswa",
          brand: "Chitose",
          modelType: null,
          unit: "Unit",
          specifications: null,
          subCategory: {
            id: "sub-1",
            code: "02",
            name: "Kursi Siswa",
            usefulLifeYears: 5,
            category: { id: "cat-1", code: "B", name: "Meubelair" },
          },
        },
        currentRoom: { id: "room-1", code: "KELAS-7A", name: "Ruang Kelas 7A", buildingName: "Gedung A", floor: 1 },
        procurement: { procurementDate: new Date("2026-11-20T00:00:00.000Z") },
      },
    ]);

    const res = await service.getLoanableAssets();
    const selectArg = prisma.assetItem.findMany.mock.calls[0][0].select;

    expect(selectArg.acquisitionPrice).toBeUndefined();
    expect(selectArg.currentValue).toBeUndefined();
    expect(res.total).toBe(1);
    expect((res.items[0] as any).acquisitionPrice).toBeUndefined();
    expect((res.items[0] as any).currentValue).toBeUndefined();
    expect(res.items[0].usefulLifeYears).toBe(5);
    expect(res.items[0].usefulLifeEndDate).toBe("2031-11-20");
  });

  it("never selects passwordHash in getAssetById", async () => {
    prisma.assetItem.findUnique.mockResolvedValue({
      id: ASSET_ID,
      inventoryCode: "C.02.001.PGRI7.2026",
      item: { subCategory: { usefulLifeYears: 4 } },
      procurement: { procurementDate: new Date("2026-01-15T00:00:00.000Z") },
    });

    const asset = await service.getAssetById(ASSET_ID);
    const includeArg = prisma.assetItem.findUnique.mock.calls[0][0].include;

    expect(includeArg.currentRoom.include.picUser).toEqual({
      select: { id: true, fullName: true, role: true },
    });
    expect(includeArg.procurement.include.creator).toEqual({
      select: { id: true, fullName: true, role: true },
    });
    expect(includeArg.mutations.include.proposer).toEqual({
      select: { id: true, fullName: true, role: true },
    });
    expect(includeArg.maintenances.include.reporter).toEqual({
      select: { id: true, fullName: true, role: true },
    });
    expect(asset.usefulLifeEndDate).toBe("2030-01-15");
  });

  it("omits financial fields from public/EKSTERNAL lookupByCode while returning full details for internal staff", async () => {
    prisma.assetItem.findFirst.mockResolvedValue({
      id: ASSET_ID,
      inventoryCode: "C.02.001.PGRI7.2026",
      item: { subCategory: { usefulLifeYears: 4 } },
      procurement: { procurementDate: new Date("2026-01-15T00:00:00.000Z") },
    });

    await service.lookupByCode("C.02.001.PGRI7.2026");
    const publicArg = prisma.assetItem.findFirst.mock.calls[0][0];
    expect(publicArg.select.acquisitionPrice).toBeUndefined();
    expect(publicArg.select.currentValue).toBeUndefined();

    await service.lookupByCode("C.02.001.PGRI7.2026", UserRole.EKSTERNAL);
    const externalArg = prisma.assetItem.findFirst.mock.calls[1][0];
    expect(externalArg.select.acquisitionPrice).toBeUndefined();

    await service.lookupByCode("c.02.001.pgri7.2026", UserRole.SARPRAS);
    const staffArg = prisma.assetItem.findFirst.mock.calls[2][0];
    expect(staffArg.include.procurement).toEqual({
      include: { fundingSource: true },
    });
  });
});
