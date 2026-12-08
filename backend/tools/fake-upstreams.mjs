// Stand-ins for OpenAI and RevenueCat, for trying the proxy (and the app) end to end
// without real accounts. Run: node tools/fake-upstreams.mjs, then
//   npx convex env set OPENAI_BASE_URL http://127.0.0.1:4999
//   npx convex env set REVENUECAT_BASE_URL http://127.0.0.1:4999
// Any user id containing "nosub" has no subscription; every other id has one.
import http from "node:http";

const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    console.log(req.method, req.url, req.headers.authorization, body.length, "bytes");
    if (req.url.startsWith("/v1/subscribers/")) {
      const id = decodeURIComponent(req.url.split("/")[3]);
      const ent = id.includes("nosub") ? {} : { ai: { expires_date: new Date(Date.now() + 30 * 86400000).toISOString() } };
      return json(res, 200, { subscriber: { entitlements: ent } });
    }
    if (req.url === "/v1/chat/completions") {
      const content = JSON.stringify({ items: [{ name: "egg", grams: 100, calories: 143, protein_g: 12.6 }] });
      return json(res, 200, { choices: [{ message: { content } }], usage: { prompt_tokens: 1200, completion_tokens: 150 } });
    }
    if (req.url === "/v1/audio/transcriptions") return json(res, 200, { text: "two eggs" });
    if (req.url === "/v1/responses") {
      const b = JSON.parse(body || "{}");
      const done = { type: "response.completed", response: { usage: { input_tokens: 900, output_tokens: 60 }, output: [{ type: "message", content: [{ type: "output_text", text: "{\"reply\":\"Hello\"}" }] }] } };
      if (!b.stream) return json(res, 200, done.response);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"type":"response.output_text.delta","delta":"{\\"reply\\":\\"Hel"}\n\n');
      setTimeout(() => { res.write("data: " + JSON.stringify(done) + "\n\n"); res.end(); }, 200);
      return;
    }
    json(res, 404, { error: { message: "fake: unknown path" } });
  });
}).listen(4999, "127.0.0.1", () => console.log("fake upstreams on :4999"));
