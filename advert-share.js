// Shared advert links: https://atlxpres.com/a/p/<id> (product), /a/s/<id> (service) and
// /a/e/<id> (event).
// With ATL Xpres installed, Android opens the app straight on the advert (the app
// claims /a/ links). Without it, this page shows the photo, title and price, and a
// button to get the app. Link previews (WhatsApp and others) read the og: tags.
const https = require("https");

const API_ORIGIN = process.env.API_ORIGIN || "https://api.atlxpres.com";
const PACKAGE = "com.atlanticexpress.mobile";
const PLAY_URL = "https://play.google.com/store/apps/details?id=" + PACKAGE;
const SITE = "https://atlxpres.com";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cache = new Map();
const CACHE_MS = 60 * 1000, CACHE_MAX = 500;

function advertPath(urlPath) {
  const match = /^\/a\/(p|s|e)\/([^/]+)\/?$/.exec(urlPath);
  if (!match || !ID.test(match[2])) return null;
  return { kind: { p: "product", s: "service", e: "event" }[match[1]], code: match[1], id: match[2].toLowerCase() };
}

function getJSON(url) {
  return new Promise(resolve => {
    const req = https.get(url, { headers: { Accept: "application/json", "User-Agent": "atlxpres-share-page" }, timeout: 4000 }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { if (body.length < 512 * 1024) body += chunk; });
      res.on("end", () => {
        if (res.statusCode !== 200) return resolve(null);
        try { resolve(JSON.parse(body)); } catch { resolve(null); }
      });
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

// Only public, already-visible listing fields are used; the API hides taken-down adverts.
async function loadAdvert(target) {
  const key = target.kind + ":" + target.id;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const url = target.kind === "product"
    ? `${API_ORIGIN}/api/v1/products/${target.id}?country_code=NG&state=&city=`
    : target.kind === "event" ? `${API_ORIGIN}/api/v1/events/${target.id}`
    : `${API_ORIGIN}/api/v1/marketplace/listings/${target.id}`;
  const body = await getJSON(url);
  const item = body && (body.product || body.listing || body);
  let value = null;
  if (target.kind === "event" && item && item.id === target.id && typeof item.title === "string" && item.status === "live") {
    const price = Number(item.price_ngn);
    value = {
      title: item.title.slice(0, 120),
      business: String(item.business_name || "").slice(0, 80),
      city: [eventDate(item.starts_at), String(item.venue || "").slice(0, 80), String(item.city || "").slice(0, 60)].filter(Boolean).join(" · "),
      price: !Number.isFinite(price) || price <= 0 ? "Free" : `NGN ${price.toLocaleString("en-NG")}`,
      image: typeof item.poster_url === "string" && item.poster_url.startsWith("https://") ? item.poster_url : "",
    };
  } else if (target.kind !== "event" && item && item.id === target.id && typeof item.title === "string") {
    const images = (target.kind === "product" ? item.image_urls : item.media_urls) || [];
    const price = Number(item.price);
    const mode = item.attributes && item.attributes.price_mode;
    value = {
      title: item.title.slice(0, 120),
      business: String(item.provider_name || (item.provider_identity && item.provider_identity.name) || "").slice(0, 80),
      city: String(item.city || item.inventory_city || "").slice(0, 60),
      price: mode === "quote" || !Number.isFinite(price) || price <= 0 ? "Ask for the price" : `${mode === "from" ? "From " : ""}${item.currency || item.currency_code || "NGN"} ${price.toLocaleString("en-NG")}`,
      image: images.find(u => typeof u === "string" && u.startsWith("https://")) || "",
    };
  }
  cache.delete(key);
  cache.set(key, { at: Date.now(), value });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return value;
}

// "Sat 27 Dec, 8:00 pm" in Lagos time.
function eventDate(iso) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
}

const escape = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function page(target, advert) {
  const link = `${SITE}/a/${target.code}/${target.id}`;
  // An explicit app link: opens ATL Xpres on this advert, or Google Play if it is not installed.
  const intent = `intent://atlxpres.com/a/${target.code}/${target.id}#Intent;scheme=https;package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;
  const event = target.kind === "event";
  const title = advert ? `${advert.title} (${advert.price})` : event ? "This event is no longer on ATL Xpres" : "This advert is no longer on ATL Xpres";
  const description = advert ? [advert.business && `${event ? "Hosted by" : "From"} ${advert.business}`, advert.city, event ? "See who is going in the ATL Xpres app." : "See it and chat with the seller in the ATL Xpres app."].filter(Boolean).join(" · ") : "Find products, services, events and property near you in the ATL Xpres app.";
  const image = advert && advert.image ? advert.image : `${SITE}/favicon.png`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escape(title)} · ATL Xpres</title>
<meta name="description" content="${escape(description)}"/>
<meta property="og:type" content="website"/><meta property="og:site_name" content="ATL Xpres"/>
<meta property="og:title" content="${escape(title)}"/><meta property="og:description" content="${escape(description)}"/>
<meta property="og:url" content="${escape(link)}"/><meta property="og:image" content="${escape(image)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="theme-color" content="#102c25"/><link rel="icon" href="/favicon.png"/><link rel="canonical" href="${escape(link)}"/>
${advert ? "" : '<meta name="robots" content="noindex"/>'}
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f3f6f4;color:#102c25}
main{max-width:520px;margin:0 auto;padding:20px 16px 40px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:18px;text-decoration:none;color:#102c25}
.brand img{width:36px;height:36px;border-radius:9px}
.card{margin-top:18px;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 6px 24px #102c2514}
.photo{width:100%;aspect-ratio:1/1;object-fit:cover;background:#dfe9e4;display:block}
.body{padding:18px}
h1{font-size:22px;margin:0 0 6px}
.price{font-size:20px;font-weight:800;color:#087B58;margin:0 0 6px}
.meta{color:#4b5f58;margin:0}
.open{display:block;text-align:center;margin-top:18px;padding:15px;border-radius:14px;background:#087B58;color:#fff;font-weight:800;text-decoration:none;font-size:17px}
.play{display:block;text-align:center;margin-top:10px;padding:13px;border-radius:14px;border:1.5px solid #087B58;color:#087B58;font-weight:700;text-decoration:none}
.note{color:#4b5f58;font-size:13px;text-align:center;margin-top:14px}
</style></head>
<body><main>
<a class="brand" href="/"><img src="/favicon.png" alt=""/>ATL Xpres</a>
<div class="card">
${advert && advert.image ? `<img class="photo" src="${escape(advert.image)}" alt="${escape(advert.title)}"/>` : ""}
<div class="body">
<h1>${escape(advert ? advert.title : event ? "This event is no longer available" : "This advert is no longer available")}</h1>
${advert ? `<p class="price">${escape(advert.price)}</p><p class="meta">${escape([advert.business, advert.city].filter(Boolean).join(" · "))}</p>` : event ? '<p class="meta">It may have ended or been cancelled. There is more happening on ATL Xpres.</p>' : '<p class="meta">The seller may have sold it or taken it down. There is plenty more on ATL Xpres.</p>'}
<a class="open" href="${escape(intent)}">Open in ATL Xpres</a>
<a class="play" href="${PLAY_URL}">Get ATL Xpres on Google Play</a>
</div></div>
<p class="note">Chat with sellers, find services and drivers near you. Free to download.</p>
</main></body></html>`;
}

// Android checks this file to let ATL Xpres open atlxpres.com/a/ links directly.
// Fingerprints come from ANDROID_CERT_SHA256 (comma separated): the Play app signing
// key from Play Console, plus the upload key for test builds.
function assetLinks() {
  const prints = String(process.env.ANDROID_CERT_SHA256 || "").split(",").map(s => s.trim().toUpperCase()).filter(s => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  if (!prints.length) return [];
  return [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: PACKAGE, sha256_cert_fingerprints: prints } }];
}

async function handleShare(urlPath, res) {
  if (urlPath === "/.well-known/assetlinks.json") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" });
    res.end(JSON.stringify(assetLinks()));
    return true;
  }
  const target = advertPath(urlPath);
  if (!target) return false;
  const advert = await loadAdvert(target);
  res.writeHead(advert ? 200 : 404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" });
  res.end(page(target, advert));
  return true;
}

module.exports = { handleShare, advertPath, assetLinks, page, loadAdvert };
