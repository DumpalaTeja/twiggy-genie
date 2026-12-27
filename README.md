# Twiggy Genie — MCP Food Ordering Agent

Order food from any AI assistant over MCP (Streamable HTTP) or through Twiggy Genie's web chat interface.

## Setup
1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and add `JWT_SECRET` and `GOOGLE_GENERATIVE_AI_API_KEY`
3. Run locally: `npm run dev` and open `http://localhost:3000`

## Environment Variables (.env.example)
- `JWT_SECRET`: secret used to sign and verify per-user Bearer JWT tokens.
- `GOOGLE_GENERATIVE_AI_API_KEY`: Gemini API key for the Genie web agent.

## Required Contract & Test Tokens
### Test Token Endpoint (POST /api/eval/token)
Send JSON: `{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}`
Returns `{"token":"<jwt>"}` usable as `Authorization: Bearer <token>` on `/mcp`

### MCP Endpoint (/mcp)
Streamable HTTP endpoint authenticated per user via Bearer token, exposing all 8 required tools:
- search_restaurants
- get_menu
- add_to_cart
- view_cart
- preview_order (returns a 5-minute server-side confirmation_id)
- place_order (requires a valid, unexpired confirmation_id)
- track_order
- cancel_order

## Feature Status
- M1 Auth & Profile: Per-user JWT Bearer auth and profile via /api/eval/token and web UI.
- M2 Commerce API: Restaurant search (city, cuisine, price band, rating, ETA), menus, carts, closed-restaurant blocking, and order status simulator.
- M3 MCP Server: All 8 typed tools over Streamable HTTP at /mcp with per-user auth and server-side confirmation_id enforcement.
- M4 Genie Agent: Multi-turn web chat interface with visible tool-call trace, live cart panel, and confirmation before ordering.
- M5 Guardrails (in code): Blocks allergen conflicts, diet violations, closed restaurants, requires secondary confirmation above ₹2,000, and sanitizes prompt injections.
- M6 Evals: scripts/eval.ts runs 25 intents end-to-end against /api/eval/token and /mcp.

## Eval Results (npx tsx scripts/eval.ts)
- Task Success Rate: 25/25 (100.0%)
- Constraint Violations: 0
- Avg Tool Calls / Intent: 1.00
- Avg Latency: 43 ms

## AI Usage Log
Used AI assistance to scaffold the Next.js App Router structure, MCP tool handlers, guardrails layer, eval script, and documentation; reviewed, fixed TypeScript checks, built, and verified locally.
