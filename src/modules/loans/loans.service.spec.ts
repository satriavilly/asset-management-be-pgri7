import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AssetCondition, AssetStatus, BorrowerType, LoanStatus, UserRole } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { CreateLoanDto } from "./dto/create-loan.dto";
import { LoansService } from "./loans.service";

const ASSET_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

describe("Loan Scheduling Conflict Logic", () => {
  function isScheduleOverlapping(
    newStart: Date,
    newEnd: Date,
    existingStart: Date,
    existingEnd: Date,
  ): boolean {
    return newStart <= existingEnd && newEnd >= existingStart;
  }

  it("should detect conflict when dates directly overlap", () => {
    expect(
      isScheduleOverlapping(
        new Date("2026-11-12"),
        new Date("2026-11-14"),
        new Date("2026-11-10"),
        new Date("2026-11-15"),
      ),
    ).toBe(true);
  });

  it("should allow booking when schedule is completely distinct", () => {
    expect(
      isScheduleOverlapping(
        new Date("2026-11-13"),
        new Date("2026-11-16"),
        new Date("2026-11-10"),
        new Date("2026-11-12"),
      ),
    ).toBe(false);
  });
});

describe("Loans DTO Validation & Service Integrity (BUG-009, tx read-back, EKSTERNAL scoping)", () => {
  it("rejects whitespace borrowerName and non-numeric borrowerPhone (BUG-009)", async () => {
    const invalid = plainToInstance(CreateLoanDto, {
      loanNo: "LOAN/2026/001",
      borrowerType: BorrowerType.EXTERNAL,
      borrowerName: "     ",
      borrowerPhone: "abc-invalid-hp",
      startDate: "2026-12-01",
      expectedReturnDate: "2026-12-02",
      purpose: "   ",
      assetItemIds: [ASSET_ID],
    });

    const errors = await validate(invalid);
    const props = errors.map((e) => e.property);
    expect(props).toContain("borrowerName");
    expect(props).toContain("borrowerPhone");
    expect(props).toContain("purpose");

    const dashesOnly = plainToInstance(CreateLoanDto, {
      loanNo: "LOAN/2026/001B",
      borrowerType: BorrowerType.EXTERNAL,
      borrowerName: "Ketua RT 04",
      borrowerPhone: "----------",
      startDate: "2026-12-01",
      expectedReturnDate: "2026-12-02",
      purpose: "Rapat warga",
      assetItemIds: [ASSET_ID],
    });
    expect((await validate(dashesOnly)).some((e) => e.property === "borrowerPhone")).toBe(true);

    const valid = plainToInstance(CreateLoanDto, {
      loanNo: "  LOAN/2026/002  ",
      borrowerType: BorrowerType.EXTERNAL,
      borrowerName: "  Ketua RT 04  ",
      borrowerPhone: " +62 812-3456-7890 ",
      startDate: "2026-12-01",
      expectedReturnDate: "2026-12-02",
      purpose: "  Rapat warga  ",
      assetItemIds: [ASSET_ID],
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.borrowerName).toBe("Ketua RT 04");
    expect(valid.borrowerPhone).toBe("+62 812-3456-7890");
  });

  it("reads back created loan inside tx (never returns null) and enforces EXTERNAL scoping", async () => {
    const tx = {
      assetLoan: {
        create: vi.fn().mockResolvedValue({ id: "loan-1", loanNo: "LOAN/2026/EXT-1" }),
        findUnique: vi.fn().mockResolvedValue({
          id: "loan-1",
          loanNo: "LOAN/2026/EXT-1",
          borrowerType: BorrowerType.EXTERNAL,
          borrowerUserId: USER_ID,
          status: LoanStatus.PENDING,
          items: [],
        }),
      },
      assetItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: ASSET_ID,
          condition: AssetCondition.GOOD,
        }),
      },
      assetLoanItem: {
        create: vi.fn().mockResolvedValue({ id: "li-1" }),
      },
    };

    const prisma = {
      assetLoan: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
      },
      assetItem: {
        findUnique: vi.fn().mockResolvedValue({
          id: ASSET_ID,
          inventoryCode: "B.02.001.PGRI7.2026",
          isDisposed: false,
          status: AssetStatus.AVAILABLE,
        }),
      },
      assetLoanItem: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    };

    const service = new LoansService(prisma as never);
    const created = await service.createLoan(
      {
        loanNo: "LOAN/2026/EXT-1",
        borrowerType: BorrowerType.INTERNAL, // attempt to spoof INTERNAL as EKSTERNAL
        borrowerName: "Warga Mitra",
        borrowerPhone: "081234567890",
        startDate: "2026-12-05",
        expectedReturnDate: "2026-12-06",
        purpose: "Acara RT",
        assetItemIds: [ASSET_ID],
      },
      { id: USER_ID, role: UserRole.EKSTERNAL },
    );

    expect(created).not.toBeNull();
    expect(tx.assetLoan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          borrowerType: BorrowerType.EXTERNAL,
          borrowerUserId: USER_ID,
        }),
      }),
    );
    expect(tx.assetLoan.findUnique).toHaveBeenCalledTimes(1);

    await service.getLoans({ id: USER_ID, role: UserRole.EKSTERNAL });
    expect(prisma.assetLoan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { borrowerUserId: USER_ID },
      }),
    );
  });
});
