// 開いたことのある画面とファイルを控え、通信が無くても開けるようにする。
// ネットを先に試し、4 秒で返らなければ控えを使う。控えるのは正常な応答（200 番台・同じ配信元）だけ。
const CACHE = "kaigo-yotei-v1";
const SHELL = ["./", "./manifest.webmanifest", "./icon.svg"];
const TIMEOUT_MS = 4000;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

async function remember(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  // ビルドごとに名前の変わる /assets/ のファイルは、同じ種類の古いものを消して控えを増やさない
  const url = new URL(request.url);
  if (url.pathname.includes("/assets/")) {
    const ext = url.pathname.split(".").pop();
    for (const old of await cache.keys()) {
      const p = new URL(old.url).pathname;
      if (p !== url.pathname && p.includes("/assets/") && p.endsWith(`.${ext}`)) await cache.delete(old);
    }
  }
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  const fromNetwork = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
    fetch(e.request, { cache: "no-store" }).then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
  e.respondWith(
    fromNetwork
      .then((res) => {
        if (res.ok && res.type === "basic") e.waitUntil(remember(e.request, res.clone()));
        return res;
      })
      .catch(async () => (await caches.match(e.request)) || (await caches.match("./")) || Response.error()),
  );
});
