import { Role } from "@prisma/client";

export interface AuthenticatedUser {
  id: string;
  role: Role;
  internId: string | null;
  batchId: string | null;
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
