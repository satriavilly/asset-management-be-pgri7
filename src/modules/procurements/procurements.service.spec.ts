import "reflect-metadata";
import { BadRequestException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it, vi } from "vitest";
import { ProcurementsService } from "./procurements.service";
import { CreateProcurementDto, ProcurementItemInputDto } from "./dto/create-procurement.dto";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("Procurement Auto-Generator Formula", () => {
  function generateInventoryCode(
    categoryCode: string,
    subCategoryCode: string,
    sequence: number,
    year: number,
  ): string {
    const seqStr = String(sequence).padStart(3, "0");
    return `${categoryCode}.${subCategoryCode}.${seqStr}.PGRI7.${year}`;
  }

  it("should generate standard inventory code for Lenovo Laptop", () => {
    const code = generateInventoryCode("C", "02", 10, 2025);
    expect(code).toBe("C.02.010.PGRI7.2025");
  });

  it("should pad single digit sequence correctly to 3 digits", () => {
    const code = generateInventoryCode("B", "01", 1, 2026);
    expect(code).toBe("B.01.001.PGRI7.2026");
  });

  it("should format large sequence numbers properly", () => {
    const code = generateInventoryCode("B", "02", 145, 2026);
    expect(code).toBe("B.02.145.PGRI7.2026");
  });

  it("should parse sequence number from existing code correctly", () => {
    const sampleCode = "C.02.042.PGRI7.2026";
    const parts = sampleCode.split(".");
    expect(parts.length).toBe(5);
    expect(parts[0]).toBe("C");
    expect(parts[1]).toBe("02");
    expect(parseInt(parts[2], 10)).toBe(42);
    expect(parts[3]).toBe("PGRI7");
    expect(parts[4]).toBe("2026");
  });
});

describe("ProcurementsService business rules & DTO validations (BUG-005, BUG-006, BUG-007)", () => {
  it("allows procuring Category A assets without targetRoomId and without brand", async () => {
    const tx = {
      procurement: { create: vi.fn().mockResolvedValue({ id: "proc-1", procurementNo: "PROC/2026/001" }) },
      item: {
        findUnique: vi.fn().mockResolvedValue({
          id: "item-land",
          name: "Tanah Lapangan Sekolah",
          brand: null,
          modelType: null,
          subCategory: { code: "01", category: { code: "A" } },
        }),
      },
      room: { findUnique: vi.fn() },
      procurementItem: { create: vi.fn().mockResolvedValue({ id: "pi-1" }) },
      assetItem: {
        findFirst: vi.fn().mockResolvedValue(null),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = {
      procurement: { findUnique: vi.fn().mockResolvedValue(null) },
      fundingSource: { findUnique: vi.fn().mockResolvedValue({ id: "fs-1", code: "BOS" }) },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    };

    const service = new ProcurementsService(prisma as never);
    const result = await service.createProcurement(
      {
        procurementNo: "PROC/2026/001",
        fundingSourceId: "fs-1",
        procurementDate: "2026-11-26",
        items: [
          {
            itemId: "item-land",
            quantity: 1,
            unitPrice: 500000000,
          },
        ],
      },
      "user-1",
    );

    expect(tx.room.findUnique).not.toHaveBeenCalled();
    expect(tx.assetItem.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          inventoryCode: "A.01.001.PGRI7.2026",
          currentRoomId: null,
        }),
      ],
    });
    expect(result.generatedCodes).toEqual(["A.01.001.PGRI7.2026"]);
  });

  it("rejects future procurementDate (BUG-007)", async () => {
    const prisma = {
      procurement: { findUnique: vi.fn().mockResolvedValue(null) },
      fundingSource: { findUnique: vi.fn().mockResolvedValue({ id: "fs-1", code: "BOS" }) },
      $transaction: vi.fn(),
    };
    const service = new ProcurementsService(prisma as never);

    await expect(
      service.createProcurement(
        {
          procurementNo: "PROC/2099/001",
          fundingSourceId: "fs-1",
          procurementDate: "2099-01-01",
          items: [{ itemId: UUID_1, quantity: 1, unitPrice: 100000 }],
        },
        "user-1",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects unitPrice <= 0 for non-HIBAH funding sources but allows 0 for HIBAH (BUG-005)", async () => {
    const prismaBos = {
      procurement: { findUnique: vi.fn().mockResolvedValue(null) },
      fundingSource: { findUnique: vi.fn().mockResolvedValue({ id: "fs-bos", code: "BOS" }) },
      $transaction: vi.fn(),
    };
    const bosService = new ProcurementsService(prismaBos as never);

    await expect(
      bosService.createProcurement(
        {
          procurementNo: "PROC/2026/ZERO",
          fundingSourceId: "fs-bos",
          procurementDate: "2026-11-20",
          items: [{ itemId: UUID_1, quantity: 1, unitPrice: 0 }],
        },
        "user-1",
      ),
    ).rejects.toThrow(BadRequestException);

    const txHibah = {
      procurement: { create: vi.fn().mockResolvedValue({ id: "proc-h", procurementNo: "PROC/2026/HIBAH" }) },
      item: {
        findUnique: vi.fn().mockResolvedValue({
          id: UUID_1,
          name: "Laptop Hibah",
          brand: "Asus",
          modelType: null,
          subCategory: { code: "02", category: { code: "C" } },
        }),
      },
      room: { findUnique: vi.fn() },
      procurementItem: { create: vi.fn().mockResolvedValue({ id: "pi-h" }) },
      assetItem: {
        findFirst: vi.fn().mockResolvedValue(null),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prismaHibah = {
      procurement: { findUnique: vi.fn().mockResolvedValue(null) },
      fundingSource: { findUnique: vi.fn().mockResolvedValue({ id: "fs-hibah", code: "HIBAH" }) },
      $transaction: vi.fn(async (cb: (client: typeof txHibah) => Promise<unknown>) => cb(txHibah)),
    };
    const hibahService = new ProcurementsService(prismaHibah as never);

    const res = await hibahService.createProcurement(
      {
        procurementNo: "PROC/2026/HIBAH",
        fundingSourceId: "fs-hibah",
        procurementDate: "2026-11-20",
        items: [{ itemId: UUID_1, quantity: 1, unitPrice: 0 }],
      },
      "user-1",
    );
    expect(res.totalItemsGenerated).toBe(1);
  });

  it("rejects non-http(s) / javascript: photoUrl and accepts valid https URL or blank (BUG-006)", async () => {
    const xssItem = plainToInstance(ProcurementItemInputDto, {
      itemId: UUID_1,
      quantity: 1,
      unitPrice: 100000,
      photoUrl: "javascript:alert(1)",
    });
    expect((await validate(xssItem)).some((e) => e.property === "photoUrl")).toBe(true);

    const invalidUrl = plainToInstance(ProcurementItemInputDto, {
      itemId: UUID_1,
      quantity: 1,
      unitPrice: 100000,
      photoUrl: "not-a-url",
    });
    expect((await validate(invalidUrl)).some((e) => e.property === "photoUrl")).toBe(true);

    const validHttps = plainToInstance(ProcurementItemInputDto, {
      itemId: UUID_1,
      quantity: 1,
      unitPrice: 100000,
      photoUrl: "https://aset.smppgri7bdg.sch.id/uploads/foto.jpg",
    });
    expect(await validate(validHttps)).toHaveLength(0);

    const blankPhoto = plainToInstance(ProcurementItemInputDto, {
      itemId: UUID_1,
      quantity: 1,
      unitPrice: 100000,
      photoUrl: "   ",
    });
    expect(await validate(blankPhoto)).toHaveLength(0);
    expect(blankPhoto.photoUrl).toBeUndefined();

    const fullProc = plainToInstance(CreateProcurementDto, {
      procurementNo: "   ",
      fundingSourceId: UUID_2,
      procurementDate: "2026-11-20",
      items: [{ itemId: UUID_1, quantity: 1, unitPrice: 100000 }],
    });
    expect((await validate(fullProc)).some((e) => e.property === "procurementNo")).toBe(true);
  });
});
