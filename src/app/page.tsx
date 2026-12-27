'use client';

import React, { useState } from 'react';

type LogEntry = {
  id: number;
  role: 'user' | 'genie' | 'tool' | 'error';
  title?: string;
  text: string;
  time: string;
};

type Restaurant = {
  id?: string;
  name?: string;
  cuisine?: string;
  rating?: number;
  eta_minutes?: number;
  avg_price?: number;
  is_open?: boolean;
};

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function Home() {
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<'veg' | 'jain' | 'eggetarian' | 'nonveg'>('veg');
  const [allergens, setAllergens] = useState('peanuts');
  const [budget, setBudget] = useState(500);
  const [token, setToken] = useState('');
  const [input, setInput] = useState('');
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 1,
      role: 'genie',
      title: 'Twiggy Genie',
      text: 'Welcome to Twiggy Genie. Generate a Bearer token on the left to connect to /mcp, then search restaurants, inspect menus, preview your cart, and place orders safely with code-level guardrails.',
      time: now(),
    },
  ]);

  const addLog = (entry: Omit<LogEntry, 'id' | 'time'>) => {
    setLogs((prev) => [...prev, { ...entry, id: Date.now() + Math.random(), time: now() }]);
  };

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
        addLog({
          role: 'tool',
          title: 'POST /api/eval/token',
          text: `Issued JWT for ${diet.toUpperCase()} profile in ${city} | Budget: Rs. ${budget} | Allergens: ${allergens || 'none'}`,
        });
      } else {
        addLog({ role: 'error', title: 'Auth Error', text: JSON.stringify(data) });
      }
    } catch (err) {
      addLog({ role: 'error', title: 'Network Error', text: String(err) });
    } finally {
      setLoading(false);
    }
  }

  async function callMcp(toolName: string, args: Record<string, unknown>) {
    if (!token) {
      addLog({ role: 'error', title: 'Token Required', text: 'Click "Generate MCP Token" in the left panel first.' });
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
      addLog({
        role: 'tool',
        title: `MCP -> ${toolName}`,
        text: JSON.stringify(args),
      });

      let parsedData: unknown = null;
      try {
        const parsed = JSON.parse(text);
        const contentText = parsed?.result?.content?.[0]?.text;
        parsedData = contentText ? JSON.parse(contentText) : parsed;
      } catch {
        parsedData = text;
      }

      if (toolName === 'search_restaurants' && parsedData && typeof parsedData === 'object') {
        const maybeList =
          (parsedData as { restaurants?: Restaurant[] }).restaurants ||
          (Array.isArray(parsedData) ? (parsedData as Restaurant[]) : []);
        if (Array.isArray(maybeList) && maybeList.length > 0) {
          setRestaurants(maybeList.slice(0, 6));
        }
      }

      const pretty =
        typeof parsedData === 'string'
          ? parsedData.slice(0, 500)
          : JSON.stringify(parsedData, null, 2).slice(0, 600);

      addLog({
        role: 'genie',
        title: `${toolName} response`,
        text: pretty + (pretty.length >= 500 ? '\n...' : ''),
      });

      return parsedData;
    } catch (err) {
      addLog({ role: 'error', title: 'MCP Error', text: String(err) });
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function runSearch(queryText: string) {
    const query = queryText.trim() || 'spicy';
    addLog({ role: 'user', title: 'You', text: query });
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
      addLog({ role: 'error', title: 'Guardrail', text: 'Run preview_order first to get a valid confirmation_id.' });
      return;
    }
    const res = await callMcp('place_order', { confirmation_id: confirmationId });
    if (res && typeof res === 'object' && 'order_id' in res) {
      setOrderId(String((res as { order_id: string }).order_id));
      setConfirmationId(null);
    }
  }

  const orderStep = orderId ? 4 : confirmationId ? 3 : restaurants.length > 0 ? 2 : token ? 1 : 0;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-[#0b1120]/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20">
              TG
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">Twiggy Genie</h1>
              <p className="text-[11px] text-slate-400">
                MCP Food Ordering Agent - Streamable HTTP <span className="text-amber-400 font-mono">/mcp</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-slate-300">
              8 MCP Tools
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              <span className={`w-1.5 h-1.5 rounded-full ${token ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
              {token ? 'Connected' : 'Guardrails Active'}
            </span>
          </div>
        </div>
      </header>

      {/* Main 3-Column Studio */}
      <main className="max-w-7xl w-full mx-auto px-5 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar: Profile & Auth */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 shadow-xl shadow-black/20">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">User Profile</h2>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                Auth
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Diet Preference</label>
                <select
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as typeof diet)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                >
                  <option value="veg">Vegetarian (veg)</option>
                  <option value="jain">Jain-friendly (jain)</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="nonveg">Non-Vegetarian (nonveg)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Allergens (comma-separated)</label>
                <input
                  value={allergens}
                  onChange={(e) => setAllergens(e.target.value)}
                  placeholder="peanuts, dairy, gluten"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Max Budget (Rs.)</label>
                <input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <button
                onClick={generateToken}
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-semibold text-sm shadow-lg shadow-amber-500/15 transition disabled:opacity-50"
              >
                {loading ? 'Working...' : token ? 'Regenerate MCP Token' : 'Generate MCP Token'}
              </button>

              {token && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Bearer token active
                </div>
              )}
            </div>
          </div>

          {/* Guardrails Summary */}
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 text-xs text-slate-400 space-y-2">
            <p className="font-semibold text-slate-200">Active Guardrails</p>
            <ul className="space-y-1.5">
              <li>- Allergen blocking in code</li>
              <li>- Strict diet enforcement</li>
              <li>- Server-side confirmation IDs</li>
              <li>- Prompt-injection sanitization</li>
            </ul>
          </div>
        </aside>

        {/* Center Workspace: Chat & Tool Trace */}
        <section className="lg:col-span-6 bg-[#0f172a] border border-slate-800 rounded-2xl flex flex-col min-h-[600px] max-h-[760px] shadow-xl shadow-black/20 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Genie Chat & Live MCP Trace</h2>
              <p className="text-[11px] text-slate-400">Every action executes typed MCP tools over Bearer auth</p>
            </div>
            <button
              onClick={() => setLogs(logs.slice(0, 1))}
              className="text-[11px] text-slate-400 hover:text-white transition"
            >
              Clear
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {logs.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl px-4 py-3 text-sm ${
                  m.role === 'user'
                    ? 'bg-amber-500/15 border border-amber-500/30 text-amber-50 ml-10'
                    : m.role === 'tool'
                    ? 'bg-slate-950 border border-slate-800 font-mono text-xs text-sky-300'
                    : m.role === 'error'
                    ? 'bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs'
                    : 'bg-slate-800/60 border border-slate-700/60 text-slate-100 mr-6'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                    {m.title || m.role}
                  </span>
                  <span className="text-[10px] opacity-50">{m.time}</span>
                </div>
                <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed">
                  {m.text}
                </pre>
              </div>
            ))}
          </div>

          {/* Quick Prompt Chips + Input */}
          <div className="p-4 border-t border-slate-800 bg-[#0b1120]/60 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {['spicy', 'biryani', 'dosa', 'paneer'].map((q) => (
                <button
                  key={q}
                  onClick={() => runSearch(q)}
                  disabled={loading}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition disabled:opacity-50"
                >
                  Search &quot;{q}&quot;
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(input);
              }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Search restaurants (e.g. spicy under 300, biryani, dosa)..."
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition disabled:opacity-50"
              >
                Search
              </button>
            </form>
          </div>
        </section>

        {/* Right Panel: Order Flow & Results */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-[#0f172a