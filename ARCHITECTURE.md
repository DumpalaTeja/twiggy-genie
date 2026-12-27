# Architecture — Twiggy Genie

## System Diagram
```text
+-------------------+        +------------------------+
|  External Client  |        |     Genie Web App      |
| (Claude / Cursor  |        | (Next.js App Router,   |
|  / MCP Inspector) |        |  src/app/page.tsx)     |
+---------+---------+        +-----------+------------+
          |                              |
          | Streamable HTTP (/mcp)       | REST (/api/eval/token, /api/cart)
          | Bearer JWT                   |
          v                              v
+-----------------------------------------------------+
|               Auth & Guardrails Layer               |
|  - JWT verification (src/lib/auth.ts)               |
|  - Diet, allergen & prompt-injection guardrails     |
|    (src/lib/guardrails.ts)                          |
+-------------------------+---------------------------+
                          |
                          v
+-----------------------------------------------------+
|            Commerce Service (src/lib/service.ts)    |
|  search_restaurants | get_menu | add_to_cart        |
|  view_cart | preview_order | place_order            |
|  track_order | cancel_order                         |
+-------------------------+---------------------------+
                          |
                          v
+-----------------------------------------------------+
|                Data Store (src/lib/db.ts)           |
|  Seeded from data/restaurants.json & dishes.json    |
|  In-memory Maps: users, carts, confirmations, orders|
+-----------------------------------------------------+