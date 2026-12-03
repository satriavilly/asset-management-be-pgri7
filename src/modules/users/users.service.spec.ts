import "reflect-metadata";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UserRole } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsersService } from "./users.service";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { RegisterDto } from "../auth/dto/register.dto";

const USER_1 = "11111111-1111-4111-8111-111111111111";
const USER_2 = "22222222-2222-4222-8222-222222222222";

function createMockPrisma() {
  return {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
}

describe("UsersService & Auth/User DTO Validation (Checklist #05, BUG-002, BUG-012)", () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: UsersService;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new UsersService(prisma as never);
  });

  it("hashes new password and updates user on resetPassword", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: USER_2, username: "guru_lab" });
    prisma.user.update.mockImplementation(async ({ data }: any) => ({
      id: USER_2,
      username: "guru_lab",
      fullName: "Guru Lab",
      role: UserRole.GURU,
      isActive: true,
      updatedAt: new Date(),
      _savedHash: data.passwordHash,
    }));

    const res = await service.resetPassword(USER_2, "Baru#2026!");
    const updateCall = prisma.user.update.mock.calls[0][0];

    expect(updateCall.data.passwordHash).toBeDefined();
    expect(updateCall.data.passwordHash).not.toBe("Baru#2026!");
    expect(await bcrypt.compare("Baru#2026!", updateCall.data.passwordHash)).toBe(true);
    expect(res.message).toContain("guru_lab");
  });

  it("throws NotFoundException when resetting password for non-existent user", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.resetPassword(USER_2, "Baru#2026!")).rejects.toThrow(NotFoundException);
  });

  it("redacts sensitive PII fields when requester is SARPRAS, keeps them for ADMIN", async () => {
    prisma.user.findMany.mockResolvedValue([]);

    await service.getUsers(undefined, UserRole.SARPRAS);
    const sarprasSelect = prisma.user.findMany.mock.calls[0][0].select;
    expect(sarprasSelect.email).toBeUndefined();
    expect(sarprasSelect.phoneNumber).toBeUndefined();
    expect(sarprasSelect.nipNuptk).toBeUndefined();
    expect(sarprasSelect.fullName).toBe(true);

    await service.getUsers(undefined, UserRole.ADMIN);
    const adminSelect = prisma.user.findMany.mock.calls[1][0].select;
    expect(adminSelect.email).toBe(true);
    expect(adminSelect.phoneNumber).toBe(true);
    expect(adminSelect.nipNuptk).toBe(true);
  });

  it("blocks admin from deactivating their own account", async () => {
    await expect(service.toggleUserActive(USER_1, USER_1)).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("validates ResetPasswordDto and RegisterDto max length & whitespace (BUG-002)", async () => {
    const blankReset = plainToInstance(ResetPasswordDto, { newPassword: "      " });
    expect((await validate(blankReset)).some((e) => e.property === "newPassword")).toBe(true);

    const shortReset = plainToInstance(ResetPasswordDto, { newPassword: "123" });
    expect((await validate(shortReset)).some((e) => e.property === "newPassword")).toBe(true);

    const validReset = plainToInstance(ResetPasswordDto, { newPassword: "Pgri7Baru#2026!" });
    expect(await validate(validReset)).toHaveLength(0);

    const oversizedRegister = plainToInstance(RegisterDto, {
      username: "u".repeat(60),
      email: `${"a".repeat(95)}@example.com`,
      password: "Password#123",
      fullName: "A".repeat(120),
      role: UserRole.GURU,
    });
    const regErrors = await validate(oversizedRegister);
    const props = regErrors.map((e) => e.property);
    expect(props).toContain("username");
    expect(props).toContain("email");
    expect(props).toContain("fullName");
  });
});
