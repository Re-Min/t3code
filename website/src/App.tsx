import { useEffect, useMemo, useRef, useState } from "react";
import { InteractiveManorStage } from "./components/InteractiveManorStage";
import { COPY, type Locale, type ThemeMode } from "./lib/i18n";
import {
  FALLBACK_RELEASE,
  RELEASES_URL,
  REPO_URL,
  detectUserPlatform,
  fetchLatestSoutiiRelease,
  findReleaseAssetUrl,
  platformDisplayName,
  type ReleaseInfo,
} from "./lib/releases";

const VPS_SNIPPET = `export T3CODE_HOME="$HOME/.soutii"
/opt/soutii/t3 serve --host 127.0.0.1 --port 3773 --base-dir "$HOME/.soutii" --no-browser
/opt/soutii/t3 pair --base-dir "$HOME/.soutii"`;

const SOURCE_SNIPPET = `git clone https://github.com/Re-Min/soutii.git
cd soutii && vp install
vp dev`;

const GATEKEEPER_CMD = `xattr -cr "/Applications/Soutii (Beta).app"`;

const LOCALE_STORAGE_KEY = "soutii-site-locale-v2";

function resolveInitialLocale(): Locale {
  if (typeof window === "undefined") return "en";
  try {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (param === "en" || param === "zh") return param;
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  return "en";
}

function resolveInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "twilight";
  try {
    const saved = localStorage.getItem("soutii-site-theme");
    if (saved === "daylight" || saved === "twilight") return saved;
  } catch {}
  return "twilight";
}

export function App() {
  const [locale, setLocale] = useState<Locale>(resolveInitialLocale);
  const [theme, setTheme] = useState<ThemeMode>(resolveInitialTheme);
  const [release, setRelease] = useState<ReleaseInfo>(FALLBACK_RELEASE);
  const [releaseChecked, setReleaseChecked] = useState(true);
  const [activeGalleryId, setActiveGalleryId] = useState<string>(() =>
    resolveInitialLocale() === "zh" ? "zh-light" : "daylight",
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const copy = COPY[locale];
  const userPlatform = useMemo(() => detectUserPlatform(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    document.title = copy.metaTitle;
    try {
      localStorage.setItem("soutii-site-theme", theme);
    } catch {}
  }, [theme, locale, copy.metaTitle]);

  useEffect(() => {
    let alive = true;
    void fetchLatestSoutiiRelease().then((info) => {
      if (!alive) return;
      setRelease(info);
      setReleaseChecked(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  const copyCode = async (id: string, text: string) => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedId(id);
      showToast(copy.sandbox.toastCopied);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } else {
      showToast(
        locale === "zh"
          ? "浏览器拦截了剪贴板，请手动选中命令复制。"
          : "Clipboard blocked by browser — please select and copy manually.",
      );
    }
  };

  const urls = useMemo(
    () => ({
      macArm: findReleaseAssetUrl(release, /arm64\.dmg$/i),
      macIntel: findReleaseAssetUrl(release, /(x64|x86_64)\.dmg$/i),
      win: findReleaseAssetUrl(release, /\.exe$/i),
      linuxAppImage: findReleaseAssetUrl(release, /\.AppImage$/i),
      linuxDeb: findReleaseAssetUrl(release, /\.deb$/i),
      androidApk: findReleaseAssetUrl(release, /\.apk$/i),
    }),
    [release],
  );

  const primaryDownloadHref = useMemo(() => {
    if (!release?.assets?.length) return "#download";
    switch (userPlatform) {
      case "mac-arm64":
        return urls.macArm;
      case "mac-x64":
        return urls.macIntel;
      case "win-x64":
        return urls.win;
      case "linux-appimage":
        return urls.linuxAppImage;
      case "android":
        return urls.androidApk;
      case "ios":
        return "#mobile";
      default:
        return "#download";
    }
  }, [release, userPlatform, urls]);

  const activeGallery =
    copy.guideSection.galleryTabs.find((g) => g.id === activeGalleryId) ??
    copy.guideSection.galleryTabs[0]!;

  return (
    <>
      {/* Sticky Wooden RPG HUD Navbar */}
      <header className="manor-nav">
        <div className="container manor-nav-inner">
          <a
            href="#top"
            className="nav-brand"
            aria-label={locale === "zh" ? "Soutii 首页" : "Soutii Home"}
          >
            <img
              src="./assets/soutii-logo.png"
              alt={locale === "zh" ? "Soutii 徽章" : "Soutii crest"}
              className="nav-brand-crest pixel-art"
            />
            <img
              src="./assets/soutii-wordmark.png"
              alt="Soutii"
              className="nav-brand-word pixel-art"
            />
          </a>

          <nav className="nav-links" aria-label={locale === "zh" ? "主导航" : "Primary"}>
            <a href="#manor" className="nav-link">
              {copy.nav.manor}
            </a>
            <a href="#buildings" className="nav-link">
              {copy.nav.buildings}
            </a>
            <a href="#guide" className="nav-link">
              {copy.nav.guide}
            </a>
            <a href="#mobile" className="nav-link">
              {copy.nav.mobile}
            </a>
            <a href="#download" className="nav-link">
              {copy.nav.download}
            </a>
          </nav>

          <div className="nav-controls">
            <button
              type="button"
              className="manor-btn manor-btn-sm"
              onClick={() => setTheme((t) => (t === "twilight" ? "daylight" : "twilight"))}
              aria-label="Toggle Daylight / Twilight"
            >
              {theme === "twilight" ? `☀️ ${copy.nav.daylight}` : `🌙 ${copy.nav.twilight}`}
            </button>
            <button
              type="button"
              className="manor-btn manor-btn-sm"
              onClick={() => {
                const next: Locale = locale === "en" ? "zh" : "en";
                setLocale(next);
                setActiveGalleryId(next === "zh" ? "zh-light" : "daylight");
                try {
                  localStorage.setItem(LOCALE_STORAGE_KEY, next);
                } catch {}
              }}
            >
              {locale === "en" ? "中文" : "EN"}
            </button>
            <a href="#download" className="manor-btn manor-btn-sm manor-btn-primary">
              {copy.nav.download}
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* CHAPTER I: Panoramic 16-bit Sky Hero + Playable 2.5D Pixel Manor */}
        <section id="manor" className="hero-section">
          <div className="hero-backdrop" aria-hidden="true">
            <img
              src="./assets/hero-sky-day.png"
              alt=""
              className="hero-sky-layer"
              style={{ opacity: theme === "daylight" ? 1 : 0 }}
            />
            <img
              src="./assets/hero-sky-twilight.png"
              alt=""
              className="hero-sky-layer"
              style={{ opacity: theme === "twilight" ? 1 : 0 }}
            />
            <div className="hero-sky-veil" />
            {theme === "twilight" && (
              <>
                <span
                  className="hero-firefly"
                  style={{ left: "14%", top: "32%", animationDelay: "0s" }}
                />
                <span
                  className="hero-firefly"
                  style={{ left: "26%", top: "48%", animationDelay: "1.4s" }}
                />
                <span
                  className="hero-firefly"
                  style={{ left: "76%", top: "28%", animationDelay: "2.2s" }}
                />
                <span
                  className="hero-firefly"
                  style={{ left: "86%", top: "52%", animationDelay: "0.7s" }}
                />
                <span
                  className="hero-firefly"
                  style={{ left: "64%", top: "40%", animationDelay: "3.1s" }}
                />
              </>
            )}
          </div>

          <div className="container hero-content">
            <span className="pixel-badge badge-moss">{copy.hero.eyebrow}</span>

            <div className="hero-lockup">
              <img
                src="./assets/soutii-logo.png"
                alt="Soutii 16-bit pixel-art crest"
                className="hero-crest pixel-art"
              />
              <img
                src="./assets/soutii-wordmark.png"
                alt="Soutii"
                className="hero-wordmark pixel-art"
              />
            </div>

            <h1 className={`hero-title ${locale === "en" ? "font-pixel-display" : ""}`}>
              {copy.hero.tagline}
            </h1>
            <p className="hero-subline">{copy.hero.subline}</p>

            <div className="hero-cta-row">
              <a
                href={primaryDownloadHref}
                target={primaryDownloadHref.startsWith("http") ? "_blank" : undefined}
                rel={primaryDownloadHref.startsWith("http") ? "noreferrer" : undefined}
                className="manor-btn manor-btn-lg manor-btn-primary"
              >
                ▶{" "}
                {userPlatform === "unknown"
                  ? copy.hero.downloadFallback
                  : `${copy.hero.downloadPrimary} ${platformDisplayName(userPlatform, locale)}`}
              </a>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="manor-btn manor-btn-lg manor-btn-gold"
              >
                ★ {copy.hero.viewGithub}
              </a>
              <a href="#mobile" className="manor-btn manor-btn-lg">
                📱 {copy.hero.mobileCta}
              </a>
            </div>

            <div className="hero-providers">{copy.hero.providersNote}</div>

            {/* PLAYABLE 2.5D PIXEL-ART MANOR SANDBOX */}
            <InteractiveManorStage locale={locale} theme={theme} copy={copy} onToast={showToast} />
          </div>
        </section>

        {/* CHAPTER II: 4 Manor Buildings */}
        <section id="buildings" className="chapter chapter-alt">
          <div className="container">
            <div className="chapter-head">
              <span className="chapter-kicker">{copy.buildingsSection.kicker}</span>
              <h2 className={`chapter-title ${locale === "en" ? "font-pixel-display" : ""}`}>
                {copy.buildingsSection.title}
              </h2>
              <p className="chapter-subtitle">{copy.buildingsSection.subtitle}</p>
            </div>

            <div className="buildings-grid">
              {copy.buildingsSection.items.map((b) => (
                <article key={b.id} className="rpg-card">
                  <div className="building-emblem-wrap">
                    <img src={b.icon} alt={b.name} className="building-emblem pixel-art" />
                    <span className="pixel-badge badge-wood">{b.badge}</span>
                  </div>
                  <h3>{b.name}</h3>
                  <div className="rpg-card-sub">{b.subtitle}</div>
                  <p>{b.description}</p>
                  <ul className="rpg-checklist">
                    {b.highlights.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER III: Field Guide + Real High-DPI App Captures */}
        <section id="guide" className="chapter">
          <div className="container">
            <div className="chapter-head">
              <span className="chapter-kicker">{copy.guideSection.kicker}</span>
              <h2 className={`chapter-title ${locale === "en" ? "font-pixel-display" : ""}`}>
                {copy.guideSection.title}
              </h2>
              <p className="chapter-subtitle">{copy.guideSection.subtitle}</p>
            </div>

            <div className="guide-grid">
              {copy.guideSection.stages.map((st) => (
                <article key={st.id} className="guide-card">
                  <div className="guide-card-top">
                    <div className="inspector-sprite-box">
                      <img src={st.bed} alt="" className="sprite-bed" />
                      {st.crop && <img src={st.crop} alt="" className="sprite-crop" />}
                    </div>
                    <div>
                      <span className={`stage-chip stage-${st.id}`}>{st.badge}</span>
                      <h3 style={{ margin: "5px 0 0", fontSize: "17px" }}>{st.label}</h3>
                    </div>
                  </div>
                  <div className="guide-card-detail">
                    <div>
                      <span className="guide-detail-label">{copy.guideSection.triggerLabel}</span>
                      {st.trigger}
                    </div>
                    <div>
                      <span className="guide-detail-label">{copy.guideSection.actionLabel}</span>
                      {st.action}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Real App High-DPI Screenshot Viewer */}
            <div className="gallery-box">
              <div className="gallery-head">
                <span className="pixel-badge badge-moss">{copy.guideSection.galleryTitle}</span>
                <div
                  className="gallery-tabs"
                  role="tablist"
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                    e.preventDefault();
                    const tabs = copy.guideSection.galleryTabs;
                    const idx = tabs.findIndex((t) => t.id === activeGallery.id);
                    const delta = e.key === "ArrowRight" ? 1 : -1;
                    const next = tabs[(idx + delta + tabs.length) % tabs.length];
                    if (next) setActiveGalleryId(next.id);
                  }}
                >
                  {copy.guideSection.galleryTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeGallery.id === tab.id}
                      className={`manor-btn manor-btn-sm ${
                        activeGallery.id === tab.id ? "manor-btn-gold" : ""
                      }`}
                      onClick={() => setActiveGalleryId(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="gallery-screen-wrap">
                <img
                  src={activeGallery.src}
                  alt={activeGallery.label}
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <p className="gallery-caption">{activeGallery.caption}</p>
            </div>
          </div>
        </section>

        {/* CHAPTER IV: Native Mobile Shell (Pocket Manor) */}
        <section id="mobile" className="chapter chapter-alt">
          <div className="container">
            <div className="chapter-head">
              <span className="chapter-kicker">{copy.mobileSection.kicker}</span>
              <h2 className={`chapter-title ${locale === "en" ? "font-pixel-display" : ""}`}>
                {copy.mobileSection.title}
              </h2>
              <p className="chapter-subtitle">{copy.mobileSection.subtitle}</p>
            </div>

            <div className="mobile-banner-frame">
              <img
                src="./assets/screens/mobile-showcase.webp"
                alt={
                  locale === "zh"
                    ? "Soutii iPhone 横屏日间与暮光像素庄园实拍"
                    : "Soutii iPhone 17 locked-landscape Daylight and Twilight Manor"
                }
                loading="lazy"
                decoding="async"
              />
            </div>

            <div className="mobile-pills-grid">
              {copy.mobileSection.pills.map((pill) => (
                <div key={pill.title} className="mobile-pill-card">
                  <h4>{pill.title}</h4>
                  <p>{pill.detail}</p>
                </div>
              ))}
            </div>

            <div style={{ textAlign: "center" }}>
              <a
                href={`${REPO_URL}/blob/main/mobile-shell/README.md`}
                target="_blank"
                rel="noreferrer"
                className="manor-btn manor-btn-gold"
              >
                📱 {copy.mobileSection.cta} →
              </a>
            </div>
          </div>
        </section>

        {/* CHAPTER V: Under the Soil — Full T3 Engine Fidelity */}
        <section className="chapter">
          <div className="container">
            <div className="chapter-head">
              <span className="chapter-kicker">{copy.engineSection.kicker}</span>
              <h2 className={`chapter-title ${locale === "en" ? "font-pixel-display" : ""}`}>
                {copy.engineSection.title}
              </h2>
              <p className="chapter-subtitle">{copy.engineSection.subtitle}</p>
            </div>

            <div className="engine-grid">
              {copy.engineSection.cards.map((card) => (
                <article key={card.tag} className="engine-card">
                  <span className="pixel-badge badge-wood" style={{ alignSelf: "flex-start" }}>
                    {card.tag}
                  </span>
                  <h3 style={{ margin: "2px 0 0", fontSize: "18px" }}>{card.title}</h3>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--fg-muted)" }}>
                    {card.desc}
                  </p>
                  <div className="engine-stat">✦ {card.stat}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER VI: The Download Tavern */}
        <section id="download" className="chapter chapter-alt">
          <div className="container">
            <div className="chapter-head">
              <span className="chapter-kicker">{copy.downloadSection.kicker}</span>
              <h2 className={`chapter-title ${locale === "en" ? "font-pixel-display" : ""}`}>
                {copy.downloadSection.title}
              </h2>
              <p className="chapter-subtitle">{copy.downloadSection.subtitle}</p>
            </div>

            <div className="release-strip">
              {!releaseChecked ? (
                <span>{copy.downloadSection.releaseLoading}</span>
              ) : release ? (
                <>
                  <span className="pixel-badge badge-moss">
                    {copy.downloadSection.releaseFound}: {release.tag_name}
                  </span>
                  <a href={release.html_url} target="_blank" rel="noreferrer">
                    {copy.downloadSection.releaseLatestLink} →
                  </a>
                </>
              ) : (
                <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                  {copy.downloadSection.releaseLatestLink} →
                </a>
              )}
            </div>

            <div className="tavern-grid">
              {/* Desktop Card */}
              <article className="tavern-card">
                <div className="tavern-top">
                  <img
                    src="./assets/icons/desktop.png"
                    alt="Desktop App"
                    className="tavern-icon pixel-art"
                  />
                  <div>
                    <span className="pixel-badge badge-wood">
                      {copy.downloadSection.desktop.badge}
                    </span>
                    <h3>{copy.downloadSection.desktop.title}</h3>
                    <p>{copy.downloadSection.desktop.desc}</p>
                  </div>
                </div>
                <div className="download-links">
                  <a
                    href={urls.macArm}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm manor-btn-primary"
                  >
                    {copy.downloadSection.desktop.macArm}
                  </a>
                  <a
                    href={urls.macIntel}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.desktop.macIntel}
                  </a>
                  <a
                    href={urls.win}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.desktop.win}
                  </a>
                  <a
                    href={urls.linuxAppImage}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.desktop.linuxAppImage}
                  </a>
                  <a
                    href={urls.linuxDeb}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.desktop.linuxDeb}
                  </a>
                </div>
                <div className="gatekeeper-note">{copy.downloadSection.desktop.gatekeeperNote}</div>
                <div className="code-block">
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void copyCode("gate", GATEKEEPER_CMD)}
                  >
                    {copiedId === "gate" ? copy.downloadSection.copied : copy.downloadSection.copy}
                  </button>
                  {GATEKEEPER_CMD}
                </div>
              </article>

              {/* Mobile Card */}
              <article className="tavern-card">
                <div className="tavern-top">
                  <img
                    src="./assets/icons/mobile.png"
                    alt="Mobile Shell"
                    className="tavern-icon pixel-art"
                  />
                  <div>
                    <span className="pixel-badge badge-wood">
                      {copy.downloadSection.mobile.badge}
                    </span>
                    <h3>{copy.downloadSection.mobile.title}</h3>
                    <p>{copy.downloadSection.mobile.desc}</p>
                  </div>
                </div>
                <div className="download-links">
                  <a
                    href={urls.androidApk}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm manor-btn-gold"
                  >
                    {copy.downloadSection.mobile.androidApk}
                  </a>
                  <a
                    href={`${REPO_URL}/blob/main/mobile-shell/README.md`}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.mobile.iosGuide} →
                  </a>
                </div>
              </article>

              {/* Self-Host VPS Card */}
              <article className="tavern-card">
                <div className="tavern-top">
                  <img
                    src="./assets/icons/vps.png"
                    alt="Self-Host VPS"
                    className="tavern-icon pixel-art"
                  />
                  <div>
                    <span className="pixel-badge badge-moss">{copy.downloadSection.vps.badge}</span>
                    <h3>{copy.downloadSection.vps.title}</h3>
                    <p>{copy.downloadSection.vps.desc}</p>
                  </div>
                </div>
                <div className="code-block">
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void copyCode("vps", VPS_SNIPPET)}
                  >
                    {copiedId === "vps" ? copy.downloadSection.copied : copy.downloadSection.copy}
                  </button>
                  {VPS_SNIPPET}
                </div>
                <div>
                  <a
                    href={`${REPO_URL}/blob/main/deploy/soutii/README.md`}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    {copy.downloadSection.vps.guideLink} →
                  </a>
                </div>
              </article>

              {/* Source Code Card */}
              <article className="tavern-card">
                <div className="tavern-top">
                  <img
                    src="./assets/icons/source.png"
                    alt="MIT Open Source"
                    className="tavern-icon pixel-art"
                  />
                  <div>
                    <span className="pixel-badge badge-moss">
                      {copy.downloadSection.source.badge}
                    </span>
                    <h3>{copy.downloadSection.source.title}</h3>
                    <p>{copy.downloadSection.source.desc}</p>
                  </div>
                </div>
                <div className="code-block">
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void copyCode("src", SOURCE_SNIPPET)}
                  >
                    {copiedId === "src" ? copy.downloadSection.copied : copy.downloadSection.copy}
                  </button>
                  {SOURCE_SNIPPET}
                </div>
                <div>
                  <a
                    href={REPO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="manor-btn manor-btn-sm"
                  >
                    ★ {copy.downloadSection.source.repoLink} →
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      {/* Cozy Manor Signpost Footer */}
      <footer className="manor-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <img
              src="./assets/soutii-logo.png"
              alt="Soutii crest"
              className="nav-brand-crest pixel-art"
            />
            <div>
              <img
                src="./assets/soutii-wordmark.png"
                alt="Soutii"
                className="nav-brand-word pixel-art"
              />
              <div style={{ fontSize: "13px", color: "var(--fg-muted)", marginTop: "4px" }}>
                {copy.footer.tagline}
              </div>
            </div>
          </div>

          <div className="footer-links">
            {copy.footer.links.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            ))}
          </div>

          <div className="footer-meta">
            <span>{copy.footer.builtOn}</span>
            <span className="font-pixel-tag">SOUTII.COM</span>
          </div>
        </div>
      </footer>

      {toast && (
        <div className="manor-toast" role="status" aria-live="polite">
          ✦ {toast}
        </div>
      )}
    </>
  );
}
