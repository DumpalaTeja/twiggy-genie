import jwt from "jsonwebtoken";
import { UserProfile } from "./db";

const JWT_SECRET = process.env.JWT_SECRET || "twiggy-genie-super-secret-2026";

export function signUserToken(profile: UserProfile): string {
  return jwt.sign(profile, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyUserToken(authHeader: string | null): UserProfile | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  try {
    return jwt.verify(token, JWT_SECRET) as UserProfile;
  } catch {
    return null;
  }
}