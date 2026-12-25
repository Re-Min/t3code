import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

/**
 * Merges upstream `apps/web/dist` into `apps/farm-web/dist` as same-origin `classic.html`
 * with a non-invasive floating "返回庄园 (Return to Farm)" bridge script injected only into
 * `classic.html`, preserving `t3code://app`, `window.desktopBridge`, IDB, Cookies, and T3 Connect.
 */
const farmDist = NodePath.resolve(import.meta.dirname, "../dist");
const webDist = NodePath.resolve(import.meta.dirname, "../../web/dist");

if (!NodeFS.existsSync(NodePath.join(webDist, "index.html"))) {
  console.warn(
    `[merge-classic] Skipping classic.html merge: ${webDist}/index.html not found. Build apps/web first to bundle full classic escape hatch.`,
  );
  process.exit(0);
}

for (const entry of NodeFS.readdirSync(webDist, { withFileTypes: true })) {
  if (entry.name === "index.html") continue;
  const src = NodePath.join(webDist, entry.name);
  const dst = NodePath.join(farmDist, entry.name);
  if (entry.isDirectory()) {
    NodeFS.cpSync(src, dst, { recursive: true, force: false });
  } else if (!NodeFS.existsSync(dst)) {
    NodeFS.copyFileSync(src, dst);
  }
}

const returnBarScript = `<script>
(function(){
  if (document.getElementById("t3-farm-return-bar")) return;
  var bar = document.createElement("button");
  bar.id = "t3-farm-return-bar";
  bar.textContent = "◀ 返回像素庄园";
  bar.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647;padding:6px 12px;background:#3a2414;color:#fbf1d6;border:2px solid #c99560;box-shadow:0 3px 0 #1f1208;font-size:12px;font-weight:700;cursor:pointer;";
  bar.onclick = function(){ window.location.href = "./index.html"; };
  var mount = function(){ if (document.body && !document.getElementById("t3-farm-return-bar")) document.body.appendChild(bar); };
  if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
</script>`;

const webHtml = NodeFS.readFileSync(NodePath.join(webDist, "index.html"), "utf8");
const classicHtml = webHtml.includes("</body>")
  ? webHtml.replace("</body>", `${returnBarScript}\n</body>`)
  : `${webHtml}\n${returnBarScript}`;

NodeFS.writeFileSync(NodePath.join(farmDist, "classic.html"), classicHtml, "utf8");
console.log(`[merge-classic] Merged apps/web/dist -> ${NodePath.join(farmDist, "classic.html")}`);
