import "reflect-metadata";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AuditMatch, AuditStatus, AssetCondition } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuditsService } from "./audits.service";
import { CreateAuditSessionDto, ScanAuditItemDto } from "./dto/create-audit-session.dto";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const ROOM_A = "22222222-2222-4222-8222-222222222222";
const ROOM_B = "33333333-3333-4333-8333-333333333333";
const ASSET_UUID = "44444444-4444-4444-8444-444444444444";
const ASSET_UUID_2 = "55555555-5555-4555-8555-555555555555";

function createMockPrisma() {
  return {
    auditSession: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    assetItem: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    room: {
      findUnique: vi.fn(),
    },
    auditItem: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
}

describe("Stock Opname DTO & Service (BUG-001, BUG-010, TC-OP-03)", () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: AuditsService;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new AuditsService(prisma as never);
  });

  it("rejects whitespace-only sessionName and trims valid input", async () => {
    const blank = plainToInstance(CreateAuditSessionDto, {
      sessionName: "     ",
      auditYear: 2026,
      startDate: "2026-11-10",
    });
    const errors = await validate(blank);
    expect(errors.some((e) => e.property === "sessionName")).toBe(true);

    const valid = plainToInstance(CreateAuditSessionDto, {
      sessionName: "  Opname Semester 1  ",
      auditYear: 2026,
      startDate: "2026-11-10",
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.sessionName).toBe("Opname Semester 1");
  });

  it("scans by inventoryCode without querying UUID id column (fixes BUG-001)", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: AuditStatus.OPEN,
    });
    prisma.assetItem.findFirst.mockResolvedValue({
      id: ASSET_UUID,
      inventoryCode: "C.01.001.PGRI7.2026",
      currentRoomId: ROOM_A,
      condition: AssetCondition.GOOD,
      isDisposed: false,
    });
    prisma.room.findUnique.mockResolvedValue({ id: ROOM_A, name: "Lab Komp" });
    prisma.auditItem.findFirst.mockResolvedValue(null);
    prisma.auditItem.create.mockResolvedValue({
      id: "audit-item-1",
      assetItemId: ASSET_UUID,
      matchStatus: AuditMatch.MATCH,
    });

    const dto = plainToInstance(ScanAuditItemDto, {
      assetIdentifier: "  C.01.001.PGRI7.2026  ",
      scannedRoomId: ROOM_A,
      physicalCondition: AssetCondition.GOOD,
    });
    expect(await validate(dto)).toHaveLength(0);

    const res = await service.scanItem(SESSION_ID, dto);

    expect(prisma.assetItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { inventoryCode: { equals: "C.01.001.PGRI7.2026", mode: "insensitive" } },
      }),
    );
    expect(res.data.matchStatus).toBe(AuditMatch.MATCH);
  });

  it("scans by UUID using { id } lookup", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: AuditStatus.OPEN,
    });
    prisma.assetItem.findFirst.mockResolvedValue({
      id: ASSET_UUID,
      inventoryCode: "C.01.001.PGRI7.2026",
      currentRoomId: ROOM_B,
      condition: AssetCondition.GOOD,
      isDisposed: false,
    });
    prisma.room.findUnique.mockResolvedValue({ id: ROOM_A, name: "Lab Komp" });
    prisma.auditItem.findFirst.mockResolvedValue(null);
    prisma.auditItem.create.mockResolvedValue({
      id: "audit-item-2",
      assetItemId: ASSET_UUID,
      matchStatus: AuditMatch.MISPLACED,
    });

    const res = await service.scanItem(SESSION_ID, {
      assetIdentifier: ASSET_UUID,
      scannedRoomId: ROOM_A,
      physicalCondition: AssetCondition.GOOD,
    });

    expect(prisma.assetItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ASSET_UUID },
      }),
    );
    expect(res.data.matchStatus).toBe(AuditMatch.MISPLACED);
  });

  it("upserts (updates) existing scan for same asset in same session instead of creating duplicates", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: AuditStatus.OPEN,
    });
    prisma.assetItem.findFirst.mockResolvedValue({
      id: ASSET_UUID,
      inventoryCode: "C.01.001.PGRI7.2026",
      currentRoomId: ROOM_A,
      condition: AssetCondition.GOOD,
      isDisposed: false,
    });
    prisma.room.findUnique.mockResolvedValue({ id: ROOM_A });
    prisma.auditItem.findFirst.mockResolvedValue({ id: "existing-audit-item" });
    prisma.auditItem.update.mockResolvedValue({
      id: "existing-audit-item",
      assetItemId: ASSET_UUID,
      matchStatus: AuditMatch.MATCH,
    });

    await service.scanItem(SESSION_ID, {
      assetIdentifier: "C.01.001.PGRI7.2026",
      scannedRoomId: ROOM_A,
      physicalCondition: AssetCondition.GOOD,
    });

    expect(prisma.auditItem.update).toHaveBeenCalledTimes(1);
    expect(prisma.auditItem.create).not.toHaveBeenCalled();
  });

  it("rejects scanning a disposed asset", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      status: AuditStatus.OPEN,
    });
    prisma.assetItem.findFirst.mockResolvedValue({
      id: ASSET_UUID,
      inventoryCode: "C.01.001.PGRI7.2026",
      currentRoomId: ROOM_A,
      condition: AssetCondition.HEAVILY_DAMAGED,
      isDisposed: true,
    });

    await expect(
      service.scanItem(SESSION_ID, {
        assetIdentifier: "C.01.001.PGRI7.2026",
        scannedRoomId: ROOM_A,
        physicalCondition: AssetCondition.HEAVILY_DAMAGED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("supports optional ?roomId= filtering on getReconciliation and prevents >100% percentage", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      sessionName: "Opname 2026",
      auditYear: 2026,
      status: AuditStatus.OPEN,
      items: [
        {
          id: "scan-1",
          assetItemId: ASSET_UUID,
          scannedRoomId: ROOM_A,
          systemRoomId: ROOM_A,
          matchStatus: AuditMatch.MATCH,
        },
        // Duplicate older scan for same asset
        {
          id: "scan-1-old",
          assetItemId: ASSET_UUID,
          scannedRoomId: ROOM_A,
          systemRoomId: ROOM_A,
          matchStatus: AuditMatch.MATCH,
        },
      ],
    });
    prisma.room.findUnique.mockResolvedValue({ id: ROOM_A, name: "Lab 1" });
    prisma.assetItem.findMany.mockResolvedValue([
      {
        id: ASSET_UUID,
        inventoryCode: "C.01.001.PGRI7.2026",
        item: { name: "PC", brand: "Lenovo" },
        currentRoom: { name: "Lab 1" },
      },
      {
        id: ASSET_UUID_2,
        inventoryCode: "C.01.002.PGRI7.2026",
        item: { name: "PC", brand: "Lenovo" },
        currentRoom: { name: "Lab 1" },
      },
    ]);

    const res = await service.getReconciliation(SESSION_ID, ROOM_A);

    expect(res.roomId).toBe(ROOM_A);
    expect(res.stats.totalSystemAssets).toBe(2);
    expect(res.stats.totalScanned).toBe(1);
    expect(res.stats.matched).toBe(1);
    expect(res.stats.missing).toBe(1);
    expect(res.stats.reconciliationPercentage).toBe(50);
  });

  it("throws NotFoundException when roomId filter does not exist", async () => {
    prisma.auditSession.findUnique.mockResolvedValue({
      id: SESSION_ID,
      items: [],
    });
    prisma.room.findUnique.mockResolvedValue(null);

    await expect(service.getReconciliation(SESSION_ID, ROOM_B)).rejects.toThrow(
      NotFoundException,
    );
  });
});
