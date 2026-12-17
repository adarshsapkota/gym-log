const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const recentCalls = new Map<string, number[]>();

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond(405, { error: "Use POST to ask the Coach." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!supabaseUrl || !anonKey || !authorization.startsWith("Bearer ")) {
    return respond(401, { error: "Please sign in to use the Coach." });
  }

  let user: { id: string };
  try {
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
    });
    if (!authResponse.ok) return respond(401, { error: "Your session expired. Please sign in again." });
    user = await authResponse.json();
  } catch {
    return respond(503, { error: "Could not verify your session. Try again shortly." });
  }

  const calls = (recentCalls.get(user.id) || []).filter((time) => Date.now() - time < 60_000);
  if (calls.length >= 10) return respond(429, { error: "Please wait a minute before asking more questions." });

  let body: {
    provider?: string;
    message?: string;
    history?: Array<{ role?: string; content?: string }>;
    context?: { workouts?: unknown[]; checkins?: unknown[] };
  };
  try {
    const raw = await req.text();
    if (raw.length > 24_000) return respond(413, { error: "That request is too large. Try a shorter question." });
    body = JSON.parse(raw);
  } catch {
    return respond(400, { error: "The request could not be read." });
  }

  const provider = body.provider;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";
  if (!message) return respond(400, { error: "Enter a question for the Coach." });
  if (provider !== "gemini" && provider !== "claude") return respond(400, { error: "Choose Gemini or Claude." });

  const keyName = provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY";
  const apiKey = Deno.env.get(keyName);
  if (!apiKey) return respond(503, { error: `${provider === "gemini" ? "Gemini" : "Claude"} is not configured yet. Add ${keyName} to your Supabase function secrets.` });

  const context = JSON.stringify({
    workouts: Array.isArray(body.context?.workouts) ? body.context.workouts.slice(0, 25) : [],
    checkins: Array.isArray(body.context?.checkins) ? body.context.checkins.slice(0, 30) : [],
  }).slice(0, 8_000);
  const history = (Array.isArray(body.history) ? body.history : []).slice(-4).map((turn) => ({
    role: turn.role === "assistant" ? "assistant" : "user",
    content: typeof turn.content === "string" ? turn.content.slice(0, 1200) : "",
  })).filter((turn) => turn.content);
  const coachGuide = "You are a supportive fitness progress coach. Use the user's logged data when relevant, say when the data is insufficient, give practical suggestions, do not invent results, and do not diagnose injuries or medical conditions. Answer in 3 to 5 concise sentences.";
  const prompt = `${coachGuide}\n\nRecent workout and check-in data (JSON):\n${context}\n\nUser question:\n${message}`;

  calls.push(Date.now());
  recentCalls.set(user.id, calls);
  try {
    let reply = "";
    if (provider === "gemini") {
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          model,
          store: false,
          generation_config: { thinking_level: "minimal" },
          input: [...history.map((turn) => `${turn.role === "assistant" ? "Coach" : "User"}: ${turn.content}`), `User: ${prompt}`].join("\n\n"),
        }),
      });
      const result = await upstream.json();
      if (!upstream.ok) {
        console.error("Gemini request failed", upstream.status, result);
        return respond(502, { error: "Gemini could not answer. Check the API key and model settings, then try again." });
      }
      reply = result.output_text || (result.output || []).flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => step.content || []).filter((part: { type?: string }) => part.type === "text").map((part: { text?: string }) => part.text || "").join("\n");
    } else {
      const model = Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-4-5-20251001";
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model,
          max_tokens: 500,
          system: coachGuide,
          messages: [...history.map((turn) => ({ role: turn.role === "assistant" ? "assistant" : "user", content: turn.content })), { role: "user", content: `${prompt}\n\nWorkout and check-in data (JSON):\n${context}` }],
        }),
      });
      const result = await upstream.json();
      if (!upstream.ok) {
        console.error("Claude request failed", upstream.status, result);
        return respond(502, { error: "Claude could not answer. Check the API key and model settings, then try again." });
      }
      reply = (result.content || []).filter((part: { type?: string }) => part.type === "text").map((part: { text?: string }) => part.text || "").join("\n");
    }

    if (!reply) return respond(502, { error: "The AI provider returned an empty reply. Please try again." });
    return respond(200, { reply: reply.slice(0, 6000) });
  } catch (error) {
    console.error("Coach provider request failed", error);
    return respond(502, { error: "The Coach could not connect to the AI provider. Try again shortly." });
  }
});
