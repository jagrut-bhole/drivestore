import { randomUUID } from "crypto";

export const seed = randomUUID().replace(/-/g, "").slice(0, 12);
