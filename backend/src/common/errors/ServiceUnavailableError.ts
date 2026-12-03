import { AppError } from "./AppError";

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "Service temporarily unavailable",
    code = "SERVICE_UNAVAILABLE",
  ) {
    super(message, 503, code)
  }
}