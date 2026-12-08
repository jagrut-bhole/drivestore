export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code: string = "APP_ERROR",
  ) {
    super(message);

    this.name = this.constructor.name;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}
