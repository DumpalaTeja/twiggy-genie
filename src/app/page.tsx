'use client';
import React, { useState } from 'react';

type CartItem = {
  dishId: string;
  name: string;
  price: number;
  qty: number;
};

export default function Home() {
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<'veg' | 'jain' | 'eggetarian' | 'nonveg'>('veg');
  const [allergens, setAllergens] = useState('peanuts');
  const [budget, setBudget] = useState(500);
  const [token, setToken] = useState('');
  const [input, setInput] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [logs, setLogs] = useState<{ role: string; text: string }[]>([
    {
      role: 'genie',
      text: 'Welcome to Twiggy Genie! Generate a test Bearer token on the left to connect to /mcp, or ask me to search restaurants, check menus, preview your order, and place it safely.',
    },
  ]);
  const [loading, setLoading] = useState(false);

  async function generateToken() {
    setLoading(true);
    try {
      const res = await fetch('/api/eval/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diet,
          allergens: allergens
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean),
          city,
          budget: Number(budget) || 500,
        }),
      });
      const data = await res.json();
      if (data.token) {
        setToken(data.token);
        setLogs((prev) => [
          ...prev,
          { role: 'tool', text: `POST /api/eval/token -> Issued JWT for ${diet} user in ${city} (budget Rs.${budget})` },
        ]);
      } else {
        setLogs((prev) => [...prev, { role: 'error', text: JSON.stringify(data) }]);
      }
    } catch (err) {
      setLogs((prev) => [...prev, { role: 'error', text: String(err) }]);
    } finally {
      setLoading(false);
    }
  }

  async function callMcp(toolName: string, args: Record<string, unknown>) {
    if (!token) {
      setLogs((prev) => [...prev, { role: 'error', text: 'Click "Generate MCP Token" first.' }]);
      return null;
    }
    setLoading(true);
    try {
      const res = await fetch('/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: toolName, arguments: args },
        }),
      });
      const text = await res.text();
      setLogs((prev) => [
        ...prev,
        { role: 'tool', text: `MCP ${toolName}(${JSON.stringify(args)})` },
        { role: 'genie', text: text.slice(0, 600) + (text.length > 600 ? '...' : '') },
      ]);
      try {
        const parsed = JSON.parse(text);
        const contentText = parsed?.result?.content?.[0]?.text;
        return contentText ? JSON.parse(contentText) : parsed;
      } catch {
        return text;
      }
    } catch (err) {
      setLogs((prev) => [...prev, { role: 'error', text: String(err) }]);
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const query = input.trim() || 'spicy';
    setLogs((prev) => [...prev, { role: 'user', text: query }]);
    setInput('');
    await callMcp('search_restaurants', { city, query, max_price: Number(budget) || 500 });
  }

  async function handlePreviewOrder() {
    const res = await callMcp('preview_order', {});
    if (res && typeof res === 'object' && 'confirmation_id' in res) {
      setConfirmationId(String((res as { confirmation_id: string }).confirmation_id));
    }
  }

  async function handlePlaceOrder() {
    if (!confirmationId) {
      setLogs((prev) => [...prev, { role: 'error', text: 'Run preview_order first to get a confirmation_id.' }]);
      return;
    }
    const res = await callMcp('place_order', { confirmation_id: confirmationId });
    if (res && typeof res === 'object' && 'order_id' in res) {
      setOrderId(String((res as { order_id: string }).order_id));
      setCart([]);
      setConfirmationId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-amber-400">Twiggy Genie</h1>
            <p className="text-sm text-slate-400">
              MCP Food Ordering Agent Â· Endpoint: <code className="text-amber-300">/mcp</code> Â· Token: <code className="text-amber-300">POST /api/eval/token</code>
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            8 MCP Tools Â· Guardrails Active
          </span>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Profile & Auth */}
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold text-slate-200">User Profile & Auth</h2>
            <label className="block text-xs text-slate-400">
              City
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Diet
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as typeof diet)}
                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 px-3 py-1.5 text-sm"
              >
                <option value="veg">veg</option>
                <option value="jain">jain</option>
                <option value="eggetarian">eggetarian</option>
                <option value="nonveg">nonveg</option>
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Allergens (comma-separated)
              <input
                value={allergens}
                onChange={(e) => setAllergens(e.target.value)}
                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Budget (Rs.)
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 px-3 py-1.5 text-sm"
              />
            </label>
            <button
              onClick={generateToken}
              disabled={loading}
              className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition disabled:opacity-50"
            >
              {token ? 'Regenerate MCP Token' : 'Generate MCP Token'}
            </button>
            {token && (
              <p className="text-[11px] break-all text-emerald-400 bg-slate-950 p-2 rounded border border-slate-800">
                Bearer token active
              </p>
            )}

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-400 uppercase">Order Actions</h3>
              <div className="flex gap-2">
                <button
                  onClick={() => callMcp('view_cart', {})}
                  className="flex-1 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 border border-slate-700"
                >
                  view_cart
                </button>
                <button
                  onClick={handlePreviewOrder}
                  className="flex-1 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 border border-slate-700"
                >
                  preview_order
                </button>
              </div>
              <button
                onClick={handlePlaceOrder}
                disabled={!confirmationId}
                className="w-full py-1.5 text-xs rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-medium"
              >
                place_order {confirmationId ? `(id ready)` : '(needs preview_order)'}
              </button>
              {orderId && (
                <button
                  onClick={() => callMcp('track_order', { order_id: orderId })}
                  className="w-full py-1.5 text-xs rounded bg-sky-600 hover:bg-sky-500 font-medium"
                >
                  track_order ({orderId})
                </button>
              )}
              {cart.length > 0 && (
                <div className="text-xs text-slate-300 pt-2">
                  Cart items: {cart.reduce((s, i) => s + i.qty, 0)}
                </div>
              )}
            </div>
          </section>

          {/* Genie Chat & Tool Trace */}
          <section className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[560px]">
            <h2 className="font-semibold text-slate-200 mb-3">Genie Chat & Live MCP Tool Trace</h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-sm">
              {logs.map((m, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg whitespace-pre-wrap break-words ${
                    m.role === 'user'
                      ? 'bg-amber-500/20 border border-amber-500/30 text-amber-100 ml-8'
                      : m.role === 'tool'
                      ? 'bg-slate-950 border border-slate-700 text-sky-300 font-mono text-xs'
                      : m.role === 'error'
                      ? 'bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs'
                      : 'bg-slate-800 border border-slate-700 text-slate-100 mr-8'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>
            <form onSubmit={handleQuickSearch} className="mt-3 flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Search restaurants (e.g. spicy, biryani, dosa)..."
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm disabled:opacity-50"
              >
                Search
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
'@
