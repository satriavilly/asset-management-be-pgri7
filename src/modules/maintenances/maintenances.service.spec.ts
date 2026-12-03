import "reflect-metadata";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AssetCondition, AssetStatus, MaintenanceStatus } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MaintenancesService } from "./maintenances.service";
import { CompleteMaintenanceDto, ReportDamageDto, TriageMaintenanceDto } from "./dto/report-damage.dto";

const ASSET_ID = "11111111-1111-4111-8111-111111111111";
const MAINT_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";

function createMockPrisma() {
  const tx = {
    assetMaintenance: {
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    assetItem: {
      update: vi.fn(),
    },
  };

  return {
    tx,
    assetItem: {
      findUnique: vi.fn(),
    },
    assetMaintenance: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };
}

describe("MaintenancesService & DTO Validations (BUG-010, BUG-011)", () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: MaintenancesService;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new MaintenancesService(prisma as never);
  });

  it("rejects whitespace damageDescription & XSS photoUrl, allows base64 camera upload", async () => {
    const blankDesc = plainToInstance(ReportDamageDto, {
      assetItemId: ASSET_ID,
      damageDescription: "    ",
      damagePhotoUrl: "javascript:alert(1)",
    });
    const errs = await validate(blankDesc);
    expect(errs.map((e) => e.property)).toEqual(
      expect.arrayContaining(["damageDescription", "damagePhotoUrl"]),
    );

    const mobileCameraBase64 = plainToInstance(ReportDamageDto, {
      assetItemId: ASSET_ID,
      damageDescription: "  Engsel patah  ",
      damagePhotoUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    });
    expect(await validate(mobileCameraBase64)).toHaveLength(0);
    expect(mobileCameraBase64.damageDescription).toBe("Engsel patah");

    const negativeComplete = plainToInstance(CompleteMaintenanceDto, { cost: -50000 });
    expect((await validate(negativeComplete)).some((e) => e.property === "cost")).toBe(true);

    const nullComplete = plainToInstance(CompleteMaintenanceDto, { cost: null });
    expect(await validate(nullComplete)).toHaveLength(0);
    expect(nullComplete.cost).toBeUndefined();

    const stringComplete = plainToInstance(CompleteMaintenanceDto, { cost: "250000" });
    expect(await validate(stringComplete)).toHaveLength(0);
    expect(stringComplete.cost).toBe(250000);

    const escalateWithoutType = plainToInstance(TriageMaintenanceDto, {
      escalateToDisposal: true,
    });
    expect(await validate(escalateWithoutType)).toHaveLength(0);
  });

  it("blocks duplicate active maintenance report for the same asset (BUG-011)", async () => {
    prisma.assetItem.findUnique.mockResolvedValue({
      id: ASSET_ID,
      isDisposed: false,
      status: AssetStatus.UNDER_MAINTENANCE,
    });
    prisma.assetMaintenance.findFirst.mockResolvedValue({
      id: MAINT_ID,
      status: MaintenanceStatus.REPORTED,
    });

    await expect(
      service.reportDamage(
        {
          assetItemId: ASSET_ID,
          damageDescription: "Rusak lagi",
          damagePhotoUrl: "https://aset.smppgri7bdg.sch.id/img.jpg",
        },
        USER_ID,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it("keeps asset UNDER_MAINTENANCE when another active ticket still exists on completeMaintenance (BUG-011)", async () => {
    prisma.assetMaintenance.findUnique.mockResolvedValue({
      id: MAINT_ID,
      assetItemId: ASSET_ID,
      status: MaintenanceStatus.IN_PROGRESS,
      cost: 100000,
      assetItem: { id: ASSET_ID, isDisposed: false },
    });
    prisma.tx.assetMaintenance.update.mockResolvedValue({
      id: MAINT_ID,
      status: MaintenanceStatus.COMPLETED,
    });
    prisma.tx.assetMaintenance.count.mockResolvedValue(1);

    await service.completeMaintenance(MAINT_ID, 150000);

    expect(prisma.tx.assetItem.update).not.toHaveBeenCalled();
  });

  it("restores asset to AVAILABLE/GOOD when last active maintenance ticket completes", async () => {
    prisma.assetMaintenance.findUnique.mockResolvedValue({
      id: MAINT_ID,
      assetItemId: ASSET_ID,
      status: MaintenanceStatus.IN_PROGRESS,
      cost: 100000,
      assetItem: { id: ASSET_ID, isDisposed: false },
    });
    prisma.tx.assetMaintenance.update.mockResolvedValue({
      id: MAINT_ID,
      status: MaintenanceStatus.COMPLETED,
    });
    prisma.tx.assetMaintenance.count.mockResolvedValue(0);

    await service.completeMaintenance(MAINT_ID, 150000);

    expect(prisma.tx.assetItem.update).toHaveBeenCalledWith({
      where: { id: ASSET_ID },
      data: {
        status: AssetStatus.AVAILABLE,
        condition: AssetCondition.GOOD,
      },
    });
  });

  it("rejects negative cost on completeMaintenance", async () => {
    prisma.assetMaintenance.findUnique.mockResolvedValue({
      id: MAINT_ID,
      assetItemId: ASSET_ID,
      status: MaintenanceStatus.IN_PROGRESS,
      assetItem: { id: ASSET_ID, isDisposed: false },
    });

    await expect(service.completeMaintenance(MAINT_ID, -1000)).rejects.toThrow(
      BadRequestException,
    );
  });
});
