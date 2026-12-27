import { NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth";
import { viewCart } from "@/lib/service";

export async function GET(req: Request) {
  const profile = verifyUserToken(req.headers.get("authorization"));
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(viewCart(profile.userId));
}