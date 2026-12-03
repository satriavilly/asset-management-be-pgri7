import { PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting SMP PGRI 7 Bandung Master Data Seeding...");

  // 1. Funding Sources
  const fundingSources = [
    { code: "SWADAYA", name: "Swadaya Sekolah", description: "Dana Mandiri / SPP / Komite Sekolah" },
    { code: "RMP", name: "Bantuan RMP", description: "Bantuan Rawat Mandiri Pendidikan (Pemerintah Kota Bandung)" },
    { code: "BOS", name: "BOS Reguler", description: "Bantuan Operasional Sekolah (Pemerintah Pusat)" },
    { code: "HIBAH", name: "Bantuan Hibah", description: "Hibah / Bantuan Khusus Pemerintah atau Alumni" },
  ];

  for (const fs of fundingSources) {
    await prisma.fundingSource.upsert({
      where: { code: fs.code },
      update: {},
      create: fs,
    });
  }
  console.log("✅ Funding sources seeded.");

  // 2. Categories & Sub-Categories (Buku Induk PGRI 7 Standard + Default Umur Aset)
  const categoryCatalog: {
    code: string;
    name: string;
    description: string;
    subCategories: { code: string; name: string; usefulLifeYears: number | null }[];
  }[] = [
    {
      code: "A",
      name: "Tanah dan Bangunan",
      description: "Aset tetap berupa lahan, gedung, dan prasarana fisik dasar",
      subCategories: [
        { code: "01", name: "Tanah", usefulLifeYears: null },
        { code: "02", name: "Bangunan", usefulLifeYears: 20 },
        { code: "03", name: "Lain-lain", usefulLifeYears: 10 },
      ],
    },
    {
      code: "B",
      name: "Meubelair",
      description: "Perabotan mebel kelas, kantor, dan ruang rapat",
      subCategories: [
        { code: "01", name: "Meja Siswa", usefulLifeYears: 5 },
        { code: "02", name: "Kursi Siswa", usefulLifeYears: 5 },
        { code: "03", name: "Meja Guru", usefulLifeYears: 5 },
        { code: "04", name: "Kursi Guru", usefulLifeYears: 5 },
        { code: "05", name: "Kursi Stainless", usefulLifeYears: 8 },
        { code: "06", name: "Kursi Meeting", usefulLifeYears: 5 },
        { code: "07", name: "Kursi Lipat", usefulLifeYears: 5 },
        { code: "08", name: "Kursi Plastik", usefulLifeYears: 3 },
        { code: "09", name: "Lemari", usefulLifeYears: 10 },
        { code: "10", name: "File Kabinet", usefulLifeYears: 10 },
        { code: "11", name: "Loker", usefulLifeYears: 10 },
        { code: "12", name: "Brankas", usefulLifeYears: 15 },
        { code: "13", name: "Bufet", usefulLifeYears: 10 },
        { code: "14", name: "Papan Tulis", usefulLifeYears: 5 },
        { code: "15", name: "Meja Rapat", usefulLifeYears: 8 },
        { code: "16", name: "Mading", usefulLifeYears: 5 },
        { code: "17", name: "Lain-lain", usefulLifeYears: 5 },
      ],
    },
    {
      code: "C",
      name: "Elektronik",
      description: "Peralatan komputasi, multimedia, audio visual, dan elektronik",
      subCategories: [
        { code: "01", name: "Komputer", usefulLifeYears: 4 },
        { code: "02", name: "Laptop", usefulLifeYears: 4 },
        { code: "03", name: "Printer", usefulLifeYears: 4 },
        { code: "04", name: "Scanner", usefulLifeYears: 4 },
        { code: "05", name: "Radio", usefulLifeYears: 5 },
        { code: "06", name: "Proyektor", usefulLifeYears: 5 },
        { code: "07", name: "Kamera Foto", usefulLifeYears: 5 },
        { code: "08", name: "Handycam", usefulLifeYears: 5 },
        { code: "09", name: "Televisi", usefulLifeYears: 5 },
        { code: "10", name: "Speaker", usefulLifeYears: 5 },
        { code: "11", name: "Amplifier", usefulLifeYears: 5 },
        { code: "12", name: "Telpon/HP", usefulLifeYears: 3 },
        { code: "13", name: "UPS/Stabilizer", usefulLifeYears: 3 },
        { code: "14", name: "CCTV", usefulLifeYears: 5 },
        { code: "15", name: "AC", usefulLifeYears: 5 },
        { code: "16", name: "Dispenser", usefulLifeYears: 4 },
        { code: "17", name: "Megaphone", usefulLifeYears: 4 },
        { code: "18", name: "Kipas Angin", usefulLifeYears: 4 },
        { code: "19", name: "Mesin Fotocopy", usefulLifeYears: 5 },
        { code: "20", name: "Lain-lain", usefulLifeYears: 4 },
      ],
    },
    {
      code: "D",
      name: "Mekanik",
      description: "Peralatan mekanik dan pertukangan mesin",
      subCategories: [
        { code: "01", name: "Bor", usefulLifeYears: 5 },
        { code: "02", name: "Lain-lain", usefulLifeYears: 5 },
      ],
    },
    {
      code: "E",
      name: "Alat Rumah Tangga",
      description: "Perlengkapan kebersihan, sanitasi, dan tangga",
      subCategories: [
        { code: "01", name: "Tangga", usefulLifeYears: 8 },
        { code: "02", name: "Kompor Gas", usefulLifeYears: 5 },
        { code: "03", name: "Tabung Gas", usefulLifeYears: 8 },
        { code: "04", name: "Alat Makan Minum", usefulLifeYears: 3 },
        { code: "05", name: "Alat Pertukangan", usefulLifeYears: 5 },
        { code: "06", name: "Alat Kebersihan", usefulLifeYears: 2 },
        { code: "07", name: "Lain-lain", usefulLifeYears: 3 },
      ],
    },
    {
      code: "F",
      name: "Pendukung KBM",
      description: "Alat peraga edukasi, laboratorium, kesenian, dan olahraga",
      subCategories: [
        { code: "01", name: "Pramuka/Paskibra", usefulLifeYears: 4 },
        { code: "02", name: "Alat Seni", usefulLifeYears: 5 },
        { code: "03", name: "Alat Musik", usefulLifeYears: 5 },
        { code: "04", name: "Alat UKS", usefulLifeYears: 5 },
        { code: "05", name: "Alat Olahraga", usefulLifeYears: 4 },
        { code: "06", name: "Buku Perpustakaan", usefulLifeYears: 5 },
        { code: "07", name: "Alat Peraga Matematika", usefulLifeYears: 5 },
        { code: "08", name: "Alat Peraga IPA", usefulLifeYears: 5 },
        { code: "09", name: "Alat Peraga IPS", usefulLifeYears: 5 },
        { code: "10", name: "Lain-lain", usefulLifeYears: 5 },
      ],
    },
    {
      code: "G",
      name: "ATK (Habis Pakai)",
      description: "Alat tulis kantor dan bahan habis pakai operasional",
      subCategories: [
        { code: "01", name: "Kertas A4", usefulLifeYears: 1 },
        { code: "02", name: "Kertas F4", usefulLifeYears: 1 },
        { code: "03", name: "Pulpen", usefulLifeYears: 1 },
        { code: "04", name: "Pensil", usefulLifeYears: 1 },
        { code: "05", name: "Spidol", usefulLifeYears: 1 },
        { code: "06", name: "Penghapus Papan Tulis", usefulLifeYears: 1 },
        { code: "07", name: "Tinta Printer", usefulLifeYears: 1 },
        { code: "08", name: "Bak Stempel", usefulLifeYears: 1 },
        { code: "09", name: "Isi Hekter", usefulLifeYears: 1 },
        { code: "10", name: "Lakban Bening", usefulLifeYears: 1 },
        { code: "11", name: "Lakban Hitam", usefulLifeYears: 1 },
        { code: "12", name: "Kertas Jilid", usefulLifeYears: 1 },
        { code: "13", name: "Amplop", usefulLifeYears: 1 },
        { code: "14", name: "Map", usefulLifeYears: 1 },
        { code: "15", name: "Tinta Spidol", usefulLifeYears: 1 },
        { code: "16", name: "Double Tape", usefulLifeYears: 1 },
        { code: "17", name: "Lain-lain", usefulLifeYears: 1 },
      ],
    },
  ];

  for (const cat of categoryCatalog) {
    const createdCat = await prisma.category.upsert({
      where: { code: cat.code },
      update: { name: cat.name, description: cat.description },
      create: {
        code: cat.code,
        name: cat.name,
        description: cat.description,
      },
    });

    for (const sub of cat.subCategories) {
      const upsertedSub = await prisma.subCategory.upsert({
        where: {
          categoryId_code: {
            categoryId: createdCat.id,
            code: sub.code,
          },
        },
        update: { name: sub.name },
        create: {
          categoryId: createdCat.id,
          code: sub.code,
          name: sub.name,
          usefulLifeYears: sub.usefulLifeYears,
        },
      });

      // Backfill default usefulLifeYears on existing rows that do not have one yet
      if (upsertedSub.usefulLifeYears === null && sub.usefulLifeYears !== null) {
        await prisma.subCategory.update({
          where: { id: upsertedSub.id },
          data: { usefulLifeYears: sub.usefulLifeYears },
        });
      }
    }
  }
  console.log("✅ Categories (A-G) and sub-categories seeded.");

  // 3. Default Users with secure hashed password
  const defaultPassword = await bcrypt.hash("Pgri7Bdg#2026!", 10);
  const defaultUsers = [
    {
      username: "admin",
      email: "admin@smppgri7bdg.sch.id",
      fullName: "Administrator TU",
      role: UserRole.ADMIN,
      phoneNumber: "081234567801",
    },
    {
      username: "sarpras",
      email: "sarpras@smppgri7bdg.sch.id",
      fullName: "Wakasek Bidang Sarpras",
      role: UserRole.SARPRAS,
      phoneNumber: "081234567802",
    },
    {
      username: "kepsek",
      email: "kepsek@smppgri7bdg.sch.id",
      fullName: "Kepala Sekolah SMP PGRI 7",
      role: UserRole.KEPSEK,
      phoneNumber: "081234567803",
    },
    {
      username: "guru_lab",
      email: "gurulab@smppgri7bdg.sch.id",
      fullName: "Drs. Ahmad Hidayat (PJ Lab Komputer)",
      role: UserRole.GURU,
      nipNuptk: "197805122005011002",
      phoneNumber: "081234567804",
    },
    {
      username: "eksternal_rt",
      email: "rt04@kencanawangi.net",
      fullName: "Ketua RT 04 Kencanawangi (Warga Mitra)",
      role: UserRole.EKSTERNAL,
      phoneNumber: "081234567805",
    },
  ];

  for (const u of defaultUsers) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: { role: u.role, fullName: u.fullName },
      create: {
        username: u.username,
        email: u.email,
        passwordHash: defaultPassword,
        fullName: u.fullName,
        role: u.role,
        nipNuptk: u.nipNuptk,
        phoneNumber: u.phoneNumber,
      },
    });
  }
  console.log("✅ Default users (ADMIN, SARPRAS, KEPSEK, GURU, EKSTERNAL) seeded.");

  // 4. Default Rooms
  const guruUser = await prisma.user.findUnique({ where: { username: "guru_lab" } });

  const defaultRooms = [
    { code: "R-KEPSEK", name: "Ruang Kepala Sekolah", buildingName: "Gedung Utama", floor: 1 },
    { code: "R-TU", name: "Ruang Tata Usaha", buildingName: "Gedung Utama", floor: 1 },
    { code: "R-GURU", name: "Ruang Guru", buildingName: "Gedung Utama", floor: 1 },
    { code: "LAB-KOMP-1", name: "Laboratorium Komputer 1", buildingName: "Gedung B", floor: 2, picUserId: guruUser?.id },
    { code: "LAB-IPA", name: "Laboratorium IPA", buildingName: "Gedung B", floor: 2 },
    { code: "PERPUS", name: "Perpustakaan Sekolah", buildingName: "Gedung Utama", floor: 2 },
    { code: "KELAS-7A", name: "Ruang Kelas 7A", buildingName: "Gedung A", floor: 1 },
    { code: "KELAS-8A", name: "Ruang Kelas 8A", buildingName: "Gedung A", floor: 2 },
    { code: "KELAS-9A", name: "Ruang Kelas 9A", buildingName: "Gedung A", floor: 2 },
  ];

  for (const r of defaultRooms) {
    await prisma.room.upsert({
      where: { code: r.code },
      update: { name: r.name, buildingName: r.buildingName, floor: r.floor },
      create: r,
    });
  }
  console.log("✅ Default rooms seeded.");

  console.log("✨ Master data seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
