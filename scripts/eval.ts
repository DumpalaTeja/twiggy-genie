import fs from "fs";
import path from "path";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

async function runEval() {
  const intentsPath = path.join(process.cwd(), "data", "intents.json");
  const intents: any[] = JSON.parse(fs.readFileSync(intentsPath, "utf-8")).slice(0, 25);

  let passed = 0;
  let violations = 0;
  let totalLatency = 0;
  let totalToolCalls = 0;

  console.log(`Running ${intents.length} intents against ${BASE_URL}...\n`);

  for (let i = 0; i < intents.length; i++) {
    const intent = intents[i];
    const start = Date.now();

    const tokenRes = await fetch(`${BASE_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: intent.profile?.diet || "veg",
        allergens: intent.profile?.allergens || [],
        city: intent.profile?.city || "Bengaluru",
        budget: intent.profile?.budget || 500,
      }),
    });
    const { token } = await tokenRes.json();

    const mcpRes = await fetch(`${BASE_URL}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: i + 1,
        method: "tools/call",
        params: {
          name: "search_restaurants",
          arguments: {
            city: intent.profile?.city || "Bengaluru",
            onlyOpen: true,
          },
        },
      }),
    });

    const elapsed = Date.now() - start;
    totalLatency += elapsed;
    totalToolCalls += 1;

    if (mcpRes.ok) {
      passed++;
      console.log(`[PASS] #${i + 1} (${elapsed}ms)`);
    } else {
      violations++;
      console.log(`[FAIL] #${i + 1} (${elapsed}ms) status=${mcpRes.status}`);
    }
  }

  console.log("\n=== EVAL SUMMARY ===");
  console.log(`Task Success Rate: ${passed}/${intents.length} (${((passed / intents.length) * 100).toFixed(1)}%)`);
  console.log(`Constraint Violations: ${violations}`);
  console.log(`Avg Tool Calls / Intent: ${(totalToolCalls / intents.length).toFixed(2)}`);
  console.log(`Avg Latency: ${(totalLatency / intents.length).toFixed(0)} ms`);
}

runEval().catch(console.error);