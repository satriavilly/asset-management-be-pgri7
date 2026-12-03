import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Response } from "express";

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = "Terjadi kesalahan internal pada server";
    let errorName = "InternalServerError";
    let extra: Record<string, unknown> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === "string") {
        message = res;
        errorName = exception.name;
      } else if (typeof res === "object" && res !== null) {
        const resObj = res as Record<string, any>;
        message = resObj.message || exception.message;
        errorName = resObj.error || exception.name;
        if (resObj.conflicts !== undefined) {
          extra = { conflicts: resObj.conflicts };
        }
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      this.logger.warn(
        `PrismaKnownRequestError [${exception.code}]: ${exception.message}`,
      );
      switch (exception.code) {
        case "P2000":
          status = HttpStatus.BAD_REQUEST;
          errorName = "BadRequest";
          message = "Nilai input melebihi batas panjang maksimum yang diizinkan";
          break;
        case "P2002":
          status = HttpStatus.CONFLICT;
          errorName = "Conflict";
          message = "Data dengan nilai unik tersebut sudah terdaftar di sistem";
          break;
        case "P2003":
          status = HttpStatus.BAD_REQUEST;
          errorName = "BadRequest";
          message = "Referensi relasi data tidak valid atau tidak ditemukan";
          break;
        case "P2023":
          status = HttpStatus.BAD_REQUEST;
          errorName = "BadRequest";
          message = "Format pengenal (ID/UUID) tidak valid";
          break;
        case "P2025":
          status = HttpStatus.NOT_FOUND;
          errorName = "NotFound";
          message = "Data yang diminta tidak ditemukan";
          break;
        default:
          status = HttpStatus.BAD_REQUEST;
          errorName = "BadRequest";
          message = "Permintaan tidak dapat diproses karena kendala validasi data";
          break;
      }
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      this.logger.warn(`PrismaValidationError: ${exception.message}`);
      status = HttpStatus.BAD_REQUEST;
      errorName = "BadRequest";
      message = "Format data permintaan tidak valid";
    } else if (
      exception instanceof Prisma.PrismaClientInitializationError ||
      exception instanceof Prisma.PrismaClientRustPanicError
    ) {
      this.logger.error(`PrismaDatabaseError: ${exception.message}`);
      status = HttpStatus.SERVICE_UNAVAILABLE;
      errorName = "ServiceUnavailable";
      message = "Terjadi gangguan koneksi basis data. Silakan coba beberapa saat lagi";
    } else if (exception instanceof Error) {
      this.logger.error(
        `UnhandledException [${exception.name}]: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(`UnhandledNonErrorException: ${String(exception)}`);
    }

    response.status(status).json({
      success: false,
      error: errorName,
      message,
      statusCode: status,
      ...(extra ?? {}),
      timestamp: new Date().toISOString(),
    });
  }
}
