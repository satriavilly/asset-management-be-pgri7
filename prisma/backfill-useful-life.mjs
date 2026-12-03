import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Idempotent one-time backfill for `sub_categories.useful_life_years`.
 * Only runs if NO sub-category in the database has `usefulLifeYears` populated yet,
 * so manual edits by Admin/Sarpras (including intentionally clearing to null) are never overwritten.
 */
const DEFAULT_USEFUL_LIFE_MAP = {
  A: {
    "01": null, // Tanah (tidak terbatas)
    "02": 20,   // Bangunan
    "03": 10,
  },
  B: {
    "01": 5, "02": 5, "03": 5, "04": 5, "05": 8,
    "06": 5, "07": 5, "08": 3, "09": 10, "10": 10,
    "11": 10, "12": 15, "13": 10, "14": 5, "15": 8,
    "16": 5, "17": 5,
  },
  C: {
    "01": 4, "02": 4, "03": 4, "04": 4, "05": 5,
    "06": 5, "07": 5, "08": 5, "09": 5, "10": 5,
    "11": 5, "12": 3, "13": 3, "14": 5, "15": 5,
    "16": 4, "17": 4, "18": 4, "19": 5, "20": 4,
  },
  D: {
    "01": 5, "02": 5,
  },
  E: {
    "01": 8, "02": 5, "03": 8, "04": 3, "05": 5,
    "06": 2, "07": 3,
  },
  F: {
    "01": 4, "02": 5, "03": 5, "04": 5, "05": 4,
    "06": 5, "07": 5, "08": 5, "09": 5, "10": 5,
  },
  G: {
    "01": 1, "02": 1, "03": 1, "04": 1, "05": 1,
    "06": 1, "07": 1, "08": 1, "09": 1, "10": 1,
    "11": 1, "12": 1, "13": 1, "14": 1, "15": 1,
    "16": 1, "17": 1,
  },
};

async function main() {
  const populatedCount = await prisma.subCategory.count({
    where: { usefulLifeYears: { not: null } },
  });

  if (populatedCount > 0) {
    console.log(
      `[backfill-useful-life] Skipped (${populatedCount} sub-categories already have useful_life_years).`,
    );
    return;
  }

  const subCategories = await prisma.subCategory.findMany({
    include: { category: { select: { code: true } } },
  });

  let updated = 0;
  for (const sub of subCategories) {
    const catDefaults = DEFAULT_USEFUL_LIFE_MAP[sub.category.code];
    if (!catDefaults) continue;

    const years = Object.prototype.hasOwnProperty.call(catDefaults, sub.code)
      ? catDefaults[sub.code]
      : 5;

    if (years !== null && years !== undefined) {
      await prisma.subCategory.update({
        where: { id: sub.id },
        data: { usefulLifeYears: years },
      });
      updated += 1;
    }
  }

  console.log(`[backfill-useful-life] Backfilled ${updated} sub-categories with default useful_life_years.`);
}

main()
  .catch((err) => {
    console.error("[backfill-useful-life] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
