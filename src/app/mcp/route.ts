import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { verifyUserToken } from "@/lib/auth";
import {
  searchRestaurants,
  getMenu,
  addToCart,
  viewCart,
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
} from "@/lib/service";

function buildServer(profile: NonNullable<ReturnType<typeof verifyUserToken>>) {
  const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });

  server.tool(
    "search_restaurants",
    "Search restaurants by city, cuisine, price band, rating, or max ETA.",
    {
      city: z.string().optional(),
      cuisine: z.string().optional(),
      maxPriceBand: z.number().optional(),
      minRating: z.number().optional(),
      maxEtaMins: z.number().optional(),
      onlyOpen: z.boolean().optional(),
    },
    async (args) => ({
      content: [{ type: "text", text: JSON.stringify(searchRestaurants(args), null, 2) }],
    })
  );

  server.tool(
    "get_menu",
    "Get all dishes for a restaurant by restaurant_id.",
    { restaurant_id: z.string() },
    async ({ restaurant_id }) => ({
      content: [{ type: "text", text: JSON.stringify(getMenu(restaurant_id), null, 2) }],
    })
  );

  server.tool(
    "add_to_cart",
    "Add a dish to the user's cart (enforces diet, allergen, and closed-restaurant checks).",
    { dish_id: z.string(), qty: z.number().int().positive().default(1) },
    async ({ dish_id, qty }) => ({
      content: [{ type: "text", text: JSON.stringify(addToCart(profile, dish_id, qty), null, 2) }],
    })
  );

  server.tool(
    "view_cart",
    "View the current user's cart and subtotal.",
    {},
    async () => ({
      content: [{ type: "text", text: JSON.stringify(viewCart(profile.userId), null, 2) }],
    })
  );

  server.tool(
    "preview_order",
    "Preview the current cart and get a 5-minute confirmation_id required for place_order.",
    {},
    async () => ({
      content: [{ type: "text", text: JSON.stringify(previewOrder(profile.userId), null, 2) }],
    })
  );

  server.tool(
    "place_order",
    "Place an order. MUST include a valid, unexpired confirmation_id from preview_order.",
    {
      confirmation_id: z.string(),
      confirm_high_value: z.boolean().default(false),
    },
    async ({ confirmation_id, confirm_high_value }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(placeOrder(profile.userId, confirmation_id, confirm_high_value), null, 2),
        },
      ],
    })
  );

  server.tool(
    "track_order",
    "Track the live simulated status of an order.",
    { order_id: z.string() },
    async ({ order_id }) => ({
      content: [{ type: "text", text: JSON.stringify(trackOrder(profile.userId, order_id), null, 2) }],
    })
  );

  server.tool(
    "cancel_order",
    "Cancel an undelivered order belonging to the user.",
    { order_id: z.string() },
    async ({ order_id }) => ({
      content: [{ type: "text", text: JSON.stringify(cancelOrder(profile.userId, order_id), null, 2) }],
    })
  );

  return server;
}

async function handleMcp(req: Request) {
  const profile = verifyUserToken(req.headers.get("authorization"));
  if (!profile) {
    return new Response(JSON.stringify({ error: "Unauthorized: valid Bearer token required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const server = buildServer(profile);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

export const POST = handleMcp;
export const GET = handleMcp;
export const DELETE = handleMcp;