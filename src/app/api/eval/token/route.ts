import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { signUserToken } from "@/lib/auth";
import { createUserWithProfile } from "@/lib/db";

const EvalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  budget: z.number().positive().default(500),
});

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = EvalTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const userId = `eval_${crypto.randomUUID()}`;
  const profile = createUserWithProfile({ userId, ...parsed.data });
  const token = signUserToken(profile);

  return NextResponse.json({ token });
}