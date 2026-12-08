// Run: node advert-share.test.js
const assert = require("assert");
const share = require("./advert-share");
const id = "8a03f46e-52fb-4224-a7c4-f974c6448b15";
assert.deepStrictEqual(share.advertPath("/a/p/" + id), { kind: "product", code: "p", id });
assert.deepStrictEqual(share.advertPath("/a/s/" + id.toUpperCase() + "/"), { kind: "service", code: "s", id });
for (const bad of ["/a/p/bad", "/a/x/" + id, "/a/p/" + id + "/more", "/a/p/", "/jobs/" + id]) assert.strictEqual(share.advertPath(bad), null, bad);
// Seller text is escaped, never run as page code.
const html = share.page({ kind: "product", code: "p", id }, { title: '<script>alert(1)</script>"', business: "A&B", city: "Abuja", price: "NGN 1", image: 'https://media.atlxpres.com/x.webp"onerror="x' });
assert(!html.includes("<script>alert"), "title escaped");
assert(html.includes("&lt;script&gt;") && html.includes("A&amp;B") && !html.includes('"onerror="'), "escaped values");
assert(html.includes(`intent://atlxpres.com/a/p/${id}#Intent;scheme=https;package=com.atlanticexpress.mobile;`));
const gone = share.page({ kind: "product", code: "p", id }, null);
assert(gone.includes("no longer available") && gone.includes('name="robots" content="noindex"'));
// Only well-formed fingerprints are published.
process.env.ANDROID_CERT_SHA256 = "nonsense, " + Array(32).fill("ab").join(":");
const links = share.assetLinks();
assert.strictEqual(links.length, 1);
assert.deepStrictEqual(links[0].target.sha256_cert_fingerprints, [Array(32).fill("AB").join(":")]);
process.env.ANDROID_CERT_SHA256 = "";
assert.deepStrictEqual(share.assetLinks(), []);
console.log("Advert share page passed: paths, escaping, app button, gone page, app-link file.");
