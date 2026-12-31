// きろく委員会：ネットが落ちてもページが開けるようにする（2026-09-25 パパ採択）
// きっかけ＝9/23、J:COM不調でアプリが開けず、なごみが普通のストップウォッチで計って夜に手入力した。
// タイマーは端末の中だけで動く作りやから、ページさえ開ければオフラインでも測れる。
// 方針：同じサイトのGETは「ネット優先 → ダメなら前回の控え」。オンラインなら更新は今までどおり即反映。
// 同期（Netlify関数）など別サイトへの通信には触らん（失敗したら今までどおり「同期できへんかった」表示）。
// 2026-12-31：直したはずの古い版が iPad で2回開いた（12/30 19:47・12/31 11:38、操作ログの fix:"top"）。
// 古い控えが残りうる穴を3つふさぐ：①控えの保存が終わるまで待つ（waitUntil）②「/」と「/index.html」を同じ控えにする
// ③ネットから取る時はブラウザの手持ちを使わず、新しいかを毎回サーバに確かめる（no-cache）
const C = "kiroku-v2";
const keyOf = url => { const u = new URL(url, self.location); return u.origin + u.pathname.replace(/\/$/, "/index.html"); };
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.addAll(["./index.html", "./help.html"].map(u => new Request(u, { cache: "reload" })))));
});
// 前の控えを消すのは、新しい控えがそろったあと（install が成功しないと activate は来ない）
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("kiroku-") && k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  const fromCache = () => caches.open(C).then(c => c.match(keyOf(r.url))
    .then(m => m || (r.mode === "navigate" ? c.match(keyOf("./index.html")) : undefined)));
  let saved;
  const net = fetch(r.url, { cache: "no-cache" }).then(res => {
    if (res.ok) { const cp = res.clone(); saved = caches.open(C).then(c => c.put(keyOf(r.url), cp)); }
    return res;
  });
  e.waitUntil(net.then(() => saved).catch(() => {}));
  // ponytail: 4秒待ってネットが返らんかったら控えを出す。回線が遅いだけの日に1つ前の版が出る天井あり
  //           （その間に新しい控えを取るので、次に開いた時は新しい）。困ったら秒数を延ばす
  const slow = new Promise(ok => setTimeout(ok, 4000));
  e.respondWith(
    Promise.race([net, slow])
      .then(x => x || fromCache().then(m => m || net))
      .catch(() => fromCache().then(m => m || Response.error()))
  );
});
