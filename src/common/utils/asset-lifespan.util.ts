export interface AssetLifespanInfo {
  usefulLifeYears: number | null;
  usefulLifeEndDate: string | null;
  remainingUsefulLifeDays: number | null;
  isUsefulLifeExpired: boolean;
}

const MS_PER_DAY = 86_400_000;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns YYYY-MM-DD for the current date in WIB (Asia/Jakarta, UTC+7).
 */
export function getTodayWibDateString(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

/**
 * Extracts a YYYY-MM-DD calendar date string from a Date or ISO date string.
 * Returns null if invalid.
 */
export function extractIsoDateString(input: Date | string | null | undefined): string | null {
  if (!input) return null;

  if (typeof input === "string") {
    const trimmed = input.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const probe = new Date(Date.UTC(year, month - 1, day));
      if (
        probe.getUTCFullYear() === year &&
        probe.getUTCMonth() === month - 1 &&
        probe.getUTCDate() === day
      ) {
        return `${match[1]}-${match[2]}-${match[3]}`;
      }
      return null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 10);
  }

  if (Number.isNaN(input.getTime())) return null;
  return input.toISOString().slice(0, 10);
}

/**
 * Formats a YYYY-MM-DD string into DD/MM/YYYY for Indonesian school reports.
 */
export function formatIsoToDmy(isoDate: string | null | undefined): string {
  if (!isoDate) return "-";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "-";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Computes useful life expiration metadata for an asset based on its procurement date
 * and its sub-category's usefulLifeYears (exact calendar year addition, Feb-29 safe).
 */
export function computeAssetLifespan(
  procurementDate: Date | string | null | undefined,
  usefulLifeYears: number | null | undefined,
  referenceDate: Date | string = new Date(),
): AssetLifespanInfo {
  if (
    usefulLifeYears === null ||
    usefulLifeYears === undefined ||
    !Number.isInteger(usefulLifeYears) ||
    usefulLifeYears <= 0
  ) {
    return {
      usefulLifeYears: null,
      usefulLifeEndDate: null,
      remainingUsefulLifeDays: null,
      isUsefulLifeExpired: false,
    };
  }

  const startIso = extractIsoDateString(procurementDate);
  if (!startIso) {
    return {
      usefulLifeYears,
      usefulLifeEndDate: null,
      remainingUsefulLifeDays: null,
      isUsefulLifeExpired: false,
    };
  }

  const [startYear, startMonth, startDay] = startIso.split("-").map(Number);
  const endYear = startYear + usefulLifeYears;
  const endDay =
    startMonth === 2 && startDay === 29 && !isLeapYear(endYear) ? 28 : startDay;

  const endIso = `${String(endYear).padStart(4, "0")}-${String(startMonth).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;

  const todayIso =
    typeof referenceDate === "string"
      ? extractIsoDateString(referenceDate) ?? getTodayWibDateString()
      : getTodayWibDateString(referenceDate);

  const [todayYear, todayMonth, todayDay] = todayIso.split("-").map(Number);
  const endUtcMs = Date.UTC(endYear, startMonth - 1, endDay);
  const todayUtcMs = Date.UTC(todayYear, todayMonth - 1, todayDay);
  const remainingUsefulLifeDays = Math.round((endUtcMs - todayUtcMs) / MS_PER_DAY);

  return {
    usefulLifeYears,
    usefulLifeEndDate: endIso,
    remainingUsefulLifeDays,
    isUsefulLifeExpired: remainingUsefulLifeDays < 0,
  };
}

/**
 * Attaches computed useful-life fields to an asset record that includes
 * procurement.procurementDate and item.subCategory.usefulLifeYears.
 */
export function withAssetLifespan<
  T extends {
    procurement?: { procurementDate?: Date | string | null } | null;
    item?: { subCategory?: { usefulLifeYears?: number | null } | null } | null;
  },
>(asset: T, referenceDate?: Date | string): T & AssetLifespanInfo {
  const lifespan = computeAssetLifespan(
    asset.procurement?.procurementDate,
    asset.item?.subCategory?.usefulLifeYears,
    referenceDate,
  );
  return {
    ...asset,
    ...lifespan,
  };
}
