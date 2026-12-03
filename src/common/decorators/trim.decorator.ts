import { Transform } from "class-transformer";

export const PHONE_REGEX = /^(?=(?:\D*\d){8,15}\D*$)[0-9+\-\s()]{8,25}$/;

export function Trim() {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  );
}

export function TrimOptional() {
  return Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed === "" ? undefined : trimmed;
    }
    return value;
  });
}

export function TrimNullable() {
  return Transform(({ value }: { value: unknown }) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    }
    return value;
  });
}

/**
 * Coerces numeric strings ("250000") into numbers for required numeric fields,
 * leaving invalid strings or empty values untouched so @IsNumber()/@IsInt() rejects them.
 */
export function ToNumber() {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return value;
      const parsed = Number(trimmed);
      return Number.isNaN(parsed) ? value : parsed;
    }
    return value;
  });
}

/**
 * Normalizes null/empty strings to undefined and coerces numeric strings to numbers
 * for optional numeric fields (e.g., cost, penaltyAmount).
 */
export function ToOptionalNumber() {
  return Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return undefined;
      const parsed = Number(trimmed);
      return Number.isNaN(parsed) ? value : parsed;
    }
    return value;
  });
}
