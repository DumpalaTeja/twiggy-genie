import fs from "fs";
import path from "path";

export interface UserProfile {
  userId: string;
  email?: string;
  passwordHash?: string;
  address?: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget: number;
}

export interface CartItem {
  dishId: string;
  restaurantId: string;
  name: string;
  price: number;
  qty: number;
}

export interface ConfirmationToken {
  id: string;
  userId: string;
  cartSnapshot: CartItem[];
  total: number;
  expiresAt: number;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface Order {
  orderId: string;
  userId: string;
  items: CartItem[];
  total: number;
  status: OrderStatus;
  createdAt: number;
  statusUpdatedAt: number;
}

const g = globalThis as unknown as {
  __twiggy?: {
    restaurants: Record<string, unknown>[];
    dishes: Record<string, unknown>[];
    users: Map<string, UserProfile>;
    carts: Map<string, CartItem[]>;
    confirmations: Map<string, ConfirmationToken>;
    orders: Map<string, Order>;
  };
};

if (!g.__twiggy) {
  const dataDir = path.join(process.cwd(), "data");
  const readJson = (name: string) => {
    const file = path.join(dataDir, name);
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  };

  g.__twiggy = {
    restaurants: readJson("restaurants.json"),
    dishes: readJson("dishes.json"),
    users: new Map(),
    carts: new Map(),
    confirmations: new Map(),
    orders: new Map(),
  };
}

export const db = g.__twiggy;

export function createUserWithProfile(profile: UserProfile) {
  db.users.set(profile.userId, profile);
  if (!db.carts.has(profile.userId)) db.carts.set(profile.userId, []);
  return profile;
}