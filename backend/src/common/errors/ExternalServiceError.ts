import { AppError } from "./AppError";

export class ExternalServiceError extends AppError {
  constructor(
    message = "External Service Failure",
    code = "EXTERNAL_SERVICE_FAILURE"
  ) {
    super(message, 502, code);
  }
}