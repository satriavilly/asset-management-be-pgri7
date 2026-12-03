import "reflect-metadata";
import { HttpStatus } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it, vi } from "vitest";
import { GlobalHttpExceptionFilter } from "./http-exception.filter";
import { ROLES_KEY } from "../decorators/roles.decorator";
import { AssetsController } from "@/modules/assets/assets.controller";
import { MasterController } from "@/modules/master/master.controller";
import { ReportsController } from "@/modules/reports/reports.controller";
import { DisposalsController } from "@/modules/disposals/disposals.controller";
import { AuditsController } from "@/modules/audits/audits.controller";
import { ProcurementsController } from "@/modules/procurements/procurements.controller";
import { LoansController } from "@/modules/loans/loans.controller";
import { MaintenancesController } from "@/modules/maintenances/maintenances.controller";
import { MutationsController } from "@/modules/mutations/mutations.controller";
import { UsersController } from "@/modules/users/users.controller";
import { CreateDisposalDto } from "@/modules/disposals/dto/create-disposal.dto";
import { DisposalMethod, DisposalReason } from "@prisma/client";

function runFilter(exception: unknown) {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  };

  const filter = new GlobalHttpExceptionFilter();
  filter.catch(exception, host as never);
  return {
    statusCode: status.mock.calls[0][0],
    body: json.mock.calls[0][0],
  };
}

function getRoles(controller: any, methodName: string): UserRole[] | undefined {
  return Reflect.getMetadata(ROLES_KEY, controller.prototype[methodName]);
}

describe("GlobalHttpExceptionFilter Prisma Sanitization (BUG-002)", () => {
  it("maps Prisma P2000 (value too long) to 400 without leaking PrismaClientKnownRequestError", () => {
    const prismaErr = new Prisma.PrismaClientKnownRequestError(
      "The provided value for the column is too long for the column's type. Column: full_name",
      { code: "P2000", clientVersion: "6.19.3" },
    );

    const { statusCode, body } = runFilter(prismaErr);
    expect(statusCode).toBe(HttpStatus.BAD_REQUEST);
    expect(body.error).toBe("BadRequest");
    expect(JSON.stringify(body)).not.toContain("PrismaClient");
    expect(JSON.stringify(body)).not.toContain("full_name");
  });

  it("maps Prisma P2002 to 409, P2023 to 400, and P2025 to 404", () => {
    const p2002 = runFilter(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "6.19.3",
      }),
    );
    expect(p2002.statusCode).toBe(HttpStatus.CONFLICT);

    const p2023 = runFilter(
      new Prisma.PrismaClientKnownRequestError("Inconsistent column data: invalid uuid", {
        code: "P2023",
        clientVersion: "6.19.3",
      }),
    );
    expect(p2023.statusCode).toBe(HttpStatus.BAD_REQUEST);

    const p2025 = runFilter(
      new Prisma.PrismaClientKnownRequestError("Record not found", {
        code: "P2025",
        clientVersion: "6.19.3",
      }),
    );
    expect(p2025.statusCode).toBe(HttpStatus.NOT_FOUND);
  });

  it("sanitizes unhandled Error into generic 500 without leaking stack or message", () => {
    const { statusCode, body } = runFilter(new Error("SELECT * FROM users password_hash secret"));
    expect(statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(body.error).toBe("InternalServerError");
    expect(JSON.stringify(body)).not.toContain("password_hash");
  });
});

describe("Controller RBAC Guards & Disposals URL Validation (BUG-004, BUG-006, BUG-012, Checklist #05)", () => {
  it("blocks EKSTERNAL from internal inventory, master, dashboard, reports, disposals, audits, procurements, mutations, maintenances", () => {
    const blockedForExternal: [any, string][] = [
      [AssetsController, "getAssets"],
      [AssetsController, "getAssetById"],
      [MasterController, "getCategories"],
      [MasterController, "getSubCategories"],
      [MasterController, "getItems"],
      [MasterController, "getRooms"],
      [MasterController, "getFundingSources"],
      [ReportsController, "getExecutiveDashboard"],
      [ReportsController, "exportBukuIndukExcel"],
      [ReportsController, "getDirReport"],
      [DisposalsController, "getDisposals"],
      [DisposalsController, "getDisposalById"],
      [DisposalsController, "getDisposalBast"],
      [AuditsController, "getSessions"],
      [AuditsController, "getReconciliation"],
      [ProcurementsController, "getProcurements"],
      [ProcurementsController, "getProcurementById"],
      [MutationsController, "getMutations"],
      [MutationsController, "getMutationBast"],
      [MaintenancesController, "getMaintenances"],
      [MaintenancesController, "reportDamage"],
    ];

    for (const [ctrl, method] of blockedForExternal) {
      const roles = getRoles(ctrl, method);
      expect(roles, `${ctrl.name}.${method} must define @Roles()`).toBeDefined();
      expect(roles, `${ctrl.name}.${method} must NOT allow EKSTERNAL`).not.toContain(
        UserRole.EKSTERNAL,
      );
    }
  });

  it("allows EKSTERNAL and KEPSEK on non-financial loanable asset catalog & loan read endpoints", () => {
    expect(getRoles(AssetsController, "getLoanableAssets")).toEqual(
      expect.arrayContaining([UserRole.EKSTERNAL, UserRole.KEPSEK]),
    );
    expect(getRoles(LoansController, "getAvailableAssets")).toEqual(
      expect.arrayContaining([UserRole.EKSTERNAL, UserRole.KEPSEK]),
    );
    expect(getRoles(LoansController, "checkAvailability")).toEqual(
      expect.arrayContaining([UserRole.EKSTERNAL, UserRole.KEPSEK]),
    );
    expect(getRoles(LoansController, "createLoan")).toContain(UserRole.EKSTERNAL);
    expect(getRoles(LoansController, "getLoans")).toContain(UserRole.EKSTERNAL);
  });

  it("blocks GURU from disposals & Buku Induk Excel, blocks KEPSEK from mutations/loans/maintenance writes, restricts resetPassword to ADMIN", () => {
    expect(getRoles(DisposalsController, "getDisposals")).not.toContain(UserRole.GURU);
    expect(getRoles(DisposalsController, "getDisposalById")).not.toContain(UserRole.GURU);
    expect(getRoles(DisposalsController, "getDisposalBast")).not.toContain(UserRole.GURU);
    expect(getRoles(ReportsController, "exportBukuIndukExcel")).not.toContain(UserRole.GURU);

    expect(getRoles(LoansController, "createLoan")).not.toContain(UserRole.KEPSEK);
    expect(getRoles(MaintenancesController, "reportDamage")).not.toContain(UserRole.KEPSEK);

    expect(getRoles(UsersController, "resetPassword")).toEqual([UserRole.ADMIN]);
  });

  it("rejects non-http(s) evidenceDocUrl in CreateDisposalDto (BUG-006)", async () => {
    const invalid = plainToInstance(CreateDisposalDto, {
      disposalNo: "BAST/2026/001",
      assetItemId: "11111111-1111-4111-8111-111111111111",
      disposalDate: "2026-11-20",
      disposalMethod: DisposalMethod.SCRAP_DESTROY,
      reason: DisposalReason.DAMAGED_BEYOND_REPAIR,
      witness1Name: "Saksi 1",
      witness1Role: "Wakasek",
      witness2Name: "Saksi 2",
      witness2Role: "TU",
      evidenceDocUrl: "javascript:alert(1)",
    });

    const errors = await validate(invalid);
    expect(errors.some((e) => e.property === "evidenceDocUrl")).toBe(true);
  });
});
