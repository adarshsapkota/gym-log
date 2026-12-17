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

  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";
  if (!message) return respond(400, { error: "Enter a question for the Coach." });

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return respond(503, { error: "Gemini is not configured yet. Add GEMINI_API_KEY to your Supabase function secrets." });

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
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        model,
        input: [...history.map((turn) => `${turn.role === "assistant" ? "Coach" : "User"}: ${turn.content}`), `User: ${prompt}`].join("\n\n"),
      }),
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Gemini request failed", upstream.status, result);
      const detail = typeof result?.error?.message === "string" ? result.error.message.slice(0, 240) : "Check the Gemini API key and model access.";
      return respond(502, { error: `Gemini returned HTTP ${upstream.status}: ${detail}` });
    }
    const reply = result.output_text || (result.output || []).flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => step.content || []).filter((part: { type?: string }) => part.type === "text").map((part: { text?: string }) => part.text || "").join("\n");

    if (!reply) return respond(502, { error: "Gemini returned an empty reply. Please try again." });
    return respond(200, { reply: reply.slice(0, 6000) });
  } catch (error) {
    console.error("Gemini request failed", error);
    return respond(502, { error: "The Coach could not connect to Gemini. Try again shortly." });
  }
});
