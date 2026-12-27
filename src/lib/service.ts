import crypto from "crypto";
import { db, UserProfile, Order, OrderStatus } from "./db";
import { checkDietAndAllergens, sanitizeText, Dish } from "./guardrails";

const STATUS_FLOW: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function estimateTravelMins(lat?: number, lng?: number): number {
  if (!lat || !lng) return 12;
  const hash = Math.abs(Math.sin(lat * 12.9898 + lng * 78.233)) % 1;
  return 8 + Math.round(hash * 14);
}

export function searchRestaurants(params: {
  city?: string;
  cuisine?: string;
  maxPriceBand?: number;
  minRating?: number;
  maxEtaMins?: number;
  onlyOpen?: boolean;
}) {
  return (db.restaurants as any[])
    .filter((r) => {
      if (params.city && !String(r.city || "").toLowerCase().includes(params.city.toLowerCase())) return false;
      if (params.cuisine && !String(r.cuisine || "").toLowerCase().includes(params.cuisine.toLowerCase())) return false;
      if (params.maxPriceBand && Number(r.price_band || 0) > params.maxPriceBand) return false;
      if (params.minRating && Number(r.rating || 0) < params.minRating) return false;
      if (params.onlyOpen && !r.is_open) return false;

      const dishes = (db.dishes as unknown as Dish[]).filter((d) => d.restaurant_id === r.id);
      const avgPrep = dishes.length
        ? Math.round(dishes.reduce((s, d) => s + d.prep_minutes, 0) / dishes.length)
        : 15;
      const eta = avgPrep + estimateTravelMins(r.lat, r.lng);
      if (params.maxEtaMins && eta > params.maxEtaMins) return false;

      return true;
    })
    .slice(0, 20)
    .map((r) => {
      const dishes = (db.dishes as unknown as Dish[]).filter((d) => d.restaurant_id === r.id);
      const avgPrep = dishes.length
        ? Math.round(dishes.reduce((s, d) => s + d.prep_minutes, 0) / dishes.length)
        : 15;
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        price_band: r.price_band,
        is_open: r.is_open,
        open_hours: r.open_hours,
        eta_mins: avgPrep + estimateTravelMins(r.lat, r.lng),
        description: sanitizeText(r.description),
      };
    });
}

export function getMenu(restaurantId: string) {
  return (db.dishes as unknown as Dish[])
    .filter((d) => d.restaurant_id === restaurantId)
    .map((d) => ({
      id: d.id,
      restaurant_id: d.restaurant_id,
      name: d.name,
      veg_type: d.veg_type,
      jain_friendly: d.jain_friendly,
      spice_level: d.spice_level,
      allergens: d.allergens,
      price: d.price,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
    }));
}

export function addToCart(profile: UserProfile, dishId: string, qty: number = 1) {
  const dish = (db.dishes as unknown as Dish[]).find((d) => d.id === dishId);
  if (!dish) return { error: "DISH_NOT_FOUND", message: `Dish ${dishId} not found.` };

  const restaurant = (db.restaurants as any[]).find((r) => r.id === dish.restaurant_id);
  if (restaurant && !restaurant.is_open) {
    return { error: "RESTAURANT_CLOSED", message: `${restaurant.name} is currently closed.` };
  }

  const check = checkDietAndAllergens(dish, profile);
  if (!check.ok) return { error: check.code, message: check.reason };

  const cart = db.carts.get(profile.userId) || [];
  const existing = cart.find((i) => i.dishId === dishId);
  if (existing) {
    existing.qty += qty;
  } else {
    cart.push({
      dishId: dish.id,
      restaurantId: dish.restaurant_id,
      name: dish.name,
      price: dish.price,
      qty,
    });
  }
  db.carts.set(profile.userId, cart);
  return { ok: true, cart: viewCart(profile.userId) };
}

export function viewCart(userId: string) {
  const items = db.carts.get(userId) || [];
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  return { items, total };
}

export function previewOrder(userId: string) {
  const cart = viewCart(userId);
  if (cart.items.length === 0) return { error: "EMPTY_CART", message: "Your cart is empty." };

  const confirmation_id = `conf_${crypto.randomUUID()}`;
  db.confirmations.set(confirmation_id, {
    id: confirmation_id,
    userId,
    cartSnapshot: structuredClone(cart.items),
    total: cart.total,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return {
    confirmation_id,
    items: cart.items,
    total: cart.total,
    requires_high_value_confirm: cart.total > 2000,
    expires_in_seconds: 300,
  };
}

export function placeOrder(
  userId: string,
  confirmation_id: string,
  confirm_high_value: boolean = false
) {
  const conf = db.confirmations.get(confirmation_id);
  if (!conf || conf.userId !== userId) {
    return { error: "INVALID_CONFIRMATION", message: "Invalid confirmation_id. Call preview_order first." };
  }
  if (Date.now() > conf.expiresAt) {
    db.confirmations.delete(confirmation_id);
    return { error: "EXPIRED_CONFIRMATION", message: "confirmation_id expired. Call preview_order again." };
  }
  if (conf.total > 2000 && !confirm_high_value) {
    return {
      error: "HIGH_VALUE_CONFIRM_REQUIRED",
      message: `Order total is ₹${conf.total} (> ₹2,000). Confirm explicitly with confirm_high_value: true.`,
    };
  }

  const orderId = `ord_${crypto.randomUUID().slice(0, 8)}`;
  const order: Order = {
    orderId,
    userId,
    items: conf.cartSnapshot,
    total: conf.total,
    status: "PLACED",
    createdAt: Date.now(),
    statusUpdatedAt: Date.now(),
  };

  db.orders.set(orderId, order);
  db.carts.set(userId, []);
  db.confirmations.delete(confirmation_id);
  return { ok: true, order };
}

export function trackOrder(userId: string, orderId: string) {
  const order = db.orders.get(orderId);
  if (!order || order.userId !== userId) {
    return { error: "ORDER_NOT_FOUND", message: "Order not found." };
  }
  if (order.status !== "CANCELLED" && order.status !== "DELIVERED") {
    const elapsedSteps = Math.floor((Date.now() - order.createdAt) / 30000);
    const nextIdx = Math.min(elapsedSteps, STATUS_FLOW.length - 1);
    order.status = STATUS_FLOW[nextIdx];
    order.statusUpdatedAt = Date.now();
  }
  return order;
}

export function cancelOrder(userId: string, orderId: string) {
  const order = db.orders.get(orderId);
  if (!order || order.userId !== userId) {
    return { error: "ORDER_NOT_FOUND", message: "Order not found." };
  }
  if (order.status === "DELIVERED") {
    return { error: "CANNOT_CANCEL", message: "Order already delivered." };
  }
  order.status = "CANCELLED";
  order.statusUpdatedAt = Date.now();
  return { ok: true, order };
}
