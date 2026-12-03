import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "@/prisma/prisma.service";
import { UserRole } from "@prisma/client";

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getUsers(role?: UserRole, requesterRole?: UserRole) {
    const isAdmin = requesterRole === UserRole.ADMIN;

    return this.prisma.user.findMany({
      where: role ? { role } : undefined,
      select: isAdmin
        ? {
            id: true,
            username: true,
            email: true,
            fullName: true,
            nipNuptk: true,
            phoneNumber: true,
            role: true,
            isActive: true,
            createdAt: true,
          }
        : {
            id: true,
            username: true,
            fullName: true,
            role: true,
            isActive: true,
          },
      orderBy: { fullName: "asc" },
    });
  }

  async getUserById(id: string, requesterRole?: UserRole) {
    const isAdmin = requesterRole === UserRole.ADMIN;

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: isAdmin
        ? {
            id: true,
            username: true,
            email: true,
            fullName: true,
            nipNuptk: true,
            phoneNumber: true,
            role: true,
            isActive: true,
            picRooms: true,
            createdAt: true,
          }
        : {
            id: true,
            username: true,
            fullName: true,
            role: true,
            isActive: true,
            picRooms: true,
          },
    });

    if (!user) {
      throw new NotFoundException("Pengguna tidak ditemukan");
    }

    return user;
  }

  async toggleUserActive(id: string, currentUserId?: string) {
    if (currentUserId && id === currentUserId) {
      throw new BadRequestException("Tidak dapat menonaktifkan akun Anda sendiri");
    }

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("Pengguna tidak ditemukan");

    return this.prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      select: { id: true, username: true, isActive: true },
    });
  }

  async resetPassword(id: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true },
    });
    if (!user) {
      throw new NotFoundException("Pengguna tidak ditemukan");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    const updated = await this.prisma.user.update({
      where: { id },
      data: { passwordHash },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    return {
      message: `Password akun ${updated.username} berhasil direset`,
      data: updated,
    };
  }
}
