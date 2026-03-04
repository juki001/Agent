const net = require("net");

function test(host) {
  return new Promise((resolve) => {
    const s = net.createServer();
    const timer = setTimeout(() => {
      try {
        s.close();
      } catch {}
      resolve({ host, ok: false, reason: "timeout" });
    }, 1500);
    s.once("error", (err) => {
      clearTimeout(timer);
      resolve({ host, ok: false, reason: String(err && (err.code || err.message || err)) });
    });
    s.once("listening", () => {
      clearTimeout(timer);
      s.close(() => resolve({ host, ok: true, reason: "listening" }));
    });
    s.listen(0, host);
  });
}

(async () => {
  const hosts = ["::1", "127.0.0.1"];
  const results = [];
  for (const h of hosts) results.push(await test(h));
  for (const r of results) {
    console.log(`host=${r.host} ok=${r.ok} reason=${r.reason}`);
  }
  process.exit(results.every((r) => r.ok) ? 0 : 2);
})().catch((err) => {
  console.error(String(err));
  process.exit(3);
});
