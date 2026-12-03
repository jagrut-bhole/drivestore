import { AppError } from "./AppError";

export class UnauthorizedError extends AppError {
  constructor(message = "Invalid Credentials") {
    super(message, 401);
  }
}
