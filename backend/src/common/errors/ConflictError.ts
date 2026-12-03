import { AppError } from "./AppError";

export class ConflictError extends AppError {
  constructor(message = "Resource already Exists") {
    super(message, 409);
  }
}
