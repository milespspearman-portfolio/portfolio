import { useState, useEffect, useRef, Fragment } from "react";

// Sep 4 2026 — Miles retired the Spotify green sitewide. Aug 26: "the green
// spotify was honestly not great if we didn't fully drive into it"; Aug 27:
// "sweep the green". `mint` keeps its name (it still means "playing / press
// this" everywhere it reads) and now resolves to white, so nothing green
// renders on any route. The green site lives at tag spotify-live-2026-09-04.
const C = {
  bg: "var(--c-bg)", mint: "var(--c-mint)", pink: "#FF6B9D", red: "#FA0F00", gold: "#F5C518",
  white: "var(--c-white)", gray: "var(--c-gray)", darkGray: "var(--c-darkGray)",
  glass: "var(--c-glass)", border: "var(--c-border)", goldInk: "var(--c-goldInk)",
};
// Oct 11 2026 day/night toggle: the palette values are CSS variables, set per
// theme in THEME_CSS (dark values are the hexes above, unchanged). red, gold and
// pink stay literal hexes because hue code appends hex alpha to them.
// alpha(): a palette colour at P% opacity (replaces the old `${C.x}NN` suffix).
const alpha = (c, p) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
// inkHue(): a role/category hue used as TEXT. Dark: the hue itself. Light: gold
// takes goldInk, the others are deepened (--c-hue-ink) so they read on the light bed.
const inkHue = (h) => h === C.gold ? C.goldInk : `color-mix(in srgb, ${h} var(--c-hue-ink), #000)`;
const F = `'Outfit', sans-serif`;
// Tyler build (Nov 20 2026): serif caps for page and chapter headings (the mock's face).
const SERIF = `'Instrument Serif', 'Minion Pro Condensed', 'Minion Pro', Georgia, serif`;

// Nov 30 2026, Miles: "for the email me, lets make it so it copies the email to
// their clipboard, then for the connect on linkedin, can we just do connect on
// (linkedin) logo". Every email link copies the address and shows "Copied!" for
// 1.5 s; if the clipboard is blocked it falls back to the mailto: as before.
const EMAIL = "milespspearman@gmail.com";
function CopyEmailLink({ children, copiedChildren = "Copied!", onCopied, ...rest }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const done = () => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setCopied(false); onCopied?.(); }, 1500);
  };
  // Older path for in-app browsers (Instagram, LinkedIn) that block the clipboard API.
  const legacyCopy = () => {
    try {
      const t = document.createElement("textarea");
      t.value = EMAIL; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
      document.body.appendChild(t); t.select(); t.setSelectionRange(0, EMAIL.length);
      const ok = document.execCommand("copy"); t.remove(); return ok;
    } catch { return false; }
  };
  const onClick = (e) => {
    e.preventDefault();
    const fallback = () => { if (legacyCopy()) done(); else window.location.href = `mailto:${EMAIL}`; };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(EMAIL).then(done, fallback);
    else fallback();
  };
  return (
    <a href={`mailto:${EMAIL}`} onClick={onClick} title={`Copy ${EMAIL}`} {...rest}>
      {copied ? copiedChildren : children}
    </a>
  );
}
// LinkedIn "in" mark, sized to the text, drawn in currentColor so it follows each button's ink.
function LinkedInLogo({ size = "1.05em" }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" focusable="false"
      style={{ display: "inline-block", verticalAlign: "-0.15em", marginLeft: "0.35em", pointerEvents: "none" }}>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

function useInView(t = 0.08) {
  const ref = useRef(null);
  const [v, setV] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) setV(true); }, { threshold: t });
    o.observe(el);
    return () => o.disconnect();
  }, [t]);
  return [ref, v];
}

// Play every <video> inside `ref` only while the container is on screen —
// muted autoplay tiles otherwise burn CPU/battery off-screen. Shared by the
// opening wall AND the restored hero row (both hold ~16 looping videos).
function usePlayWhenVisible(ref, threshold = 0.05) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      el.querySelectorAll("video").forEach(v => {
        if (entry.isIntersecting) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
        else v.pause();
      });
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold]);
}

function FadeIn({ children, delay = 0, style = {} }) {
  const [ref, v] = useInView();
  return <div ref={ref} style={{ opacity: v ? 1 : 0, transform: v ? "translateY(0)" : "translateY(24px)", transition: `opacity 0.6s ease ${delay}s, transform 0.6s ease ${delay}s`, ...style }}>{children}</div>;
}

// ===== PLAYER HELPERS =====
// Local library paths in the data map 1:1 onto files served from /public
const srcOf = (r) => !r.mp4 ? "" : (r.mp4.startsWith("/reels/") ? r.mp4 : r.mp4.replace("~/Downloads/Claude/miles-portfolio-reels", "/reels"));
// A row may carry an explicit `thumb` instead of deriving one from its mp4 —
// that is how a WATCH-ONLY row (below) gets art with no local video file.
const thumbOf = (r) => r.thumb || (r.mp4 ? srcOf(r).replace("/reels/", "/thumbs/").replace(/\.mp4$/, ".jpg") : "");
// ===== WATCH-ONLY ROWS (Aug 10 2026) =====
// A row with NO `mp4` is real published work that is not hosted here. Built for
// the six Photoshop Archives longform episodes: they run 27 to 61 minutes, and
// committing an hour of 1080p to make a portfolio row playable is the wrong
// trade — the episode lives on YouTube, so the row carries its official
// thumbnail and sends you there. Everywhere the site would mount a <video> it
// mounts the poster + a watch affordance instead. The row is otherwise a normal
// reel: it counts, it sorts, it carries chips, it appears in every total.
const watchOnly = (r) => !r.mp4;
const playsNum = (p) => { const n = parseFloat(p); if (isNaN(n)) return 0; return /m/i.test(p) ? n * 1e6 : /k/i.test(p) ? n * 1e3 : n; };
// Some platforms never publish view counts (LinkedIn — verified: scrapers
// return reactions/comments/shares only — and IG carousels). Blank plays
// render "N/A" so absence can't be misread as zero or a data error.
// Display-only; the plays field stays "" so no derived total moves.
const playsLabel = (r) => r.plays || "N/A";
// Platform name from a reel's post URL — link labels say the real source.
// Nov 1 2026: Frame.io review links (f.io short links) were falling through to
// "Instagram"; they name their own host now.
const platformOf = (r) => r.postUrl?.includes("linkedin.com") ? "LinkedIn" : (r.postUrl?.includes("youtu") ? "YouTube" : (r.postUrl?.includes("tiktok.com") ? "TikTok" : (/\/\/(f\.io|([^/]*\.)?frame\.io)\//.test(r.postUrl || "") ? "Frame.io" : "Instagram")));
// Miles Jul 6: bare "@adobe" is vague now that LinkedIn/YouTube reels carry
// source tags — IG handles get an explicit " IG" suffix at display time.
// Data subs stay verbatim; likes/date parsing is untouched.
// Nov 27 2026: TikTok posts get " TikTok" the same way.
const handleTag = (r) => r.sub.split(" · ")[0] + (r.postUrl?.includes("instagram.com") ? " IG" : (r.postUrl?.includes("tiktok.com") ? " TikTok" : ""));
const subTag = (r) => { const p = r.sub.split(" · "); return [handleTag(r), ...p.slice(1)].join(" · "); };
const fmtPlays = (n) => n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}K` : String(Math.round(n));

// What a watch-only row renders in place of the <video>: its real thumbnail,
// with a mint watch button over it. Deliberately NOT dressed up as a broken
// player — the runtime is printed on it, so the click is an informed one
// ("this is 27 minutes, it opens on YouTube") rather than a dead play button.
// Reused at every playback surface so the behaviour is identical everywhere.
function WatchFrame({ reel, radius = 12, minH }) {
  return (
    <a href={reel.postUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
      aria-label={`Watch ${reel.title} on ${platformOf(reel)}`}
      style={{ position: "relative", display: "block", width: "100%", aspectRatio: reel.landscape ? "16 / 9" : "9 / 16", minHeight: minH, borderRadius: radius, overflow: "hidden", background: "#000", textDecoration: "none" }}>
      {thumbOf(reel) && <img src={thumbOf(reel)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
      <span style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(10,10,10,0.15) 40%, rgba(10,10,10,0.82))" }} />
      <span style={{ position: "absolute", left: 0, right: 0, bottom: 14, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "0 12px" }}>
        {reel.runtime && <span style={{ fontFamily: F, fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.82)" /* on media */, letterSpacing: 1.5, textTransform: "uppercase" }}>Full episode · {reel.runtime}</span>}
        <span style={{ fontFamily: F, fontSize: 13, fontWeight: 700, color: C.bg, background: C.mint, padding: "9px 20px", borderRadius: 100, whiteSpace: "nowrap" }}>Watch on {platformOf(reel)} ↗</span>
      </span>
    </a>
  );
}

// ===== PROSE (Aug 10 2026) — the description presentation layer =====
// Spec: research/DESCRIPTION-FORMATTING-SPEC-2026-08-10.md. Miles's ask was
// "each sentence is their own paragraph"; the research landed on one IDEA per
// paragraph (NN/G), which on his own copy is his instinct minus one break.
//
// TWO NUMBERS THIS FIXES, both measured on his running dev server:
//  - `60ch` in Outfit renders ~88 real characters, not 60. CSS `ch` measures the
//    `0` glyph, which in this font is ~47% wider than the average prose
//    character. 88 is over Baymard's 75 and over WCAG 1.4.8's 80 ceiling.
//    Conversion for Outfit: real chars ≈ ch × 1.47, so 46ch ≈ 68 characters.
//    Hard ceiling is 54ch (80 chars) — never write more.
//  - A 10px paragraph gap against a 23.25px line-height is 0.43 of a line. That
//    does not read as a paragraph break, it reads as a loose line. 1.5em ≈ one
//    full line-height, which is what makes a chunk look like a chunk.
//
// Takes an authored ARRAY (breaks Miles chose) or a plain STRING (breaks derived
// at sentence boundaries). That split matters: BUCKET_INTROS reads its strings
// out of `capabilities[].body` specifically so the role page renders the same
// bytes he wrote, so the breaking happens in the renderer and the data stays
// byte-identical. If a body ever needs two sentences riding together, author
// that entry as an array — which is why this takes both.
// The lookahead needs whitespace + a capital, so decimals survive ("2.6M plays"
// has no space after the period). It would mis-split "U.S. Bank"; none exists,
// and array-authoring is the escape hatch if one ever does.
const SENTENCE_SPLIT = /(?<=[.!?])\s+(?=[A-Z“"'(])/;
function Prose({ text, as = "div", size = 15, gap = "1.5em", measure = "46ch", color = "rgba(var(--c-ink-rgb),0.84)", lh = 1.55, style }) {
  const paras = Array.isArray(text) ? text : String(text).split(SENTENCE_SPLIT);
  // `as="span"` exists because one caller sits inside an <a>, where <div><p>
  // would be invalid nesting. Same look, legal DOM.
  const Wrap = as, Para = as === "span" ? "span" : "p";
  const paraStyle = (n) => ({ fontFamily: F, fontSize: size, color, lineHeight: lh, textWrap: "pretty", margin: n ? `${gap} 0 0` : 0, ...(as === "span" ? { display: "block" } : null) });
  // fontFamily + fontSize on the WRAPPER are load-bearing, not decoration.
  // `ch` resolves against the font of the element it is written on. The measure
  // lives on this wrapper, so without these the browser sizes `46ch` using the
  // inherited fallback font's zero glyph (8.0px here) instead of Outfit's
  // (9.84px) — a 368px column instead of 453px, ~52 characters instead of ~64.
  // Caught by measuring the rendered line, not by reading the CSS.
  return (
    <Wrap style={{ fontFamily: F, fontSize: size, maxWidth: measure, ...(as === "span" ? { display: "block" } : null), ...style }}>
      {paras.map((p, n) => <Para key={n} style={paraStyle(n)}>{p}</Para>)}
    </Wrap>
  );
}

const GRADS = [
  ["#2A2A2A", "#E8E8E8"], ["#4A0C26", "#FF6B9D"], ["#0C3A4A", "#2BC8F0"], ["#2E0C4A", "#B44CF0"],
];
const gradFor = (i) => `linear-gradient(135deg, ${GRADS[i % GRADS.length][0]}, ${GRADS[i % GRADS.length][1]})`;

// What Miles did on each playlist's videos — his words, retag per playlist as needed.
// Aug 7 2026: the six hosted event runs read "Creative Directed, Hosted, & Produced"
// — Miles's exact line for those runs (his comma before the ampersand, verbatim).
// Oct 11 2026: every line in his noun style ("Creative Director, Producer, Host"), his yes; same words, same order.
const EVENT_ROLES = {
  "Side Projects": "Host", // Oct 11 2026, his words: Taco Bell x Upworthy "I was just the host"; UC "i did edit" (per-video role on the reel)
  "’24 IBC Amsterdam": "Creative Director, Producer, Shooter, Editor, Host", // Nov 27 2026, his words: "ibc 2024 -- everything" (same line as '24 NAB, his "did it all" line)
  "’24 MAX Miami": "Creative Director, Producer, Host", // Oct 11 2026, his words (was "Creative Directed, Hosted, & Produced")
  "’24 NAB Vegas": "Creative Director, Producer, Shooter, Editor, Host", // Oct 11 2026, his words ("i did it all, i hosted, edited, produced")
  "’25 Summit Vegas": "Creative Director, Producer, Host",
  // Aug 10 2026, Miles's own correction — "MAX LA i concpeted,scripted,
  // produced and hosted and directed i did it all". The old line ("Created,
  // produced & hosted") dimmed Concept/Script and Directed, contradicting his
  // signed MAX case text on the same page. This is the standard line of its
  // group, his comma style, verbatim.
  "’25 MAX LA": "Creative Director, Producer, Host",
  "’25 MAX London": "Creative Director, Producer, Host",
  "’25 NAB Vegas": "Producer", // Oct 11 2026, his words (was "Creative Directed, Hosted, & Produced"; videos are tagged Mine end to end, no host tag)
  "Employee Spotlights: Season 1": "Producer, Creative Director",
  "Employee Spotlights: Season 2": "Producer, Creative Director",
  "Employee Spotlights: Season 3": "Producer, Creative Director",
  "’26 Summit": "Producer",
  "’26 NAB Vegas": "Producer, Director", // Nov 27 2026, his words: "nab 2026 produced and directed"
  "Artist Spotlights": "Producer, Creative Director",
  "Always-On": "Producer",
  "Photoshop Archives": "Producer",
  "’25 IBC Amsterdam": "Creative Director, Host", // Nov 27 2026, his words: "ibc 2025 hosted and creative" (was "Host, On-Camera Talent")
  "Brand Partnerships": "Producer, with the in-house team",
  "Adobe × NFL": "Producer, in partnership with the NFL",
  "Adobe MAX Product Demos": "Producer, Creative Director, Coach",
  "’25 MAX Customer Stories": "Producer, Creative Director, Shooter, Coach", // Dec 21 2026: "I concepted, shot (had support with a couple freelancers), and directed these."
  // Sep 22 2026, Miles on The College Tour segment: "hosted and creative".
  "The College Tour": "Host", // Oct 11 2026, his words: "for The College Tour I was just the host" (was "Host, Creative Director")
  "Miles.Spearman": "Brainstormed, Researched, Shot, Scripted, Edited & Posted: 1-Person Production",
  "Miles Music Media": "Brainstormed, Researched, Shot, Scripted, Edited & Posted: 1-Person Production",
  "Miles on YouTube": "Brainstormed, Researched, Shot, Scripted, Edited & Posted: 1-Person Production",
  // Nov 1 2026, his words for the Trevor Noah and Alysa Liu videos: "shot, edited, and creative directed" (first letter capped at the head of the line).
  "’26 Adobe For All": "Shot, edited, and creative directed",
  // Nov 4 2026, his words: "I was producer on YAWA credit, You Asked We Answered Creative Cloud Series."
  "You Asked We Answered Creative Cloud Series": "Producer",
  // ===== FY26 additions (Dec 17 2026, branch fy26-additions-2026-12-17, not pushed) =====
  // Source for every line: the FY26 Social Production Tracker (the Workfront export), Producer(s) column,
  // unless a line quotes him. FLAGGED for his glance before push.
  "’26 MAX Miami": "Producer", // tracker names Miles as producer on all five MAX rows; Miami from the Drex Lee caption ("#AdobeMAX in Miami")
  // Dec 15 2026 deck ruling: The Brief S2 is "co-produced with Tyler" everywhere. Tracker Producer(s): Miles + Tyler Liebentritt.
  "The Brief: Season 2": "Co-producer",
  // Dec 9 2026, his words in chat (fy26-promotion-deck docs/Portfolio_Update_Handoff.md §4): "creative and producer".
  "Adobe × Parsons": "Creative and producer",
  "Convert to Layers": "Producer", // tracker Producer(s): Jayson Oertel, Miles, MacKenzie Moring on every row
};
// What a playlist was FOR, in one line — the goal, not the job. Sits directly
// under the role line in the playlist header, small and gray, the same quiet
// register the reel counts and credits use, so the loud line on the header
// stays the role line.
// DEFAULT PLACEMENT, pending Miles's veto: on Aug 10 he wrote this sentence for
// the product-demo playlist but did not say where it should live, and this is
// the slot that reads as "why this existed" without competing with anything. If
// he wants it elsewhere, move the one string; if he kills it, delete the key.
// One entry today on purpose. The map is the pattern for the rest, and a
// playlist with no entry renders exactly as it does now.
const EVENT_GOALS = {
  "Adobe MAX Product Demos": "Show the people behind our product launches",
};
// ===== ROLE CREDITS (Aug 7 2026) — Miles's own wording from his sent email
// (Aug 1, "The edit breakdown you asked for"), applied ONLY to the reels that
// email names. Keyed by the Instagram shortcode inside each reel's postUrl, so
// a chip can never drift onto a retitled or re-sorted reel. NEVER add an entry
// that isn't in that email — the Employee Spotlights stay "produced &
// creatively directed" (Miles's own guardrail) and get no chip.
// EXTENSIBLE BY DESIGN (Aug 9 2026): "what was my role" is the first question a
// hiring manager asks, so the chip is primary information, not metadata. Miles
// is tagging the rest of the library now; every new reel is one more
// `"<shortcode>": "<his words>"` line here and it renders everywhere the chip
// renders, with zero layout work. A reel with no verified entry shows NOTHING —
// silence is the honesty floor, never a guessed credit.
const ROLE_CREDITS = {
  // "videos I've cut myself"
  "C51y-zEKwAr": "Cut myself", // ’24 NAB: Emoji Reaction Interviews
  "C56vDmUBrJI": "Cut myself", // ’24 NAB: Premiere Pro AI Announcement Reactions
  "C6E43DDsUfP": "Cut myself", // ’24 NAB: Premiere Enhanced Speech Live Test
  "C6HqT-KLF9R": "Cut myself", // ’24 NAB: Day-in-the-Life Recap
  "DAB_Fb0BUWZ": "Cut myself", // ’24 IBC: Premiere Pro AI: Emoji Reactions
  "DACI4I7O8GK": "Cut myself", // ’24 IBC: Premiere Pro Release (Customer Interviews)
  "DAEf4XeN5HT": "Cut myself", // ’24 IBC: Event Recap
  // "The pre-show and post-show content is mine end to end"
  "DBOzrP1IsyY": "Mine end to end", // ’24 MAX: 3 Things We Didn’t Expect
  "DBSAnTctwG3": "Mine end to end", // ’24 MAX: Beyond Your Job Title
  "DU9ZnA-D_Xu": "Mine end to end", // ’25 MAX: Sarah Shen’s Coolest Job
};
const shortcodeOf = (r) => { const m = (r.postUrl || "").match(/instagram\.com\/(?:p|reel)\/([^\/?#]+)/); return m ? m[1] : ""; };
const creditOf = (r) => ROLE_CREDITS[shortcodeOf(r)] || "";

// ===== REEL TAGS (Aug 10 2026) — Miles's completed role-tagging pass =====
// research/ROLE-TAGGING-2026-08-09.md: he filled the MILES column on every row.
// His codes, verbatim from that doc's header:
//   E  = cut myself
//   EE = mine end to end
//   H  = hosted/on-camera
//   D  = concepted/hosted/directed, agency cut
//   P  = produced
// Keyed by reel TITLE because the title column is the one he filled. All 111 of
// his rows matched exactly one reel in the data — no guesses, no near-misses.
// The 12 "Miles on YouTube" reels had no row in that doc, so they carried no
// chip. Aug 10 2026 he supplied the missing row himself, verbatim: "did
// everything it's the same as the jazz — they join cut by me". So all 12 are EE
// below, the same code the jazz library carries, and they join the Cut by Me
// mirror. This is his own answer filling his own gap, not an inference.
//
// WHAT A CODE IS ALLOWED TO CLAIM
// - Chips say the code and nothing more: E "Cut myself" · EE "Mine end to end" ·
//   H "Hosted" · D "Directed" · P "Produced".
// - In the role matrix, D lights Concept/Script and Directed. It does NOT light
//   Hosted, even though his written definition of D mentions hosting: he used a
//   separate H on exactly the runs he fronted ('25 Summit, MAX, IBC) and left it
//   off the produced work ('26 Summit, NFL, Brand Partnerships, Spotlights), so
//   H is his hosting signal and D on its own is not.
//   CONFIRMED by Miles Aug 10 2026, asked directly whether a D row should count
//   as hosted: "D doesn't count as hosted... i was behind the scenes". The read
//   above was already what shipped, so this is a confirmation, not a change —
//   no code moved, and H stays the only hosting signal.
// - EE lights Edited only. "Mine end to end" is a summary, not an itemisation,
//   and reading four more claims into it would be inventing them.
// - A parenthetical he wrote stays in the string verbatim and is read as a note,
//   not a code. "no concept" strips the Concept half of that row's D.
const REEL_TAGS = {
  // Nov 29 2026, Miles: "pleasd fix the chapter pages the trevor noah and alysa (dont forget i also shot those too"
  // E lights the edit chip; their own role line ("Shot, edited, and creative directed") stays visible beside it.
  "’26 Adobe For All: Trevor Noah": "E",
  "’26 Adobe For All: Alysa Liu": "E",
  // Side Projects
  "@UofCincy Social": "EE, H",
  "TacoBell x Upworthy Feature": "H",
  // ’24 IBC Amsterdam
  "’24 IBC: Premiere Pro AI: Emoji Reactions": "EE, E, H",
  "’24 IBC: Premiere Pro Release (Customer Interviews)": "EE, E, H",
  "’24 IBC: Event Recap": "EE, E, H",
  // ’24 MAX Miami — the two held rows are RELEASED (Aug 10). Miles settled the
  // email-vs-column conflict himself, verbatim: "i owned both of those end to
  // end". So EE stands (and the "Mine end to end" chip his sent email already
  // earns them still renders, because ROLE_CREDITS outranks both codes), H
  // stands because his column says these are hosted pieces, and the D his
  // column also carried is dropped: end to end subsumes directing, and his
  // ruling was for two chips, not three.
  "’24 MAX: 3 Things We Didn’t Expect": "EE, H",
  "’24 MAX: Beyond Your Job Title": "EE, H",
  "’24 MAX: Project Watercolor Master: Adobe Researcher Sneaks Interview": "D, H",
  "’24 MAX: Project Type Lab: Adobe Researcher Sneaks Interview": "D, H",
  "’24 MAX: Project Generative Physics": "D, H",
  "’24 MAX: In-Office Trivia": "D, H",
  "’24 MAX: Attendee Scavenger Hunt": "D, H",
  "’24 MAX: Sneaks Reactions One Emoji": "D, H",
  "’24 MAX: Photoshop New Feature Demo": "D, H",
  "’24 MAX: Premiere Pro Demo": "D, H",
  "’24 MAX: Adobe x Gatorade Activation": "D, H",
  // ’24 NAB Vegas
  "’24 NAB: Emoji Reaction Interviews": "EE, E, H",
  "’24 NAB: Premiere Pro AI Announcement Reactions": "EE, E, H",
  "’24 NAB: Premiere Enhanced Speech Live Test": "EE, E, H",
  "’24 NAB: Day-in-the-Life Recap": "EE, E, H",
  // ’25 Summit Vegas
  "’25 Summit: Coca-Cola Activation": "D, P, H",
  "’25 Summit: Over & Under AI Enterprise Activity": "D, P, H",
  "’25 Summit: Acrobat Escape Room": "D, P, H",
  "’25 Summit: “Describe Your Job” Interviews": "D, P, H",
  "’25 Summit: Coolest Job @Adobe S1": "D, P, H",
  "’25 Summit: Sneaks Emoji Reactions": "D, P, H",
  "’25 Summit: Hosted Event Recap": "D, P, H",
  "’25 Summit: Ken Jeong Interview": "D, P, H",
  "’25 Summit: Escalator ‘Hot’ Takes": "D, P, H",
  // ’25 MAX LA
  "’25 MAX: Acrobat Booth": "D, P, H",
  "’25 MAX: PDF Spaces is Everywhere": "D, P, H",
  "’25 MAX: James Gunn’s Filmmaking Assignment": "D, P, H",
  "’25 MAX: “Coolest Job” @Adobe | Firefly Feature": "D, P, H",
  "’25 MAX: Mark Rober’s Creator Assignment": "D, P, H",
  "’25 MAX: Jessica Williams’ Creator Assignment": "D, P, H",
  "’25 MAX: Navin’s Coolest Job": "D, P, H",
  "’25 MAX: Sarah Shen’s Coolest Job": "D, P, H",
  "’25 MAX: Project Trace Erase: Adobe Researcher Sneaks Interview": "D, P, H",
  // ’25 MAX London
  "’25 MAX London: Recap": "D, P, H",
  "’25 MAX London: Arches of Inspiration": "D, P, H",
  "’25 MAX London: Fonts Creator Game": "D, P, H",
  "’25 MAX London: Firefly Explainer": "D, P, H",
  // ’25 NAB Vegas
  "’25 NAB: Premiere Pro Releases": "EE",
  "’25 NAB: Generative Extend Demo": "EE",
  "’25 NAB: Event Coverage": "EE",
  // Employee Spotlights: Season 1
  "Dave Werner Employee Spotlight": "D, P",
  "Manasa Hari Employee Spotlight": "D, P",
  "Bowen Wang Employee Spotlight": "D, P",
  // Employee Spotlights: Season 2
  "Amanda Valenzuela Employee Spotlight": "D, P",
  "Gizem Dal Employee Spotlight": "D, P",
  // Employee Spotlights: Season 3
  "Imran Idzqandar Employee Spotlight": "D, P",
  "Russell Preston Brown Employee Spotlight": "D, P",
  "Em Siegel Employee Spotlight": "D, P",
  // ’26 Summit
  "’26 Summit: Sneaks Celebrity Host Interview": "D, P, Directed (no concept)",
  "Brand Intelligence B2B Interview": "D, P",
  "Coolest Job: Tongyu": "D, P",
  "Coolest Job: Eric": "D, P",
  "’26 Summit: Behind the Scenes of Sneaks": "D, P",
  "’26 Summit: Words of Wisdom with Iliza Shlesinger": "D, P",
  "’26 Summit: Anil Chakravarthy Exec Interview": "D, P, (Directed but no concept)",
  // ’26 NAB Vegas
  "’26 NAB: Object Matte (OTG)": "D, P",
  "’26 NAB: Color Mode (OTG)": "D, P",
  "’26 NAB: what’s going on with @AdobeVideo at #NAB2026?": "P", // Oct 11 2026, his words: "NAB 26 title is producer"
  // You Asked We Answered Creative Cloud Series, Nov 4 2026, his words: "I was producer on YAWA credit"
  "’26 YAWA: The Update at Adobe MAX": "P", // Dec 17 2026, his words: "make sure this is inside my portfolio if it isn't"
  "’26 YAWA: Creative Cloud SVG Import": "P",
  "’26 YAWA: Creative Cloud Enhanced Font Browser": "P",
  "’26 YAWA: Photoshop Selection Tools": "P",
  "’26 YAWA: Photoshop Dynamic Text": "P",
  "’26 YAWA: Photoshop Adjustment Layers": "P",
  "’26 YAWA: Lightroom Assisted Culling": "P",
  "’26 YAWA: Lightroom Distraction Removal": "P",
  "’26 YAWA: Lightroom Improved Search": "P",
  "’26 YAWA: Design Smart File Naming": "P",
  "’26 YAWA: Design Align Tools": "P",
  "’26 YAWA: Premiere Pro Effects & Transitions": "P",
  "’26 YAWA: After Effects 3D Depth": "P",
  // ===== FY26 additions (Dec 17 2026) =====
  // P only: the tracker's Producer(s) column (his Dec 9 words for Parsons) is the whole claim.
  // No D, E or H on any of these until he tags them himself.
  // ’26 NAB Vegas
  "’26 NAB: Meet Color Mode": "P",
  "’26 NAB: Color Mode, Your First Look": "P",
  "’26 NAB: Color Mode Release Carousel": "P",
  "’26 NAB: Object Matte Release Carousel": "P",
  // ’26 Summit
  "’26 Summit: Teaser": "P",
  // Employee Spotlights: Season 3
  "Gabi Wickman Employee Spotlight": "P",
  // ’26 MAX Miami
  "’26 MAX: Exec Hot Takes with Stacy Martinet": "P",
  "’26 MAX: Firefly AI Assistant": "P",
  "’26 MAX: Drex Lee’s Firefly Creator Card": "P",
  "’26 MAX: Terry Crews, Courtroom Sketch Artist": "P",
  "’26 MAX: Lilliana Vazquez and Gigi Robinson": "P",
  // The Brief: Season 2
  "The Brief S2: Teaser": "P",
  "The Brief S2: Aaron Mendoza": "P",
  "The Brief S2: Mia Ghogho": "P",
  "The Brief S2: Tati Kapaya": "P",
  "The Brief S2: Samo Frais": "P",
  "The Brief S2 Episode: Aaron Mendoza": "P",
  "The Brief S2 Episode: Mia Ghogho": "P",
  "The Brief S2 Episode: Tati Kapaya": "P",
  "The Brief S2 Episode: Samo Frais": "P",
  // Always-On
  "Adobe Intern Summit 2026: Recap": "P",
  "Adobe Intern Summit 2026: How to Land an Internship": "P",
  "Vicky Vo: From Intern to Adobe Pro": "P",
  "Be You: Gabi Wickman": "P",
  "Adobe x Floss Editions Collection": "P",
  // Adobe × Parsons
  "Adobe × Parsons: #NotGenerated": "P",
  "Adobe × Parsons: The Future of Creativity Is #NotGenerated": "P",
  // Photoshop Archives
  "’26 PS Archives: Russell Brown x Meredith Payne Stotzner": "P",
  "’26 PS Archives: Wires and Cables Removal": "P",
  "’26 PS Archives: This or That": "P",
  "’26 PS Archives: Select Subject": "P",
  "’26 PS Archives Episode: Meredith Payne Stotzner": "P",
  "’26 PS Archives: Rich Tu, Student to Professor": "P",
  "’26 PS Archives: Rich Tu Found His Rhythm": "P",
  "’26 PS Archives: Rich Tu’s PSD Files": "P",
  // Convert to Layers
  "’26 Convert to Layers: Katrina Romulo": "P",
  "’26 Convert to Layers: Making a Splash": "P",
  "’26 Convert to Layers: Matchboxes": "P",
  "’26 Convert to Layers: Made with Light": "P",
  "’26 Convert to Layers Episode: Katrina Romulo": "P",
  // ’25 IBC Amsterdam
  "’25 IBC: Recap": "P, H",
  "’25 IBC: Favorite Premiere Transitions": "P, H",
  "’25 IBC: Premiere Pro Transitions Release": "P, H",
  "’25 IBC: Premiere on Mobile Release": "P, H",
  // Artist Spotlights
  "San Jose Semaphore": "P",
  "Artist Spotlight: Aaron Gonzalez": "P, D",
  "Building Murals: Laura Garcia": "P, D",
  "Cracking the Semaphore Code": "P, D",
  // Always-On
  "Creative Cloud for Students Black Friday Discount": "EE",
  "Firefly Interview Demo": "P, D, H",
  "Intern Day Creative Cloud": "P, D, H",
  // Brand Partnerships
  "Kelley O'Hara x NWSL x Adobe": "P, D",
  "Photoshop x Marvel: Eyes of Wakanda": "P, D",
  "Adobe x NWSL: 2025 Creator Club": "P, D",
  "Adobe x Golden State Warriors: Creative Threads": "P, D",
  // Adobe × NFL
  "NFL x Adobe: Behind the Lens (LCC)": "P, D",
  "NFL x Adobe: Season Opener Kickoff": "P, D",
  // Adobe MAX Product Demos — Aug 10: the rename his tagging doc floated is
  // SUPERSEDED. He ruled the playlist keeps this name, so nothing is renamed.
  "GenStudio for Performance Marketing Demo": "P, D",
  "Exec Thought Leadership: TikTok Your Ad Has Just 10 Seconds to Live": "P, D",
  "Exec Thought Leadership: Global Consumers Prefer Content in Their Own Language": "P, D",
  "Exec Thought Leadership: Humans Now Have a Shorter Attention Span Than a Goldfish": "P, D",
  // ’25 MAX Customer Stories
  "’25 MAX Customer Story: Intuit": "P, D",
  "’25 MAX Customer Story: Wyndham Hotels": "P, D",
  "’25 MAX Customer Story: Red Hat": "P, D", // Dec 11 2026, his words on all three: "I produced and directed these and coached the speakers."
  // Photoshop Archives
  "’26 PS Archives: Russell Brown x Matthew Richmond (Podcast)": "P, D",
  "’26 PS Archives: The Power of Small Tools": "P, D",
  "’26 PS Archives: 1st Satisfying Project": "P, D",
  "’26 PS Archives: Tools Don’t Make Things": "P, D",
  "’26 PS Archives: Tools Don’t Know When Something is Good": "P, D",
  // The 4 hunted cutdowns + the 6 longform episodes (Aug 10 2026). Same "P, D"
  // as every Photoshop Archives row above — his tagging for the series, and for
  // the episodes his own words tonight: "concpeted directed and produced".
  "’26 PS Archives: Why Layers Exist": "P, D",
  "’26 PS Archives: Experiment, Fail, Repeat": "P, D",
  "’26 PS Archives: Renee Robyn’s Top Tools": "P, D",
  "’25 PS Archives: Renee Robyn on Harmonize": "P, D",
  "’25 PS Archives Episode: Renee Robyn": "P, D",
  "’25 PS Archives Episode: The Design Journey": "P, D",
  "’25 PS Archives Episode: John & Thomas Knoll": "P, D",
  "’25 PS Archives Episode: Jeff Schewe": "P, D",
  "’25 PS Archives Episode: Michael Shainblum": "P, D",
  "’25 PS Archives Episode: Joel Grimes": "P, D",
  // Miles Music Media
  "Happy 100th Birthday Miles Davis": "EE",
  "In Walked Bud": "EE",
  "Ornithology": "EE",
  "Donna Lee": "EE",
  "Sonny Rollins Tribute": "EE",
  "Confirmation": "EE",
  "Joy Spring": "EE",
  "Take the A Train": "EE",
  "Solar": "EE",
  "Contrafacts": "EE",
  "Miles Davis Might Be a Thief (Four)": "EE",
  "What's the Difference Between the": "EE",
  "Now Watch Again What Color Was": "EE",
  "Ornithology Was Written by a Trumpet": "EE",
  "Guess Who I've Been Listening": "EE",
  "Miles Davis Might Be a Thief": "EE",
  "Have You Ever Just Binged Research": "EE",
  "You Either Love the Tune or": "EE",
  "Sonny Rollins to Pay Tribute Rest": "EE",
  "Bruh First Time Playing a Transcription": "EE",
  "Ear Training Is the Most Underrated": "EE",
  "Happy Jazz History Month More to": "EE",
  "Back in New York I Had": "EE",
  "Confirmation Is a Beast but Hopefully": "EE",
  // Miles.Spearman
  "Behind the Product": "P, D",
  // Sep 22 2026 adds. College Tour = his "hosted and creative" (D, H). The MAX
  // Day in the Life is him on camera start to finish, so H only; no other code
  // claimed until he tags it.
  "The College Tour: University of Cincinnati": "H", // Oct 11 2026, his correction: "just the host" (was D, H)
  "’25 MAX: Day in the Life of Miles Spearman": "H",
  // Miles on YouTube — Aug 10 2026, his own words: "did everything it's the
  // same as the jazz — they join cut by me". Same code as the jazz library
  // above, so the 12 YouTube videos now read the same way the reels do.
  "Trying Out My First Marching Band Meme": "EE",
  "Play THIS if You Want to Sound Good in Jazz": "EE",
  "Play THIS Lick if You Want to Sound Good in Jazz": "EE",
  "POV: Your Trumpet Lips Are Feeling Good": "EE",
  "Day 12 of Testing My High Range on Trumpet": "EE",
  "Play THIS if You Sound Good in Jazz Pt 3": "EE",
  "How to SOLO Over Autumn Leaves | Full Jazz Improvisation Lesson": "EE",
  "Day 7 of Testing My High Range on Trumpet": "EE",
  "How to Solo Over “Take the A-Train” | Full Jazz Improvisation Lesson": "EE",
  "Funkytown / I Got You (Lucky Chops)": "EE",
  "There Will Never Be Another You": "EE",
  "Play This Jazz Lick in Your Next Solo": "EE",
};

const TAG_CODES = ["E", "EE", "H", "D", "P"];
const TAG_CHIP = { E: "Cut myself", EE: "Mine end to end", H: "Hosted", D: "Directed", P: "Produced" };
const _tagParts = (r) => (REEL_TAGS[r.title] || "").split(",").map(s => s.trim()).filter(Boolean);
const tagsOf = (r) => _tagParts(r).filter(p => TAG_CODES.includes(p));
// Anything in his column that isn't one of the five codes is a note he wrote.
const tagNoConcept = (r) => _tagParts(r).some(p => !TAG_CODES.includes(p) && /no concept/i.test(p));
// Did he cut this one? Either the sent email names it, or his column says so.
const cutByMeReel = (r) => !!creditOf(r) || tagsOf(r).some(c => c === "E" || c === "EE");
// The chips a reel earns, in his own code order. The edit credit is ONE chip,
// never two: EE subsumes E, and a verified ROLE_CREDITS entry (his sent email)
// outranks both, so the Hansen wording always wins where the two overlap.
const roleChipsOf = (r) => {
  const t = tagsOf(r);
  const edit = creditOf(r) || (t.includes("EE") ? TAG_CHIP.EE : t.includes("E") ? TAG_CHIP.E : "");
  const rest = ["H", "D", "P"].filter(c => t.includes(c)).map(c => TAG_CHIP[c]);
  return edit ? [edit, ...rest] : rest;
};
// The MAX split, verbatim from the same email (only "During" recapitalized at
// the head of the sentence). Case text on the MAX event playlists' headers.
const MAX_SPLIT = "During the event itself we're at 12 to 15 deliverables in four days, so the hero sizzles go to our agency and I concept, host and direct those. The pre-show and post-show content is mine end to end.";
// The split is TWO sentences and the second one — "The pre-show and post-show
// content is mine end to end" — is the sharpest line in it. Rendered as one
// block it sits in the tail position, which is exactly where NN/G's one-idea
// finding says a second idea gets skipped. So it renders as two paragraphs
// everywhere, DERIVED from the single string rather than retyped, because his
// wording must exist in this file exactly once. `MAX_SPLIT` itself is
// byte-unchanged and still works anywhere it is used whole.
// Safe split: the string carries no decimals and no abbreviations (checked).
const MAX_SPLIT_PARAS = MAX_SPLIT.split(/(?<=\.)\s+/);
// Aug 10 panel review: printed on all three MAX playlists it landed verbatim
// three times on one page and read as boilerplate by the third. It says one
// true thing about how a MAX run splits, so it is said ONCE — on '25 MAX LA,
// where the case text already absorbs it (the absorb branch below wins, so it
// still never renders twice on that playlist).
const MAX_SPLIT_PLAYLISTS = ["’25 MAX LA"];
// ===== MILES'S MAX GOAL CLAUSE (Aug 11 2026) =====
// His pick, in chat at ~3:21 AM: "max clause 1" — option 1 of the two
// byte-exact options in research/HOMEWORK-2026-08-10.md §B, carried into
// research/DECISION-BATCH-2026-08-11.md Q5. Copied character for character
// from that doc; nothing here is reworded, and no existing MAX word moved.
// The homework's stated mechanism is that a goal clause PREPENDS the case text
// as its opening line, so it becomes a new leading paragraph and the case text
// that follows is untouched. With this, all three case texts open on the goal
// (NWSL and Escape Room already did), which was tyler-lens's 3/3 note.
const MAX_GOAL_CLAUSE = "The goal: carry MAX's launches past the venue by putting them in creators' voices.";
// The MAX case, wherever it renders. There are TWO render sites in this file —
// the player's album header (MAX_SPLIT_PLAYLISTS branch) and the playlist
// section header on the role pages — and the clause has to open BOTH, so both
// read this one array instead of MAX_SPLIT_PARAS directly. CASE_TEXTS below
// spreads it too, so the clause exists in exactly one place.
const MAX_CASE_PARAS = [MAX_GOAL_CLAUSE, ...MAX_SPLIT_PARAS];
// External production partners per playlist — Miles's locked map (Jul 4),
// Audrey pattern: share the agency. Only Miles-confirmed credits appear.
// Brand roster surfaced on the timeline node (recruiter-legible names, one quiet line — not a badge grid).
const EVENT_BRANDS = {
  "Brand Partnerships": "Adobe × NWSL · Marvel · Golden State Warriors · Photoshop",
  "Adobe × NFL": "Official Creativity Partner",
  "Adobe MAX Product Demos": "Adobe GenStudio · Exec Thought Leadership",
  "’25 MAX Customer Stories": "Adobe × Intuit · Red Hat · Wyndham Hotels & Resorts",
};
const EVENT_PARTNERS = {
  "’24 MAX Miami": "T13",
  "’25 Summit Vegas": "T13",
  "’25 MAX London": "Workhouse",
  "’25 MAX LA": "Addison Interactive",
};
// ===== PLAYLIST CREDITS (Aug 9 2026) — every line copied out of
// `~/Downloads/Claude/workfront-ingest/PARTNER-MAP.md`, header "LOCKED by Miles
// Jul 4, 2026". Tyler grammar: "Role: Name", one credit per line.
// Three hard rules, in force forever:
//   1. A name whose ROLE the map does not record gets NO invented title and is
//      not published. (Emily Skaer and Genevieve Rico were held out on that
//      rule until Miles supplied their exact roles on Aug 9; they now live in
//      REEL_CREDITS below, attached to the one reel the map records them on.)
//   2. The map's "NEVER credit" row is absolute: those two agencies are never
//      published here, on any playlist, for any reason.
//   3. The individual Miles struck from the Employee Spotlights credit does not
//      come back. Read the map before adding any name to this object.
// Unruled names in the raw records (Gen Liu on Semaphore, Eli James on Creator
// Club) wait on Miles; they are not here.
const EVENT_CREDITS = {
  "’24 MAX Miami": ["Agency: T13"],
  "’25 Summit Vegas": ["Agency: T13"],
  "’25 MAX London": ["Agency: Workhouse"],
  "’25 MAX LA": ["Agency: Addison Interactive"],
  "’26 Summit": ["Agency: Addison Interactive"],
  // Nov 8 2026, his words: "add skycar". Skycar Creative is the uploader of every YAWA FINAL on Frame.io;
  // it has no PARTNER-MAP row yet (Mac-only file), so this line and OPEN-ITEMS 43 are the record of his call.
  "You Asked We Answered Creative Cloud Series": ["Agency: Skycar Creative"],
  // Aug 11 2026 — Miles answering Q6a of the decision batch, his words verbatim:
  // "T13 shot and edited". T13 is already a locked PARTNER-MAP name (it credits
  // the '24 MAX Miami and '25 Summit Vegas playlists above), so no new name
  // enters the site here; only the role changes, because on the Archives they
  // did camera and post rather than the whole production. Set in the same
  // "Role: Name" grammar every other credit line uses. His exact phrasing was a
  // sentence, so the ROLE is written the way the site writes roles and the words
  // are his ("shot and edited" -> "Shot & Edited"); flagged for his glance.
  "Photoshop Archives": ["Shot & Edited: T13"],
  // Dec 17 2026 FY26 additions: Addison Interactive is already a locked name on this site ('25 MAX LA, '26 Summit).
  // The tracker's External Production Partners column lists it on all five '26 MAX rows and on the Parsons rows.
  "’26 MAX Miami": ["Agency: Addison Interactive"],
  "Adobe × Parsons": ["Agency: Addison Interactive"],
  // The map's "Be You (series)" row — the site's public name for it is
  // Employee Spotlights (the codename stays private, Miles Jul 4).
  "Employee Spotlights: Season 1": ["Editor: Tim Forster", "Graphic Designer: Didima Arrieta Martinez"],
  "Employee Spotlights: Season 2": ["Editor: Tim Forster", "Graphic Designer: Didima Arrieta Martinez"],
  "Employee Spotlights: Season 3": ["Editor: Tim Forster", "Graphic Designer: Didima Arrieta Martinez"],
};

// ===== PER-REEL CREDITS (Aug 9 2026) =====
// Some crew worked one reel, not a whole playlist. Those credits are keyed by
// IG shortcode, exactly like ROLE_CREDITS, and render inside the expanded row
// rather than in the playlist header — a playlist-level block would have put
// this crew's names over the Marvel and Golden State Warriors reels, which are
// other people's work. Nothing here is inferred: PARTNER-MAP records Emily
// Skaer and Genevieve Rico against the Kelley O'Hara piece specifically, so
// they attach to that reel and to nothing else. The Creator Club reel is a
// SEPARATE row in the records (agency T13, plus one individual Miles has never
// ruled on), so it carries no crew line until he does.
const REEL_CREDITS = {
  // Kelley O'Hara x NWSL x Adobe (the map's "Career Reinvention" row —
  // codename private, public title used here)
  "DRLSGTLgiZS": ["Graphic Designer & 3D Motion: Emily Skaer", "Camera Operator: Genevieve Rico"],
};
const reelCreditsOf = (r) => REEL_CREDITS[shortcodeOf(r)] || [];

// ===== ROLE MATRIX (Aug 9 2026, Miles's design) =====
// His words: "Concept/Script, Produced, Directed, Edited. Then highlight the
// tabs that I did or didn't that way they don't have to read every
// description." All four ALWAYS render — the dimmed ones do the credibility
// work, because a portfolio that only ever claims is a portfolio nobody
// believes. Every cell is DERIVED from data that already exists:
// Tabs run in pipeline order, Edited closing.
//   Concept/Script  the playlist's role line names concept, script, or creative
//                   direction (creative direction is both a concept and a
//                   directing credit, so it lights two cells)
//   Produced        the role line names producing
//   Directed        the role line names directing
//   Hosted          the role line names hosting or being on camera
//   Edited          reel-level ROLE_CREDITS exist inside this playlist (his own
//                   email naming the cuts as his), or it is his 1-person work
// A playlist whose line supports none of them stays ALL dimmed rather than
// guessed. Nothing here reads a description, a caption, or a hunch. Note that
// the off-the-clock playlists do NOT light Hosted: his line never claims it,
// and the performing speaks for itself inside the videos.
const ROLE_TABS = ["Concept/Script", "Produced", "Directed", "Hosted", "Edited"];
// Aug 10 2026, Miles: "let's add colors to each of the 5 tabs". One hue per
// role, the same hue everywhere the matrix renders. Mint (#1ED760) is NOT in
// this list on purpose — mint means playing, or press this, and it means one
// thing at a time. Gold and pink are already in the site's accent history.
// Only the LIT chip takes its hue: the dimmed chip keeps the gray treatment,
// because the dimmed state is the honesty signal and colour would flatter it.
// Measured on the near-black bed (#0A0A0A under the chip's own 8% tint), every
// hue clears 4.5:1 as chip text — 5.8:1 at worst (purple), 7.5:1 (blue),
// 7.0:1 (coral), 6.7:1 (pink), gold higher still. Each hex is a one-word swap.
const ROLE_TAB_COLORS = {
  "Concept/Script": C.gold, // #F5C518
  "Produced": "#4EA8DE",
  "Directed": "#FF6A38",
  "Hosted": "#E667C0",
  "Edited": "#9B7BFF",
};
// Chip alphas as hex suffixes: 14 = 8% fill, 66 = 40% border.
const tabFill = (hue) => `${hue}14`;
const tabEdge = (hue) => `${hue}66`;
// ===== PLAYLIST-LEVEL MATRIX OVERRIDES (Aug 10 2026) =====
// Where Miles corrects a derived cell in his own words, his word wins over the
// regex. His words: "i did not edit for MAX LA 25". The '25 MAX LA header was
// lighting Edited off the one reel in that playlist carrying a "Mine end to
// end" ROLE_CREDITS entry (his Aug-1 email). That entry STAYS — the reel's own
// row chip is his sent-email fact, and the Cut by Me mirror still holds it —
// but the playlist-level claim is his to correct, and he says no.
// Keys are ROLE_TABS names; false dims a cell, true lights one. This map is the
// cheap correction path for every future retag: one line, one word.
// Scoped to the real playlist header on purpose: the Cut by Me mirror passes
// forceEdited, and dimming Edited on the page that exists BECAUSE he cut those
// reels would have the site contradict itself.
const MATRIX_OVERRIDES = {
  "’25 MAX LA": { "Edited": false },
  // Nov 1 2026: his line for this playlist says "edited", but the regex only reads an
  // edit credit from tags, so his word lights the cell. No tag added (no chip, no Cut by Me).
  "’26 Adobe For All": { "Edited": true },
};
// A playlist cell lights if the role LINE says so, or if any reel inside it
// carries the matching tag from Miles's pass (Aug 10) — union, never override,
// so nothing that was already true can be turned off by the new data. Only
// MATRIX_OVERRIDES, which is his own correction, can dim a cell.
const roleTabsFor = (ev, forceEdited = false) => {
  const line = EVENT_ROLES[ev.event] || "";
  const anyTag = (c) => ev.reels.some(x => tagsOf(x).includes(c));
  const derived = [
    /concept|script|creative(ly)? direct/i.test(line) || ev.reels.some(x => tagsOf(x).includes("D") && !tagNoConcept(x)),
    /produc/i.test(line) || anyTag("P"),
    /direct/i.test(line) || anyTag("D"),
    /host|on-camera/i.test(line) || anyTag("H"),
    forceEdited || /1-Person Production/i.test(line) || ev.reels.some(x => cutByMeReel(x)),
  ];
  const fix = forceEdited ? null : MATRIX_OVERRIDES[ev.event];
  return fix ? derived.map((on, n) => (ROLE_TABS[n] in fix ? fix[ROLE_TABS[n]] : on)) : derived;
};

// ===== CASE TEXT (Aug 9 2026) — MILES'S FINAL WORDS, signed off =====
// He read every draft at the push gate, rewrote all three himself, then sent one
// more revision pass. This is that last pass, verbatim, and it supersedes
// everything before it. No DRAFT tag: these are his.
// Nothing here is edited. The two mechanical fixes an earlier pass needed both
// went away when he rewrote: he now names the Summit floor himself, and his new
// wording never names the internal team, which his own rule bars from case
// text, credits, role lines and work descriptions (COPY-PRINCIPLES rule 9; the
// About paragraph is the one permanent exemption).
// On '25 MAX LA the case text still LEADS with his split sentence, by reference
// rather than retyped, so that sentence never renders twice on the page.
const CASE_TEXTS = {
  // Aug 10, Miles's revision: the how-to clause at the end of paragraph 1 gave
  // way to the goal of the campaign, and the companion piece is now described by
  // what it followed rather than what it taught. His words, assembled in his
  // order. Paragraph 2 is his signed text from Aug 9, untouched.
  // RE-SPLIT Aug 10 per research/DESCRIPTION-FORMATTING-SPEC-2026-08-10.md §D1.
  // Words, spelling and sentence ORDER are byte-identical to the two-paragraph
  // version above it — only the break positions moved. The rule is one IDEA per
  // paragraph (NN/G), which lands one break short of his strict
  // sentence-per-paragraph instinct here: sentences 1 and 2 are a setup pair and
  // "The goal:" has no referent without the sentence before it, so they ride
  // together. His credit opens paragraph 3 and the metric is paragraph 4 alone,
  // which is what puts both in the position a scanner actually reads.
  // TO TAKE HIS STRICT VERSION: split paragraph 1 at "The goal:" → 5 paragraphs.
  "Brand Partnerships": [
    "The 2025 NWSL Creator Club was a partnership between Adobe and the NWSL. The goal: get fans creating with Adobe Express by making team pride the on-ramp.",
    "USWNT star Kelley O'Hara carried it on camera, and a companion piece followed her from the pitch to producing.",
    "My part ran from the pitch to the concept to directing the talent, working with O'Hara and her team alongside a freelance crew.",
    "The Creator Club video reached 2.7M plays on @adobe.",
  ],
  // Aug 10, three paragraphs now: a new opener he wrote naming the problem the
  // format solved, his signed Aug-9 body unchanged in the middle, and a closer
  // he revised to name where the franchise actually travelled. The only touch
  // on his closer is one word: his raw line read "Summit's after", set here as
  // "the Summits after" so the possessive does not read as a typo on the page.
  // RE-SPLIT Aug 10 per the same spec, §D2. Words byte-identical, breaks only.
  // The one merge: the last two sentences are the result pair — the number, then
  // what the number led to — so they ride together. The metric still OPENS that
  // paragraph, which is the requirement. This is also the one case text where
  // the metric is not the final sentence: his franchise line closes it, and that
  // is his ordering, so it stays. The merge is what makes his closer read as one
  // deliberate result beat instead of a stray addendum.
  // TO TAKE HIS STRICT VERSION: split paragraph 4 after "@adobeacrobat."
  // Dec 11 2026: Miles's own three lines (master list C-56), verbatim, replace the Aug block.
  "’25 Summit Vegas": [
    "One-off influencer posts don't scale, so I concepted a repeatable hosted sizzle format for Adobe's flagship events.",
    "Summit 2025 was a hosted run: I pitched the concepts, wrote the scripts, and hosted on camera.",
    "Created 9 posts over a 3 day event, published between March 20 and April 2, including a Ken Jeong interview and the Acrobat Escape Room at 2.6M plays.",
  ],
  // RE-SPLIT Aug 10 per the same spec, §D3 — and this one is his strict instinct
  // EXACTLY: five ideas, five paragraphs, no merge. Where his rule was right the
  // spec agrees with him. The split sentence spreads via MAX_SPLIT_PARAS so his
  // "mine end to end" line stops being the tail of a 38-word block.
  // Aug 11 2026: MAX_CASE_PARAS replaces MAX_SPLIT_PARAS here, which prepends
  // his goal clause as the opening paragraph (Change 2, his pick "max clause 1").
  // Everything after it is byte-unchanged.
  "’25 MAX LA": [
    ...MAX_CASE_PARAS,
    "MAX 2025 was hosted in LA and we ran a creator assignment series with James Gunn, Mark Rober and Jessica Williams: ten-minute slots, no second takes, every talking track written by me and approved before the talent walked in.",
    "I wrote those tracks with strategy and directed the talent on camera, with Addison Interactive on production.",
    "The Rober reel reached 2.2M plays on @adobe.",
  ],
};
// (The role-page summary map that used to sit here now lives right after
// `capabilities`, because it is filled from Miles's own What I Do card bodies.)
// The "artist" on a playlist = the brands it published to, derived from each reel's handle
const handlesOf = (ev) => [...new Set(ev.reels.map(r => handleTag(r)))].join(", ");
// Where a whole project was posted, when its rows can't say it themselves. Nov 27 2026, Miles: "also YAWA is
// posted on @AdobeCreativeCloud Instagram and Tiktok". The rows link the TikTok posts; the Instagram links are owed.
const EVENT_POSTED = { "You Asked We Answered Creative Cloud Series": "@adobecreativecloud Instagram and TikTok" };

// Transport icons
const IcPlay = ({ s = 14, c = C.bg }) => <svg width={s} height={s} viewBox="0 0 16 16" style={{ fill: c }} aria-hidden="true"><path d="M4 1.5l10.5 6.5L4 14.5z" /></svg>;
const IcVol = ({ s = 16, c = C.gray, muted = false }) => (
  <svg width={s} height={s} viewBox="0 0 16 16" style={{ fill: c }} aria-hidden="true">
    <path d="M2 6h2.5L8 3v10L4.5 10H2z" />
    {muted
      ? <path d="M10.2 5.8l4 4M14.2 5.8l-4 4" style={{ stroke: c }} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      : <path d="M10.5 5.5a3.5 3.5 0 010 5M12 3.5a6 6 0 010 9" style={{ stroke: c }} strokeWidth="1.4" fill="none" strokeLinecap="round" />}
  </svg>
);

// ===== DATA =====

const portfolio = [
  {
    event: "Side Projects",
    reels: [
      { title: "@UofCincy Social", sub: "@uofcincy · 621 likes · Jul 7, 2022", plays: "5.5K", role: "Host, Editor", mp4: "~/Downloads/Claude/miles-portfolio-reels/2022/UC/UC_7.7.22.mp4", postUrl: "https://www.instagram.com/p/CfuYwU7J0Zv/" },
      { title: "TacoBell x Upworthy Feature", sub: "@upworthy · 6.6K likes · Dec 4, 2024", plays: "425.9K", role: "Host", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/Upworthy/Upworthy_12.4.24.mp4", postUrl: "https://www.instagram.com/p/DDKtoQgSz8q/" },
    ],
  },

  {
    event: "’24 IBC Amsterdam",
    reels: [
      { title: "’24 IBC: Premiere Pro AI: Emoji Reactions", sub: "@adobevideo · 2K likes · Sep 17, 2024", plays: "1.5M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/IBC-2024/Emoji-Reactions-to-Premiere-Pro-AI-Features_9.17.24.mp4", postUrl: "https://www.instagram.com/p/DAB_Fb0BUWZ/" },
      { title: "’24 IBC: Premiere Pro Release (Customer Interviews)", sub: "@adobevideo · 724 likes · Sep 17, 2024", plays: "570.2K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/IBC-2024/Premiere-Pro-Real-Life-Features_9.17.24.mp4", postUrl: "https://www.instagram.com/p/DACI4I7O8GK/" },
      { title: "’24 IBC: Event Recap", sub: "@adobevideo · 843 likes · Sep 18, 2024", plays: "684.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/IBC-2024/IBC-Event-Coverage-Recap_9.18.24.mp4", postUrl: "https://www.instagram.com/p/DAEf4XeN5HT/" },
    ],
  },
  {
    event: "’24 MAX Miami",
    reels: [
      { title: "’24 MAX: Project Watercolor Master: Adobe Researcher Sneaks Interview", sub: "@adobe · 1.8K likes · Oct 9, 2024", plays: "1M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Watercolor-Master-Sneaks-Interview_10.9.24.mp4", postUrl: "https://www.instagram.com/p/DA6zD2MA7Jh/" },
      { title: "’24 MAX: Project Type Lab: Adobe Researcher Sneaks Interview", sub: "@adobe · 415 likes · Oct 10, 2024", plays: "111.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Project-Type-Lab-Sneaks-Interview_10.10.24.mp4", postUrl: "https://www.instagram.com/p/DA9EA1Mh0uv/" },
      { title: "’24 MAX: Project Generative Physics", sub: "@adobe · 381 likes · Oct 11, 2024", plays: "51.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Animations-Presets-Sneaks-Interview_10.11.24.mp4", postUrl: "https://www.instagram.com/p/DA_f8ShPIDZ/" },
      { title: "’24 MAX: In-Office Trivia", sub: "@adobe · 917 likes · Oct 11, 2024", plays: "143K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/In-Office-Event-Trivia_10.11.24.mp4", postUrl: "https://www.instagram.com/p/DA_xlkkJYTb/" },
      { title: "’24 MAX: Attendee Scavenger Hunt", sub: "@adobe · 897 likes · Oct 15, 2024", plays: "183.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Grabbing-the-Vibe-of-Adobe-MAX-Day-1_10.15.24.mp4", postUrl: "https://www.instagram.com/p/DBKMzc2v1M5/" },
      { title: "’24 MAX: 3 Things We Didn’t Expect", sub: "@adobecreativecloud · 586 likes · Oct 17, 2024", plays: "57.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Interactive-Event-Activation-Coverage_10.17.24.mp4", postUrl: "https://www.instagram.com/p/DBOzrP1IsyY/" },
      { title: "’24 MAX: Sneaks Reactions One Emoji", sub: "@adobe · 683 likes · Oct 17, 2024", plays: "47.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Reaction-to-SNEAKS-in-One-Emoji_10.17.24.mp4", postUrl: "https://www.instagram.com/p/DBPd7jKvT9p/" },
      { title: "’24 MAX: Beyond Your Job Title", sub: "@adobecreativecloud · 446 likes · Oct 18, 2024", plays: "41.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Defining-a-Creative-Video-Interview-Collage_10.18.24.mp4", postUrl: "https://www.instagram.com/p/DBSAnTctwG3/" },
      { title: "’24 MAX: Photoshop New Feature Demo", sub: "@photoshop · 1.1K likes · Nov 4, 2024", plays: "82.6K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Photoshop-Interview-Demo_11.4.24.mp4", postUrl: "https://www.instagram.com/p/DB9foJNJh8L/" },
      { title: "’24 MAX: Premiere Pro Demo", sub: "@adobevideo · 335 likes · Nov 13, 2024", plays: "233.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/MAX-Miami-2024/Premiere-Pro-Interview-Demo_11.13.24.mp4", postUrl: "https://www.instagram.com/p/DCUlhpMAWvB/" },
      { title: "’24 MAX: Adobe x Gatorade Activation", sub: "@adobe · 544 likes · Jan 8, 2025", plays: "52.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-Miami-2024/Gatorade-Activation-Partnership-Video_1.8.25.mp4", postUrl: "https://www.instagram.com/p/DElERFPtRwq/" },
    ],
  },
  {
    event: "’24 NAB Vegas",
    reels: [
      { title: "’24 NAB: Emoji Reaction Interviews", sub: "@adobevideo · 1.9K likes · Apr 16, 2024", plays: "350.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/NAB-2024/NAB-Emoji-Reaction-Interviews_4.16.24.mp4", postUrl: "https://www.instagram.com/p/C51y-zEKwAr/" },
      { title: "’24 NAB: Premiere Pro AI Announcement Reactions", sub: "@adobevideo · 4.7K likes · Apr 18, 2024", plays: "1.4M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/NAB-2024/NAB-Premiere-Pro-AI-Feature-Interviews_4.18.24.mp4", postUrl: "https://www.instagram.com/p/C56vDmUBrJI/" },
      { title: "’24 NAB: Premiere Enhanced Speech Live Test", sub: "@adobevideo · 163 likes · Apr 22, 2024", plays: "12.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/NAB-2024/NAB-Audio-Enhancements-Real-Time-Testing_4.22.24.mp4", postUrl: "https://www.instagram.com/p/C6E43DDsUfP/" },
      { title: "’24 NAB: Day-in-the-Life Recap", sub: "@adobevideo · 160 likes · Apr 23, 2024", plays: "11.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/NAB-2024/NAB-Day-in-the-Life-Event-Recap_4.23.24.mp4", postUrl: "https://www.instagram.com/p/C6HqT-KLF9R/" },
    ],
  },

  {
    event: "’25 Summit Vegas",
    reels: [
      { title: "’25 Summit: Coca-Cola Activation", sub: "@adobe · 1.5K likes · Mar 20, 2025", plays: "350.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Coca-Cola-Activation-Interview_3.20.25.mp4", postUrl: "https://www.instagram.com/p/DHZsBK7qAht/" },
      { title: "’25 Summit: Over & Under AI Enterprise Activity", sub: "@adobe · 1.4K likes · Mar 20, 2025", plays: "711.8K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Over-Under-AI-Enterprise-Activity_3.20.25.mp4", postUrl: "https://www.instagram.com/p/DHbh4advyRR/" },
      { title: "’25 Summit: Acrobat Escape Room", sub: "@adobeacrobat · 7K likes · Mar 20, 2025", plays: "2.6M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Adobe-Acrobat-Escape-Room-Activity_3.20.25.mp4", postUrl: "https://www.instagram.com/p/DHb0O45vPtj/" },
      { title: "’25 Summit: “Describe Your Job” Interviews", sub: "@adobe · 318 likes · Mar 21, 2025", plays: "72.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Describe-Your-Job-Interview_3.21.25.mp4", postUrl: "https://www.instagram.com/p/DHef1x_M1uJ/" },
      { title: "’25 Summit: Coolest Job @Adobe S1", sub: "@adobelife · 684 likes · Mar 25, 2025", plays: "28.8K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Talent-Marketing-Best-Job_3.25.25.mp4", postUrl: "https://www.instagram.com/p/DHor6j0vyYS/" },
      { title: "’25 Summit: Sneaks Emoji Reactions", sub: "@adobe · 291 likes · Mar 26, 2025", plays: "23.2K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Adobe-Summit-Reactions-Recap_3.26.25.mp4", postUrl: "https://www.instagram.com/p/DHq_NIfo-wC/" },
      { title: "’25 Summit: Hosted Event Recap", sub: "@adobe · 417 likes · Mar 28, 2025", plays: "72K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Adobe-Summit-Event-Recap_3.28.25.mp4", postUrl: "https://www.instagram.com/p/DHwsrpri58C/" },
      { title: "’25 Summit: Ken Jeong Interview", sub: "@adobe · 249 likes · Mar 31, 2025", plays: "66K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Celebrity-Interview-Game_3.31.25.mp4", postUrl: "https://www.instagram.com/p/DH4N4rztmXU/" },
      { title: "’25 Summit: Escalator ‘Hot’ Takes", sub: "@adobe · 245 likes · Apr 2, 2025", plays: "51K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/Adobe-Summit-2025/Summit-Hot-Takes_4.2.25.mp4", postUrl: "https://www.instagram.com/p/DH9hfTmBvr-/" },
      // Dec 11 2026, Miles (right after sending this post): "ADD THIS TO MY PORTFOLIO". Adobe's LinkedIn post of Mar 13, 2025.
      // His role on file: he is the one on the bike, nothing else, so the line says only that and the row carries no role tag.
      // Watch-only (no video file on his Mac). Last in the strip so the section still opens on a video that plays here.
      { title: "’25 Summit: Road to Summit", sub: "LinkedIn · 210 reactions · Mar 13, 2025", plays: "", role: "On camera", thumb: "/thumbs/2025/Adobe-Summit-2025/Road-to-Summit_3.13.25.jpg", postUrl: "https://www.linkedin.com/posts/adobe_adobesummit-activity-7305981246034063361-Yn06" },
    ],
  },
  {
    event: "’25 MAX LA",
    reels: [
      // Sep 22 2026, Miles: "the Day in The Life of Miles Spearman link". Plays
      // pulled Sep 28 2026 via Apify for the Also brief (30,803); filled Oct 11 on his yes.
      { title: "’25 MAX: Day in the Life of Miles Spearman", sub: "@adobecreativecloud · 202 likes · Oct 7, 2025", plays: "30.8K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Miles-Day-in-the-Life_10.7.25.mp4", postUrl: "https://www.instagram.com/reel/DPg1sHMiY0x/" },
      { title: "’25 MAX: Acrobat Booth", sub: "@adobeacrobat · 1.3K likes · Oct 31, 2025", plays: "1.6M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Acrobat-Booth_10.31.25.mp4", postUrl: "https://www.instagram.com/p/DQe3K4Zjpv9/" },
      { title: "’25 MAX: PDF Spaces is Everywhere", sub: "@adobeacrobat · 257 likes · Nov 7, 2025", plays: "30.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Acrobat_11.7.25.mp4", postUrl: "https://www.instagram.com/p/DQxFwiPDDxp/" },
      { title: "’25 MAX: James Gunn’s Filmmaking Assignment", sub: "@adobe · 4.8K likes · Nov 13, 2025", plays: "705.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/James-Gunn_11.13.25.mp4", postUrl: "https://www.instagram.com/p/DRAp2luAU89/" },
      { title: "’25 MAX: “Coolest Job” @Adobe | Firefly Feature", sub: "@adobelife · 30.5K likes · Nov 14, 2025", plays: "747.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Coolest-Job_11.14.25.mp4", postUrl: "https://www.instagram.com/p/DRC8V6JAkO1/" },
      { title: "’25 MAX: Mark Rober’s Creator Assignment", sub: "@adobe · 11.3K likes · Nov 19, 2025", plays: "2.2M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Mark-Rober_11.19.25.mp4", postUrl: "https://www.instagram.com/p/DRN6VRIjVhq/" },
      { title: "’25 MAX: Jessica Williams’ Creator Assignment", sub: "@adobe · 6.8K likes · Nov 20, 2025", plays: "264.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Jessica-Williams_11.20.25.mp4", postUrl: "https://www.instagram.com/p/DRQdSOoDjDv/" },
      // Oct 1 2026, Miles: "i donb't see the Adobe Sneaks video that got like several millions views under MAX 25".
      // Apify pull Oct 1 (2,829,771 plays). His credit (Oct 1): Concept · Directed · Produced · Hosted.
      { title: "’25 MAX: Project Trace Erase: Adobe Researcher Sneaks Interview", sub: "@adobelife · 45.6K likes · Nov 20, 2025", plays: "2.8M", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Trace-Erase-Sneaks_11.20.25.mp4", postUrl: "https://www.instagram.com/p/DRSgqgKjBaq/" },
      { title: "’25 MAX: Navin’s Coolest Job", sub: "@adobe · 201 likes · Feb 13, 2026", plays: "85.9K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/MAX-2025-LA/Navin_2.13.26.mp4", postUrl: "https://www.instagram.com/p/DUtyVGskjGb/" },
      { title: "’25 MAX: Sarah Shen’s Coolest Job", sub: "@adobe · 198 likes · Feb 20, 2026", plays: "35.7K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/MAX-2025-LA/Firefly-Coolest-Job-Deep-Dives-Sarah_2.20.26.mp4", postUrl: "https://www.instagram.com/p/DU9ZnA-D_Xu/" },
    ],
  },
  {
    event: "’25 MAX London",
    reels: [
      { title: "’25 MAX London: Recap", sub: "@adobe · 690 likes · Apr 26, 2025", plays: "58.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-London-2025/MAX-London-Event-Recap_4.26.25.mp4", postUrl: "https://www.instagram.com/p/DI7IQhWM2L3/" },
      { title: "’25 MAX London: Arches of Inspiration", sub: "@adobe · 188 likes · Apr 28, 2025", plays: "18.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-London-2025/Castle-Illustrator-Game_4.28.25.mp4", postUrl: "https://www.instagram.com/p/DJAQvZFp_Tl/" },
      { title: "’25 MAX London: Fonts Creator Game", sub: "@adobe · 1.4K likes · Apr 28, 2025", plays: "425K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-London-2025/Fonts-Creator-Game_4.28.25.mp4", postUrl: "https://www.instagram.com/p/DJAQxdstxfx/" },
      { title: "’25 MAX London: Firefly Explainer", sub: "@adobefirefly · 278 likes · Apr 29, 2025", plays: "24K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-London-2025/Firefly-Informational_4.29.25.mp4", postUrl: "https://www.instagram.com/p/DJC2KUPPwh3/" },
    ],
  },
  {
    event: "’25 NAB Vegas",
    reels: [
      { title: "’25 NAB: Premiere Pro Releases", sub: "@adobevideo · 951 likes · Apr 16, 2025", plays: "839.7K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/NAB-2025/Premiere-Pro-Releases-2025-Interviews_4.16.25.mp4", postUrl: "https://www.instagram.com/p/DIhgGMSs2jJ/" },
      { title: "’25 NAB: Generative Extend Demo", sub: "@adobevideo · 289 likes · Apr 17, 2025", plays: "84.5K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/NAB-2025/Generative-Extend-Activity_4.17.25.mp4", postUrl: "https://www.instagram.com/p/DIjjpFOMwm2/" },
      { title: "’25 NAB: Event Coverage", sub: "@adobevideo · 155 likes · Apr 17, 2025", plays: "39.2K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/NAB-2025/NAB-General-Event-Coverage-Interviews_4.17.25.mp4", postUrl: "https://www.instagram.com/p/DIkB_V8STy1/" },
    ],
  },
  {
    event: "Employee Spotlights: Season 1",
    reels: [
      { title: "Dave Werner Employee Spotlight", sub: "@adobelife · 26K likes · Aug 18, 2025", plays: "1.9M", role: "In-house production: produced & creatively directed", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Dave-Werner_8.18.25.mp4", postUrl: "https://www.instagram.com/p/DNgTb3hthgJ/" },
      { title: "Manasa Hari Employee Spotlight", sub: "@adobelife · 6.5K likes · Aug 20, 2025", plays: "809.5K", role: "In-house production: produced & creatively directed", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Mansa_8.20.25.mp4", postUrl: "https://www.instagram.com/p/DNlh970un2W/" },
      { title: "Bowen Wang Employee Spotlight", sub: "@adobelife · 2.5K likes · Aug 19, 2025", plays: "233.9K", role: "In-house production: produced & creatively directed", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Produced-and-Storyboarded-Bowen_8.19.25.mp4", postUrl: "https://www.instagram.com/p/DNixXhgNCbp/" },
    ],
  },
  {
    event: "Employee Spotlights: Season 2",
    reels: [
      { title: "Amanda Valenzuela Employee Spotlight", sub: "@adobe · 753 likes · Feb 9, 2026", plays: "171.4K", mp4: "/reels/2026/Evergreen-Producing/Amanda-Valenzuela-Employee-Spotlight_2.9.26.mp4", postUrl: "https://www.instagram.com/reel/DUjGBECDvM9/" },
      { title: "Gizem Dal Employee Spotlight", sub: "@adobelife · 115 likes · Mar 4, 2026", plays: "5.2K", mp4: "/reels/2026/Evergreen-Producing/Gizem-Dal-Employee-Spotlight_3.4.26.mp4", postUrl: "https://www.instagram.com/reel/DVe1rvOE2ME/" },
    ],
  },
  {
    event: "Employee Spotlights: Season 3",
    reels: [
      { title: "Imran Idzqandar Employee Spotlight", sub: "@adobe · 449 likes · May 27, 2026", plays: "281K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Be-You-Imran_5.27.26.mp4", postUrl: "https://www.instagram.com/p/DY2y6jbCesw/" },
      { title: "Russell Preston Brown Employee Spotlight", sub: "@adobe · 2.8K likes · May 4, 2026", plays: "143.2K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Russell_5.4.26.mp4", postUrl: "https://www.instagram.com/p/DX7hTuSErBK/" },
      { title: "Em Siegel Employee Spotlight", sub: "@adobe · 337 likes · May 11, 2026", plays: "50.7K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Be-You-Em-Siegel_5.11.26.mp4", postUrl: "https://www.instagram.com/p/DYNfjdwkYSU/" },
      // Dec 17 2026 FY26 addition. Tracker row "FY26_Q4_Talent Marketing_Be You Series_Gabi Wickman", Producer(s): Miles
      // (sole). Be You per his Dec 9 correction ("is Be You, not Coolest Job"). FLAG: no season is named anywhere, so it
      // joins Season 3 by default; this playlist's role line and crew credits come from the other three, so he checks both.
      // Likes, date and plays read from Instagram via Apify, Dec 17 2026.
    ],
  },
  {
    event: "’26 Summit",
    reels: [
      { title: "’26 Summit: Sneaks Celebrity Host Interview", sub: "@adobe · 202 likes · Apr 30, 2026", plays: "22.2K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/SUMMIT-2026_4.30.26.mp4", postUrl: "https://www.instagram.com/p/DXw69j_E2U3/" },
      { title: "Brand Intelligence B2B Interview", sub: "@adobe · 277 likes · May 18, 2026", plays: "19.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/B2B-Interview-Brand-Intelligence_5.18.26.mp4", postUrl: "https://www.instagram.com/p/DYfgGfajprE/" },
      { title: "Coolest Job: Tongyu", sub: "@adobe · 230 likes · May 15, 2026", plays: "18.1K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Tongyu-Coolest-Job_5.15.26.mp4", postUrl: "https://www.instagram.com/p/DYX7HIrkqyB/" },
      { title: "Coolest Job: Eric", sub: "@adobe · 254 likes · May 14, 2026", plays: "17.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Eric-Coolest-Job_5.14.26.mp4", postUrl: "https://www.instagram.com/p/DYU72ovgswY/" },
      // Oct 6 2026: plays read from the YouTube watch page (viewCount 152). It was blank ("N/A") after the Oct 1 switch from LinkedIn to YouTube, and N/A is only for LinkedIn and IG carousels.
      { title: "’26 Summit: Behind the Scenes of Sneaks", sub: "YouTube · May 29, 2026", plays: "152", role: "Produced & Coached", landscape: true, mp4: "/reels/2026/Summit-2026/BTS-Sneaks-2026.mp4", postUrl: "https://youtu.be/WIrwwJNthxc" },
      { title: "’26 Summit: Words of Wisdom with Iliza Shlesinger", sub: "YouTube · Apr 30, 2026", plays: "879", role: "Produced & Coached", landscape: true, mp4: "/reels/2026/Summit-2026/Words-of-Wisdom-Iliza.mp4", postUrl: "https://youtu.be/Yppr9COGl0o" },
      { title: "’26 Summit: Anil Chakravarthy Exec Interview", sub: "LinkedIn · Apr 17, 2026", plays: "", role: "Produced, creatively directed & coached", mp4: "/reels/2026/Summit-2026/Anil-Chakravarthy-Pre-Summit.mp4", postUrl: "https://www.linkedin.com/posts/adobe_adobe-summit-anil-chakravarthy-ugcPost-7451028793734926336-5JmJ" },
      // Dec 17 2026 FY26 addition. Tracker row "FY26_Q2_Summit_Brand_Teaser Video", Producer(s): Miles (sole), published
      // Apr 6 2026. Likes, date and plays read from Instagram via Apify, Dec 17 2026. Title DRAFT, flagged for his glance.
      { title: "’26 Summit: Teaser", sub: "@adobe · 960 likes · Apr 6, 2026", plays: "36.3K", mp4: "/reels/2026/Summit-2026/Summit-Teaser_4.6.26.mp4", postUrl: "https://www.instagram.com/reel/DWzNGQCjVLk/" },
    ],
  },
  {
    event: "’26 NAB Vegas",
    reels: [
      { title: "’26 NAB: Object Matte (OTG)", sub: "@adobevideo · 9.7K likes · Apr 23, 2026", plays: "1.1M", mp4: "/reels/2026/NAB-2026/Object-Matte-OTG_4.23.26.mp4", postUrl: "https://www.instagram.com/reel/DXfDr0Kj6Ug/" },
      { title: "’26 NAB: Color Mode (OTG)", sub: "@adobevideo · 2K likes · Apr 22, 2026", plays: "452.6K", mp4: "/reels/2026/NAB-2026/ColorMode-OTG_4.22.26.mp4", postUrl: "https://www.instagram.com/reel/DXcYL0dFCYo/" },
      // Oct 11 2026, his call ("NAB 26 title is producer"): the NAB '26 YouTube video the
      // Sep 26 audit left open lands here as a watch-only row (no mp4 on disk, so it carries
      // YouTube's own thumbnail by URL and opens there). Title verbatim from YouTube's oEmbed;
      // plays read from the watch page (viewCount 199,186, Oct 11 2026).
      { title: "’26 NAB: what’s going on with @AdobeVideo at #NAB2026?", sub: "YouTube · Apr 19, 2026", plays: "199.2K", landscape: true, thumb: "https://i.ytimg.com/vi/YyvrjaG2kBw/maxresdefault.jpg", postUrl: "https://www.youtube.com/watch?v=YyvrjaG2kBw" },
      // ===== Dec 17 2026 FY26 additions (Color Mode and Object Matte launch, Apr 15 2026) =====
      // Tracker rows "ColorModeKeynote_Social Cutdown" and "ColorModeKeynote_Longform" (Producer(s): Jayson Oertel, Miles;
      // the Longform row's Live Links cell is the YouTube URL below). FLAG: the tracker files these under Video CPro, not
      // NAB; they sit here because they are the Color Mode launch the NAB rows above cover.
      // Likes, dates and plays read from Instagram and YouTube via Apify, Dec 17 2026. Titles DRAFT from each post.
      { title: "’26 NAB: Meet Color Mode", sub: "@adobevideo · 4.2K likes · Apr 15, 2026", plays: "927.5K", mp4: "/reels/2026/NAB-2026/Meet-Color-Mode_4.15.26.mp4", postUrl: "https://www.instagram.com/reel/DXJ7L-oDes5/" },
      { title: "’26 NAB: Color Mode, Your First Look", sub: "YouTube · Apr 15, 2026", plays: "89.1K", landscape: true, runtime: "9:34", thumb: "/thumbs/2026/NAB-2026/Color-Mode-First-Look-YT.jpg", postUrl: "https://www.youtube.com/watch?v=a1JVlRYOZAQ" },
      // Tracker rows "NAB_Release_Color Mode Carousel" and "NAB_Release_Object Matte Carousel" (Producer(s): Jayson Oertel,
      // Madeleine Jones, Miles). Instagram video carousels, so no play count (N/A, the carousel rule). The mp4 is the
      // same carousel as posted to YouTube Shorts (eBSGHjgmlZw, WoYngQ9qHMw, both in the tracker's Live Links), 4:5 on a 9:16 frame.
      { title: "’26 NAB: Color Mode Release Carousel", sub: "@adobevideo · 1.6K likes · Apr 15, 2026", plays: "", mp4: "/reels/2026/NAB-2026/Color-Mode-Release-Carousel_4.15.26.mp4", postUrl: "https://www.instagram.com/p/DXJ3cFajyB-/" },
      { title: "’26 NAB: Object Matte Release Carousel", sub: "@adobevideo · 219 likes · Apr 15, 2026", plays: "", mp4: "/reels/2026/NAB-2026/Object-Matte-Release-Carousel_4.15.26.mp4", postUrl: "https://www.instagram.com/p/DXKc62QiZ8c/" },
    ],
  },
  {
    event: "’25 IBC Amsterdam",
    reels: [
      { title: "’25 IBC: Recap", sub: "@adobevideo · 165 likes · Sep 23, 2025", plays: "23.2K", mp4: "/reels/2025/IBC-2025/IBC-Recap_9.23.25.mp4", postUrl: "https://www.instagram.com/reel/DO9bJcDCb1R/" },
      { title: "’25 IBC: Favorite Premiere Transitions", sub: "@adobevideo · 147 likes · Sep 19, 2025", plays: "44.8K", mp4: "/reels/2025/IBC-2025/Favorite-Transitions_9.19.25.mp4", postUrl: "https://www.instagram.com/reel/DOzGcIukzUD/" },
      { title: "’25 IBC: Premiere Pro Transitions Release", sub: "@adobevideo · 90 likes · Sep 19, 2025", plays: "30.5K", mp4: "/reels/2025/IBC-2025/Premiere-Transitions-Release_9.19.25.mp4", postUrl: "https://www.instagram.com/reel/DOy_iA-jPsD/" },
      { title: "’25 IBC: Premiere on Mobile Release", sub: "@adobe · 190 likes · Sep 30, 2025", plays: "", role: "Concepted, scripted, coached & produced", landscape: true, mp4: "/reels/2025/IBC-2025/Premiere-on-Mobile_9.30.25.mp4", postUrl: "https://www.linkedin.com/posts/mikefolgner_check-out-premiere-on-mobile-today-activity-7378906399935987714-kaDd" },
    ],
  },
  {
    // Nov 1 2026, Miles: "we also need to add trevor noah and alysia liu's videos up on to my
    // portfolio as shot, edited, and creative directed." Finals from T9 05_FINALS (Sep 21),
    // transcoded to the site's 720p spec; each opens on its Frame.io review link.
    event: "’26 Adobe For All",
    reels: [
      { title: "’26 Adobe For All: Trevor Noah", sub: "Adobe For All · Sep 21, 2026", plays: "", role: "Shot, edited, and creative directed", landscape: true, mp4: "/reels/2026/AFA/Trevor-Noah-AFA_9.21.26.mp4", postUrl: "https://f.io/poqjN3_T", pin: true },
      { title: "’26 Adobe For All: Alysa Liu", sub: "Adobe For All · Sep 21, 2026", plays: "", role: "Shot, edited, and creative directed", landscape: true, mp4: "/reels/2026/AFA/Alysa-Liu-AFA_9.21.26.mp4", postUrl: "https://f.io/Uid2nbTl", pin: true },
    ],
  },
  {
    // ===== Dec 17 2026 FY26 addition: Adobe MAX 2026 (branch fy26-additions-2026-12-17, not pushed) =====
    // Every row is a tracker row whose Producer(s) cell names Miles (FY26 Social Production Tracker, Workfront export):
    //   Exec Hot Takes  "FY26_Q3_MAX_Brand_The Update_The Floor_Exec Hot Takes AI_Sta…"   Miles (sole)      Nov 11
    //   Firefly AI      "FY26_Q3_MAX_Creator_The Update_The Desk_Firefly_Release Agen…"   Jayson, Miles     Nov 11
    //   Drex Lee        "FY26_Q3_MAX_Creator_The Update_The Floor_Firefly_Creator Car…"  Tyler, Miles, MacKenzie
    //   Terry Crews     "FY26_Q3_MAX_Brand_The Floor_Sneaks Terry"                         MacKenzie, Miles  Nov 13
    //   Lilliana/Gigi   "FY26_Q3_MAX_BPros_The Update_The Floor_Express_Liliana Reel_…"   Tyler, Miles      Nov 13
    // FLAG: the Firefly AI Assistant post is matched to its tracker row by date, product and set (The Desk); the row
    // carries no link. The Lilliana Vazquez reel is the B-Pro piece; his Dec 9 words for that series are "director and
    // producer", but the row credits producer only, so the line stays Producer until he says otherwise.
    // Likes, dates and plays read from Instagram via Apify, Dec 17 2026. Titles DRAFT from each caption.
    event: "’26 MAX Miami",
    reels: [
      { title: "’26 MAX: Exec Hot Takes with Stacy Martinet", sub: "@adobe · 369 likes · Nov 11, 2026", plays: "36.3K", mp4: "/reels/2026/MAX-2026/Exec-Hot-Takes-Stacy-Martinet_11.11.26.mp4", postUrl: "https://www.instagram.com/reel/Dfnge_wSjvw/" },
      { title: "’26 MAX: Drex Lee’s Firefly Creator Card", sub: "@firefly.creators · 112.3K likes · Nov 12, 2026", plays: "1M", mp4: "/reels/2026/MAX-2026/Drex-Lee-Creator-Card_11.12.26.mp4", postUrl: "https://www.instagram.com/reel/DfpoLmujPXj/" },
      { title: "’26 MAX: Terry Crews, Courtroom Sketch Artist", sub: "@adobe · 3.9K likes · Nov 13, 2026", plays: "176.7K", mp4: "/reels/2026/MAX-2026/Terry-Crews-Artist-Tips_11.13.26.mp4", postUrl: "https://www.instagram.com/reel/Dfsw9Elp522/" },
      { title: "’26 MAX: Lilliana Vazquez and Gigi Robinson", sub: "@adobeexpress · 408 likes · Nov 13, 2026", plays: "942.2K", mp4: "/reels/2026/MAX-2026/Lilliana-Vazquez-Gigi-Robinson_11.13.26.mp4", postUrl: "https://www.instagram.com/reel/DfsNVSlDDN9/" },
    ],
  },
  {
    // ===== Dec 17 2026 FY26 addition: The Brief, Season 2 =====
    // Tracker rows "FY26_Q2_Creative Cloud_CPro_The Brief CC Value_…": 16x9 episodes, 9x16 cutdowns and the Season 2
    // trailer, Producer(s) Miles + Tyler Liebentritt on every one (the Shuji episode was cancelled). Role line per the Dec 15
    // deck ruling, "co-produced with Tyler". The four Instagram cuts are on @adobecreativecloud; Samo's own partner post
    // (@samofrais, DfDRulQh_tg, 924K plays) is left off as a duplicate of the Samo cut, FLAGGED for him.
    // The YouTube rows are the full episodes, watch-only like the PS Archives episodes, with covers cut from each episode
    // (the YouTube thumbnails are title cards; his rule, "it should highlight a person"). The teaser's 798.8K views are
    // likely paid; FLAGGED (paid views are fine for his deck, the site has not ruled).
    // Likes, dates and plays read from Instagram and YouTube via Apify, Dec 17 2026. Episode names from YouTube titles.
    event: "The Brief: Season 2",
    reels: [
      { title: "The Brief S2: Aaron Mendoza", sub: "@adobecreativecloud · 745 likes · Oct 7, 2026", plays: "503.5K", mp4: "/reels/2026/The-Brief-S2/Aaron-Mendoza_10.7.26.mp4", postUrl: "https://www.instagram.com/reel/DeMl0Bkga13/" },
      { title: "The Brief S2: Mia Ghogho", sub: "@adobecreativecloud · 1.2K likes · Oct 14, 2026", plays: "344.2K", mp4: "/reels/2026/The-Brief-S2/Mia-Ghogho_10.14.26.mp4", postUrl: "https://www.instagram.com/reel/DeexSsQkinY/" },
      { title: "The Brief S2: Tati Kapaya", sub: "@adobecreativecloud · 383 likes · Oct 21, 2026", plays: "223.6K", mp4: "/reels/2026/The-Brief-S2/Tati-Kapaya_10.21.26.mp4", postUrl: "https://www.instagram.com/reel/DewsEndjaov/" },
      { title: "The Brief S2: Samo Frais", sub: "@adobecreativecloud · 389 likes · Oct 28, 2026", plays: "288.4K", mp4: "/reels/2026/The-Brief-S2/Samo-Frais_10.28.26.mp4", postUrl: "https://www.instagram.com/reel/DfC1NkhgrAi/" },
      { title: "The Brief S2: Teaser", sub: "YouTube · Oct 6, 2026", plays: "798.8K", landscape: true, runtime: "0:17", thumb: "/thumbs/2026/The-Brief-S2/The-Brief-S2-Teaser-YT.jpg", postUrl: "https://www.youtube.com/watch?v=w3OSdbS7qdg" },
      { title: "The Brief S2 Episode: Aaron Mendoza", sub: "YouTube · Oct 7, 2026", plays: "150K", landscape: true, runtime: "3:10", thumb: "/thumbs/2026/The-Brief-S2/Aaron-Mendoza-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=GxQrJUNPMMs" },
      { title: "The Brief S2 Episode: Mia Ghogho", sub: "YouTube · Oct 14, 2026", plays: "86.9K", landscape: true, runtime: "3:06", thumb: "/thumbs/2026/The-Brief-S2/Mia-Ghogho-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=T7WFFz5CzZs" },
      { title: "The Brief S2 Episode: Tati Kapaya", sub: "YouTube · Oct 21, 2026", plays: "23.3K", landscape: true, runtime: "2:57", thumb: "/thumbs/2026/The-Brief-S2/Tati-Kapaya-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=StE4rqYpXy8" },
      { title: "The Brief S2 Episode: Samo Frais", sub: "YouTube · Oct 28, 2026", plays: "4.2K", landscape: true, runtime: "2:27", thumb: "/thumbs/2026/The-Brief-S2/Samo-Frais-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=j2mFYlWiIJY" },
    ],
  },
  {
    // Nov 4 2026, Miles: "I was producer on YAWA credit, You Asked We Answered Creative Cloud Series." Finals from
    // Frame.io. Nov 8 2026, his words on dates: "no delivery dates, because its all about when it was published",
    // so the sub carries the year only until he sends the publish dates; no public post URLs yet ("i need to share
    // the published but its going to take a minute so keep that for now"), so plays stay blank ("we can find the
    // data on those later", Nov 1) and the link opens the Frame.io share.
    // Nov 27 2026, his words: "also YAWA is posted on @AdobeCreativeCloud Instagram and Tiktok". All twelve are on
    // @adobecreativecloud Instagram (read Nov 27 2026): the ten reels carry the Instagram link, publish date, likes
    // and views; the two carousels carry the post link, date and likes (Instagram shows no view count on a carousel).
    // Ten of the twelve are also in the TikTok playlist "You Asked, We Answered" (all ten marked as ads); those
    // TikTok links and plays are on the portfolio master list (C-54), not on screen.
    event: "You Asked We Answered Creative Cloud Series",
    reels: [
      // Dec 17 2026, Miles, sharing the @adobecreativecloud MAX reel: "also that Yawa in november should be replaced
      // with this https://www.instagram.com/share/IZJFHZZJ- / make sure this is inside my portfolio if it isn't".
      // The YAWA team's MAX roundup (Nov 12 2026), credited Producer like the other twelve. Title from its own title
      // card ("The Update / You Asked We Answered / at Adobe MAX"). Likes, date and plays read from Instagram via
      // Apify, Dec 17 2026 (175,138 plays). Cover is Cyn Lagos on the MAX floor, his words: "no it should highlight a person".
      { title: "’26 YAWA: The Update at Adobe MAX", sub: "@adobecreativecloud · 340 likes · Nov 12, 2026", plays: "175K", mp4: "/reels/2026/YAWA/MAX-The-Update.mp4", postUrl: "https://www.instagram.com/reel/Dfp6ys_FAf9/" },
      { title: "’26 YAWA: Creative Cloud SVG Import", sub: "@adobecreativecloud · 444 likes · Oct 2, 2026", plays: "172K", mp4: "/reels/2026/YAWA/CC-SVG-Import.mp4", postUrl: "https://www.instagram.com/reel/DeAhIuLDnsO/" },
      { title: "’26 YAWA: Creative Cloud Enhanced Font Browser", sub: "@adobecreativecloud · 235 likes · Sep 17, 2026", plays: "153K", mp4: "/reels/2026/YAWA/CC-Enhanced-Font-Browser.mp4", postUrl: "https://www.instagram.com/reel/DdZVmMJkdIi/" },
      { title: "’26 YAWA: Photoshop Selection Tools", sub: "@adobecreativecloud · 544 likes · Aug 25, 2026", plays: "227K", mp4: "/reels/2026/YAWA/PS-Selection-Tools.mp4", postUrl: "https://www.instagram.com/reel/DceiCIhABme/" },
      { title: "’26 YAWA: Photoshop Dynamic Text", sub: "@adobecreativecloud · 616 likes · Sep 3, 2026", plays: "217K", mp4: "/reels/2026/YAWA/PS-Dynamic-Text.mp4", postUrl: "https://www.instagram.com/reel/Dc1pSiwjzXh/" },
      { title: "’26 YAWA: Photoshop Adjustment Layers", sub: "@adobecreativecloud · 448 likes · Sep 18, 2026", plays: "203K", mp4: "/reels/2026/YAWA/PS-Adjustment-Layers.mp4", postUrl: "https://www.instagram.com/reel/DdbuNRqAaGM/" },
      { title: "’26 YAWA: Lightroom Assisted Culling", sub: "@adobecreativecloud · 674 likes · Aug 21, 2026", plays: "271K", mp4: "/reels/2026/YAWA/LR-Assisted-Culling.mp4", postUrl: "https://www.instagram.com/reel/DcT54iqFphH/" },
      // carousel: the slides stitched into one video, the NFL treatment (Nov 4 2026, his words: "like we did with nfl")
      { title: "’26 YAWA: Lightroom Distraction Removal", sub: "@adobecreativecloud · 1.1K likes · Sep 23, 2026", plays: "", mp4: "/reels/2026/YAWA/LR-Distraction-Removal.mp4", postUrl: "https://www.instagram.com/p/DdopPpTCqAa/" },
      { title: "’26 YAWA: Lightroom Improved Search", sub: "@adobecreativecloud · 623 likes · Sep 30, 2026", plays: "246K", mp4: "/reels/2026/YAWA/LR-Improved-Search.mp4", postUrl: "https://www.instagram.com/reel/Dd7H7mWiCmp/" },
      { title: "’26 YAWA: Design Smart File Naming", sub: "@adobecreativecloud · 316 likes · Sep 11, 2026", plays: "181K", mp4: "/reels/2026/YAWA/Design-Smart-File-Naming.mp4", postUrl: "https://www.instagram.com/reel/DdKb0k-j6Uh/" },
      { title: "’26 YAWA: Design Align Tools", sub: "@adobecreativecloud · 309 likes · Aug 27, 2026", plays: "112K", mp4: "/reels/2026/YAWA/Design-Align-Tools.mp4", postUrl: "https://www.instagram.com/reel/DcjwQeDFLbN/" },
      // carousel: the slides stitched into one video, the NFL treatment (Nov 4 2026, his words: "like we did with nfl")
      { title: "’26 YAWA: Premiere Pro Effects & Transitions", sub: "@adobecreativecloud · 668 likes · Sep 25, 2026", plays: "", mp4: "/reels/2026/YAWA/Video-Pr-Effects-Transitions.mp4", postUrl: "https://www.instagram.com/p/Ddt3CV1DKRj/" },
      { title: "’26 YAWA: After Effects 3D Depth", sub: "@adobecreativecloud · 261 likes · Aug 31, 2026", plays: "382K", mp4: "/reels/2026/YAWA/Video-Ae-3D-Depth.mp4", postUrl: "https://www.instagram.com/reel/Dct7rZrDNsA/" },
    ],
  },
  {
    event: "Artist Spotlights",
    reels: [
      { title: "San Jose Semaphore", sub: "@adobe · 3K likes · Jun 18, 2026", plays: "90.6K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/San-Jose-Semaphore_6.18.26.mp4", postUrl: "https://www.instagram.com/p/DZvKdPzFG65/" },
      { title: "Artist Spotlight: Aaron Gonzalez", sub: "@adobe · 268 likes · May 5, 2026", plays: "16.5K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2026/Evergreen-Producing/Artist-Spotlight-Aaron-Gonzalez_5.5.26.mp4", postUrl: "https://www.instagram.com/p/DX9u5N4gPbd/" },
      { title: "Building Murals: Laura Garcia", sub: "@adobe · 546 likes · Nov 20, 2025", plays: "243.3K", role: "Produced", mp4: "/reels/2025/Brand-Partnerships/Building-Murals-Laura-Garcia_11.20.25.mp4", postUrl: "https://www.instagram.com/reel/DRQpeMIjeCw/" },
      { title: "Cracking the Semaphore Code", sub: "@adobe · 63 likes · Jun 18, 2026", plays: "2.1K", landscape: true, mp4: "/reels/2026/Artist-Spotlights/Cracking-the-Semaphore-Code_6.18.26.mp4", postUrl: "https://youtu.be/AipvOopN0M8" },
    ],
  },
  {
    event: "Always-On",
    reels: [
      { title: "Creative Cloud for Students Black Friday Discount", sub: "@adobe · 439 likes · Nov 30, 2024", plays: "831.3K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/Employee-and-Always-On/Students-Black-Friday-Discount_11.30.24.mp4", postUrl: "https://www.instagram.com/p/DDAM0ZNCvo2/" },
      { title: "Firefly Interview Demo", sub: "@adobevideo · 979 likes · Sep 12, 2024", plays: "728.4K", mp4: "~/Downloads/Claude/miles-portfolio-reels/2024/Employee-and-Always-On/Firefly-Interview-Demo_9.12.24.mp4", postUrl: "https://www.instagram.com/p/C_0rxmZPxif/" },
      { title: "Intern Day Creative Cloud", sub: "@adobecreativecloud · 201 likes · Jul 31, 2025", plays: "28.1K", mp4: "/reels/2025/Evergreen-Producing/Intern-Day-Creative-Cloud_7.31.25.mp4", postUrl: "https://www.instagram.com/reel/DMyLF09uG1i/" },
      // ===== Dec 17 2026 FY26 additions =====
      // Tracker rows "FY26_Q3_Talent Marketing_Intern Day Event Recap", "…_How to Land an Internship" and "…_From Intern to
      // Adobe Pro" (Producer(s): Miles, MacKenzie Moring); "FY26_Q2_Brand_Always On_Store_Floss Editions Collection_Hero
      // Video" (Producer(s): Miles, sole; production company Black Math, his Dec 9 words). The Vicky Vo story also runs on
      // YouTube (hPiACe3h8sk, Nov 20); same video, so one row. Likes, dates and plays read from Instagram via Apify,
      // Dec 17 2026. Titles DRAFT from each caption.
      { title: "Adobe Intern Summit 2026: Recap", sub: "@adobe · 428 likes · Aug 4, 2026", plays: "23.8K", mp4: "/reels/2026/Evergreen-Producing/Intern-Summit-Recap_8.4.26.mp4", postUrl: "https://www.instagram.com/reel/DboLvohEl1h/" },
      { title: "Adobe Intern Summit 2026: How to Land an Internship", sub: "@adobe · 639 likes · Aug 12, 2026", plays: "30K", mp4: "/reels/2026/Evergreen-Producing/Intern-Summit-5-Tips_8.12.26.mp4", postUrl: "https://www.instagram.com/reel/Db8UwYzAVkY/" },
      { title: "Vicky Vo: From Intern to Adobe Pro", sub: "@adobe · 312 likes · Aug 17, 2026", plays: "28.1K", mp4: "/reels/2026/Evergreen-Producing/Vicky-Vo-Intern-to-Pro_8.17.26.mp4", postUrl: "https://www.instagram.com/reel/DcJqJJ8CTjv/" },
      // Dec 17 2026 8:10 AM, Miles: "[Gabi] was creative and producer". Tagged P (the site has no creative code); Be You is his series.
      { title: "Be You: Gabi Wickman", sub: "@adobe · 441 likes · Nov 18, 2026", plays: "38.9K", mp4: "/reels/2026/Evergreen-Producing/Be-You-Gabi-Wickman_11.18.26.mp4", postUrl: "https://www.instagram.com/reel/Df5HEZQK9vz/" },
      { title: "Adobe x Floss Editions Collection", sub: "@adobe · 464 likes · Sep 16, 2026", plays: "23.3K", mp4: "/reels/2026/Evergreen-Producing/Floss-Editions-Collection_9.16.26.mp4", postUrl: "https://www.instagram.com/reel/DdWeK3bFcB3/" },
    ],
  },
  {
    event: "Brand Partnerships",
    reels: [
      { title: "Kelley O'Hara x NWSL x Adobe", sub: "@adobe · 12.7K likes · Nov 17, 2025", plays: "366.7K", role: "In-house production: produced & creatively directed", mp4: "~/Downloads/Claude/miles-portfolio-reels/2025/MAX-2025-LA/Kelley-Ohara_11.17.25.mp4", postUrl: "https://www.instagram.com/p/DRLSGTLgiZS/" },
      { title: "Photoshop x Marvel: Eyes of Wakanda", sub: "@photoshop · 2.7K likes · Sep 8, 2025", plays: "299K", mp4: "/reels/2025/Brand-Partnerships/Marvel-Eyes-of-Wakanda-Photoshop_9.8.25.mp4", postUrl: "https://www.instagram.com/reel/DOWitx1Afr1/" },
      { title: "Adobe x NWSL: 2025 Creator Club", sub: "@adobe · 896 likes · Aug 12, 2025", plays: "2.7M", mp4: "/reels/2025/Brand-Partnerships/NWSL-Creator-Club_8.12.25.mp4", postUrl: "https://www.instagram.com/reel/DNRX89SpIkC/" },
      { title: "Adobe x Golden State Warriors: Creative Threads", sub: "@adobe · 1.5K likes · May 23, 2025", plays: "225.2K", mp4: "/reels/2025/Brand-Partnerships/GSW-Creative-Threads_5.23.25.mp4", postUrl: "https://www.instagram.com/reel/DKAz21sPv0q/" },
    ],
  },
  {
    event: "Adobe × NFL",
    reels: [
      { title: "NFL x Adobe: Behind the Lens (LCC)", sub: "@adobe · 108 likes · Jun 8, 2026", plays: "484.9K", landscape: true, mp4: "/reels/2026/Made-to-Create/Behind-the-Lens-NFL-LCC.mp4", postUrl: "https://youtu.be/emLfQR3DPME" },
      { title: "NFL x Adobe: Season Opener Kickoff", sub: "@adobe · 1.3K likes · Sep 5, 2025", plays: "", mp4: "/reels/2025/NFL-Kickoff/NFL-Season-Opener-Carousel.mp4", postUrl: "https://www.instagram.com/p/DOPM4FmkpE_/" },
    ],
  },
  {
    // ===== Dec 17 2026 FY26 addition: Adobe × Parsons #NotGenerated =====
    // Role in his Dec 9 words, "creative and producer" (the tracker rows "FY26_Q1_Brand_Parsons × Adobe Partnership_…"
    // list Jayson Oertel only; his deck notes the tracker gap). Posted Jul 23 2026 on Instagram and YouTube the same day
    // (the tracker files it in Q1; it was delayed, his Dec 17 words: "parsons was delayed"). Likes, dates and plays read
    // via Apify, Dec 17 2026. YouTube title verbatim; the Instagram title is a DRAFT.
    event: "Adobe × Parsons",
    reels: [
      { title: "Adobe × Parsons: #NotGenerated", sub: "@adobe · 314 likes · Jul 23, 2026", plays: "31K", mp4: "/reels/2026/Brand-Partnerships/Parsons-NotGenerated_7.23.26.mp4", postUrl: "https://www.instagram.com/reel/DbJkkrMDvbd/" },
      { title: "Adobe × Parsons: The Future of Creativity Is #NotGenerated", sub: "YouTube · Jul 23, 2026", plays: "1.7K", landscape: true, runtime: "6:02", thumb: "/thumbs/2026/Brand-Partnerships/Parsons-NotGenerated-Longform-YT.jpg", postUrl: "https://www.youtube.com/watch?v=RjUESeyt6U4" },
    ],
  },
  {
    event: "Adobe MAX Product Demos",
    reels: [
      { title: "GenStudio for Performance Marketing Demo", sub: "LinkedIn · 58 reactions · Nov 13, 2024", plays: "", role: "Hosted; content strategy; concept to published", mp4: "/reels/2024/GenStudio/GenStudio-Performance-Marketing.mp4", postUrl: "https://www.linkedin.com/posts/adobe-for-business_adobe-genstudio-for-performance-marketing-activity-7262556392153055232-xLqm" },
      { title: "Exec Thought Leadership: TikTok Your Ad Has Just 10 Seconds to Live", sub: "LinkedIn · 19 reactions · Oct 30, 2025", plays: "", role: "Produced, creatively directed & coached", mp4: "/reels/2025/GenStudio-TL/TikTok-10-Seconds.mp4", postUrl: "https://www.linkedin.com/posts/tap-into-tiktoks-18b-monthly-users-with-ugcPost-7389722765508935681-Mov9" },
      { title: "Exec Thought Leadership: Global Consumers Prefer Content in Their Own Language", sub: "LinkedIn · 33 reactions · Oct 30, 2025", plays: "", role: "Produced, creatively directed & coached", mp4: "/reels/2025/GenStudio-TL/Go-Global.mp4", postUrl: "https://www.linkedin.com/posts/go-global-with-confidence-genstudio-for-ugcPost-7389692893927698432-6aFM" },
      { title: "Exec Thought Leadership: Humans Now Have a Shorter Attention Span Than a Goldfish", sub: "LinkedIn · 23 reactions · Nov 13, 2025", plays: "", role: "Produced", mp4: "/reels/2025/GenStudio-TL/Goldfish-Attention.mp4", postUrl: "https://www.linkedin.com/posts/purnimarroy_attention-spans-are-shorter-than-ever-and-ugcPost-7394620260328488961-EbUw" },
    ],
  },
  {
    event: "’25 MAX Customer Stories",
    reels: [
      { title: "’25 MAX Customer Story: Intuit", sub: "LinkedIn · 26 reactions · Dec 8, 2025", plays: "", role: "Concepted, shot, produced, creatively directed & coached", mp4: "/reels/2025/GenStudio-Customer-Stories/Intuit-Audrey-Timpe.mp4", postUrl: "https://www.linkedin.com/posts/intuits-audrey-timpe-shares-how-ai-has-become-ugcPost-7403901188343328768-lISN" },
      { title: "’25 MAX Customer Story: Wyndham Hotels", sub: "LinkedIn · 148 reactions · Jan 21, 2026", plays: "", role: "Concepted, shot, produced, creatively directed & coached", mp4: "/reels/2026/GenStudio-Customer-Stories/Wyndham-Marissa-Yoss.mp4", postUrl: "https://www.linkedin.com/posts/adobe-for-business_everything-good-comes-from-real-human-insight-activity-7419788674906759168-W8Fk" },
      // Dec 11 2026, Miles: "the customer stories ones need to be added." Red Hat is the third one (Adobe for Business, Dec 9, 2025).
      // Watch-only (no video file on his Mac), so it sits after the two that play here.
      { title: "’25 MAX Customer Story: Red Hat", sub: "LinkedIn · 9 reactions · Dec 9, 2025", plays: "", role: "Concepted, shot, produced, creatively directed & coached", thumb: "/thumbs/2025/GenStudio-Customer-Stories/Red-Hat-Monty-Hood.jpg", postUrl: "https://www.linkedin.com/posts/adobe-for-business_red-hats-monty-hood-describes-how-marketing-activity-7404248477309976576-2d2m" },
    ],
  },
  {
    event: "Photoshop Archives",
    reels: [
      { title: "’26 PS Archives: Russell Brown x Matthew Richmond (Podcast)", sub: "@photoshop · 104 likes · Mar 3, 2026", plays: "145.5K", landscape: true, mp4: "/reels/2026/Photoshop-Archives/PS-Archives-Podcast.mp4", postUrl: "https://youtu.be/UQUBT0kw3WA" },
      { title: "’26 PS Archives: The Power of Small Tools", sub: "@photoshop · 4.5K likes · Mar 30, 2026", plays: "829.9K", mp4: "/reels/2026/Photoshop-Archives/Power-of-Small-Tools_3.30.26.mp4", postUrl: "https://www.instagram.com/reel/DWhcBanEvld/" },
      { title: "’26 PS Archives: 1st Satisfying Project", sub: "@photoshop · 2.1K likes · Mar 9, 2026", plays: "734.8K", mp4: "/reels/2026/Photoshop-Archives/1st-Satisfying-Project_3.9.26.mp4", postUrl: "https://www.instagram.com/reel/DVrH3rxiUdw/" },
      { title: "’26 PS Archives: Tools Don’t Make Things", sub: "@photoshop · 361 likes · Mar 5, 2026", plays: "85.5K", mp4: "/reels/2026/Brand-Partnerships/Photoshop-Archives-Russell-Matthew_3.5.26.mp4", postUrl: "https://www.instagram.com/reel/DVgpCMOkduU/" },
      { title: "’26 PS Archives: Tools Don’t Know When Something is Good", sub: "@photoshop · 2.8K likes · Mar 16, 2026", plays: "713.7K", mp4: "/reels/2026/Photoshop-Archives/Tools-Dont-Know-Whats-Good_3.16.26.mp4", postUrl: "https://www.instagram.com/reel/DV9Idx2AInv/" },
      // ===== THE 4 HUNTED CUTDOWNS (added Aug 10 2026) =====
      // Found by the Aug-7 hunt (research/HUNT-RESULTS-2026-08-07.md §3) and held
      // out of the site until attribution was confirmed, because a caption proves
      // a reel is Photoshop Archives content, not that it is Miles's deliverable.
      // He confirmed tonight: "yes these are my deliverables." Every field below
      // is copied from that doc's table — shortcode, date, plays, likes — nothing
      // re-derived and nothing rounded except likes, which follow the playlist's
      // existing K convention (the five rows above are rounded the same way).
      // TITLES ARE DRAFTS from his captions, flagged for his glance. They take
      // this playlist's ’YY prefix because all five rows above have it and a row
      // without one reads as a mistake.
      { title: "’26 PS Archives: Why Layers Exist", sub: "@photoshop · 1.4K likes · Jun 19, 2026", plays: "123.7K", mp4: "/reels/2026/Photoshop-Archives/PS-Archives-Why-Layers-Exist_6.19.26.mp4", postUrl: "https://www.instagram.com/reel/DZvGcEsgR_A/" },
      { title: "’26 PS Archives: Experiment, Fail, Repeat", sub: "@photoshop · 555 likes · Jan 22, 2026", plays: "130.2K", mp4: "/reels/2026/Photoshop-Archives/PS-Archives-Renee-Robyn-Experiment-Fail-Repeat_1.22.26.mp4", postUrl: "https://www.instagram.com/reel/DTyz50kkfNZ/" },
      { title: "’26 PS Archives: Renee Robyn’s Top Tools", sub: "@photoshop · 1.3K likes · Jan 5, 2026", plays: "181K", mp4: "/reels/2026/Photoshop-Archives/PS-Archives-Renee-Robyn-Top-Tools_1.5.26.mp4", postUrl: "https://www.instagram.com/reel/DTIwMzuiI57/" },
      { title: "’25 PS Archives: Renee Robyn on Harmonize", sub: "@photoshop · 973 likes · Dec 18, 2025", plays: "152.5K", mp4: "/reels/2025/Photoshop-Archives/PS-Archives-Renee-Robyn-Harmonize_12.18.25.mp4", postUrl: "https://www.instagram.com/reel/DSaSU5xjrBJ/" },
      // ===== THE 6 LONGFORM EPISODES (added Aug 10 2026) — WATCH-ONLY =====
      // His ruling tonight, verbatim: "all of the archives episodes that you
      // shared are mine, concpeted directed and produced." These are the full
      // YouTube episodes behind the cutdowns above, 27 to 61 minutes each. No
      // mp4 by design (see `watchOnly`): the row carries YouTube's own official
      // thumbnail and opens the episode there. View counts are verbatim from
      // HUNT-RESULTS §3's longform table, formatted to the site's K convention.
      // Subs follow the Miles-on-YouTube rows' shape ("YouTube · <date>") — that
      // is the house pattern for YouTube-sourced rows, and YouTube publishes no
      // like count in that data, so no likes segment is invented.
      // TITLES ARE DRAFTS from the guest names, flagged for his glance.
      { title: "’25 PS Archives Episode: Renee Robyn", sub: "YouTube · Dec 18, 2025", plays: "41.7K", landscape: true, runtime: "27:32", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Renee-Robyn.jpg", postUrl: "https://www.youtube.com/watch?v=brXMscxoJI4" },
      { title: "’25 PS Archives Episode: The Design Journey", sub: "YouTube · Oct 16, 2025", plays: "1.5K", landscape: true, runtime: "47:06", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Design-Journey.jpg", postUrl: "https://www.youtube.com/watch?v=KVAmneBxEqU" },
      { title: "’25 PS Archives Episode: John & Thomas Knoll", sub: "YouTube · Sep 11, 2025", plays: "3.6K", landscape: true, runtime: "1:01:08", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Knoll-Brothers.jpg", postUrl: "https://www.youtube.com/watch?v=rqf6vsFPYcg" },
      { title: "’25 PS Archives Episode: Jeff Schewe", sub: "YouTube · May 29, 2025", plays: "5.1K", landscape: true, runtime: "36:49", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Jeff-Schewe.jpg", postUrl: "https://www.youtube.com/watch?v=wQmtF3J0L2I" },
      { title: "’25 PS Archives Episode: Michael Shainblum", sub: "YouTube · Feb 27, 2025", plays: "3.2K", landscape: true, runtime: "29:08", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Michael-Shainblum.jpg", postUrl: "https://www.youtube.com/watch?v=13GWPb-c2Ec" },
      { title: "’25 PS Archives Episode: Joel Grimes", sub: "YouTube · Feb 19, 2025", plays: "5.6K", landscape: true, runtime: "28:41", thumb: "/thumbs/2025/Photoshop-Archives/PS-Archives-Ep-Joel-Grimes.jpg", postUrl: "https://www.youtube.com/watch?v=Q6xZoFSdEnw" },
      // ===== Dec 17 2026 FY26 additions: the Aug 2026 Product run and the Sep 2026 Rich Tu run =====
      // Tracker rows "FY26_Q3_Photoshop_CPro_Photoshop Archives Product_…" (16x9 Long, trailer, 9x16 cutdowns, Reel01) and
      // the Rich Tu rows (IG Reel 01/02 both point to DdjqQMKDj1k; Reel 03; Hero), T13 on every one (the playlist credit
      // above), Producer(s) naming Miles on every one. The episode is the 16x9 Long row (YouTube, Aug 17), watch-only with
      // a cover cut from the episode. Likes, dates and plays read from Instagram and YouTube via Apify, Dec 17 2026.
      // Titles DRAFT from each caption, flagged for his glance.
      { title: "’26 PS Archives: Russell Brown x Meredith Payne Stotzner", sub: "@photoshop · 514 likes · Aug 17, 2026", plays: "375.7K", mp4: "/reels/2026/Photoshop-Archives/Russell-Brown-Meredith-Payne-Stotzner-Trailer_8.17.26.mp4", postUrl: "https://www.instagram.com/reel/DcJU8HAAoss/" },
      { title: "’26 PS Archives: Wires and Cables Removal", sub: "@photoshop · 1.7K likes · Aug 18, 2026", plays: "500.3K", mp4: "/reels/2026/Photoshop-Archives/Wires-and-Cables-Removal_8.18.26.mp4", postUrl: "https://www.instagram.com/reel/DcMDzgDivqt/" },
      { title: "’26 PS Archives: This or That", sub: "@photoshop · 8.2K likes · Aug 19, 2026", plays: "1.9M", mp4: "/reels/2026/Photoshop-Archives/This-or-That_8.19.26.mp4", postUrl: "https://www.instagram.com/reel/DcOdeHSjomW/" },
      { title: "’26 PS Archives: Select Subject", sub: "@photoshop · 383 likes · Aug 20, 2026", plays: "84.1K", mp4: "/reels/2026/Photoshop-Archives/Select-Subject_8.20.26.mp4", postUrl: "https://www.instagram.com/reel/DcPGJmZAtM8/" },
      { title: "’26 PS Archives Episode: Meredith Payne Stotzner", sub: "YouTube · Aug 17, 2026", plays: "2.4K", landscape: true, runtime: "20:39", thumb: "/thumbs/2026/Photoshop-Archives/Photoshop-Selections-Meredith-Payne-Stotzner-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=EEQYA_lHckY" },
      { title: "’26 PS Archives: Rich Tu, Student to Professor", sub: "@photoshop · 876 likes · Sep 21, 2026", plays: "549.1K", mp4: "/reels/2026/Photoshop-Archives/Rich-Tu-Student-to-Professor_9.21.26.mp4", postUrl: "https://www.instagram.com/reel/DdjqQMKDj1k/" },
      { title: "’26 PS Archives: Rich Tu Found His Rhythm", sub: "@photoshop · 556 likes · Sep 23, 2026", plays: "184.1K", mp4: "/reels/2026/Photoshop-Archives/Rich-Tu-Found-His-Rhythm_9.23.26.mp4", postUrl: "https://www.instagram.com/reel/DdofgZeglzI/" },
      { title: "’26 PS Archives: Rich Tu’s PSD Files", sub: "@photoshop · 3.8K likes · Sep 24, 2026", plays: "733.3K", mp4: "/reels/2026/Photoshop-Archives/Rich-Tu-Episode_9.24.26.mp4", postUrl: "https://www.instagram.com/reel/DdrBJL4gZwg/" },
    ],
  },
  {
    // ===== Dec 17 2026 FY26 addition: Photoshop, Convert to Layers with Katrina Romulo =====
    // Tracker rows "FY26_Q3_Photoshop_CPro_Convert to Layers_Katrina Romulo_…" (16x9 Hero Episode, whose Live Links cell is
    // the YouTube URL below, and four 9x16 cutdowns), Producer(s): Jayson Oertel, Miles, MacKenzie Moring; no outside
    // partner listed. Its own series, so its own playlist. Likes, dates and plays read from Instagram and YouTube via
    // Apify, Dec 17 2026. Titles DRAFT from each caption; the episode title is YouTube's, shortened.
    event: "Convert to Layers",
    reels: [
      { title: "’26 Convert to Layers: Katrina Romulo", sub: "@photoshop · 2K likes · Oct 8, 2026", plays: "134.7K", mp4: "/reels/2026/Convert-to-Layers/Katrina-Romulo-Trailer_10.8.26.mp4", postUrl: "https://www.instagram.com/reel/DePjzsViYLi/" },
      { title: "’26 Convert to Layers: Making a Splash", sub: "@photoshop · 859 likes · Oct 13, 2026", plays: "115.3K", mp4: "/reels/2026/Convert-to-Layers/Katrina-Romulo-Making-a-Splash_10.13.26.mp4", postUrl: "https://www.instagram.com/reel/DecBPfpAfVq/" },
      { title: "’26 Convert to Layers: Matchboxes", sub: "@photoshop · 1.3K likes · Oct 15, 2026", plays: "71.5K", mp4: "/reels/2026/Convert-to-Layers/Katrina-Romulo-Matchboxes_10.15.26.mp4", postUrl: "https://www.instagram.com/reel/Defz2CGIE0W/" },
      { title: "’26 Convert to Layers: Made with Light", sub: "@photoshop · 481 likes · Oct 19, 2026", plays: "77K", mp4: "/reels/2026/Convert-to-Layers/Katrina-Romulo-Light_10.19.26.mp4", postUrl: "https://www.instagram.com/reel/Depvr1jCr5q/" },
      { title: "’26 Convert to Layers Episode: Katrina Romulo", sub: "YouTube · Oct 8, 2026", plays: "7.1K", landscape: true, runtime: "3:01", thumb: "/thumbs/2026/Convert-to-Layers/Katrina-Romulo-Episode-YT.jpg", postUrl: "https://www.youtube.com/watch?v=xxMeF7hhKrY" },
    ],
  },
  // ——— Personal / Off the Clock ———
  {
    event: "Miles Music Media",
    reels: [
      { title: "Happy 100th Birthday Miles Davis", sub: "@milesmusicmedia · 2.3K likes · Oct 15, 2026", plays: "29.8K", mp4: "/reels/2026/Miles-Music-Media/Happy-100th-Birthday-Miles-Davis_10.15.26.mp4", postUrl: "https://www.instagram.com/p/Deis9ytI0Fj/" },
      { title: "In Walked Bud", sub: "@milesmusicmedia · 1.6K likes · Apr 6, 2026", plays: "25.8K", mp4: "/reels/2026/Miles-Music-Media/In-Walked-Bud_4.6.26.mp4", postUrl: "https://www.instagram.com/p/DWxVESoDCR5/" },
      { title: "Ornithology", sub: "@milesmusicmedia · 1.2K likes · Apr 21, 2026", plays: "20.6K", mp4: "/reels/2026/Miles-Music-Media/Ornithology_4.21.26.mp4", postUrl: "https://www.instagram.com/p/DXaB8HAkn42/" },
      { title: "Joy Spring", sub: "@milesmusicmedia · 1.5K likes · Oct 20, 2026", plays: "20.6K", mp4: "/reels/2026/Miles-Music-Media/Joy-Spring_10.20.26.mp4", postUrl: "https://www.instagram.com/p/DeunR0CyfIH/" },
      { title: "Donna Lee", sub: "@milesmusicmedia · 1.3K likes · Feb 22, 2026", plays: "20K", mp4: "/reels/2026/Miles-Music-Media/Donna-Lee_2.22.26.mp4", postUrl: "https://www.instagram.com/p/DVDOzkiCOJ7/" },
      { title: "Sonny Rollins Tribute", sub: "@milesmusicmedia · 1.8K likes · May 26, 2026", plays: "19.5K", mp4: "/reels/2026/Miles-Music-Media/Dont-Forget-to-Follow-Milesmusicmedia_5.26.26.mp4", postUrl: "https://www.instagram.com/p/DYy-G16IFKZ/" },
      { title: "Confirmation", sub: "@milesmusicmedia · 1.1K likes · Mar 12, 2026", plays: "18.9K", mp4: "/reels/2026/Miles-Music-Media/Confirmation_3.12.26.mp4", postUrl: "https://www.instagram.com/p/DVxcAn_jWt3/" },
      { title: "Take the A Train", sub: "@milesmusicmedia · 906 likes · Oct 28, 2026", plays: "18K", mp4: "/reels/2026/Miles-Music-Media/Take-the-A-Train_10.28.26.mp4", postUrl: "https://www.instagram.com/p/DfCum2toWk_/" },
      { title: "Solar", sub: "@milesmusicmedia · 485 likes · Oct 14, 2026", plays: "17.3K", mp4: "/reels/2026/Miles-Music-Media/Solar_10.14.26.mp4", postUrl: "https://www.instagram.com/p/DegTA7MIVb3/" },
      { title: "Contrafacts", sub: "@milesmusicmedia · 824 likes · Apr 4, 2026", plays: "15.4K", mp4: "/reels/2026/Miles-Music-Media/Contrafacts_4.4.26.mp4", postUrl: "https://www.instagram.com/p/DWsh2AHCF1z/" },
      { title: "Miles Davis Might Be a Thief (Four)", sub: "@milesmusicmedia · 823 likes · Mar 5, 2026", plays: "13.1K", mp4: "/reels/2026/Miles-Music-Media/Miles-Davis-Might-Be-a-Thief_3.5.26.mp4", postUrl: "https://www.instagram.com/p/DVfdB5aDRDA/" },
      { title: "What's the Difference Between the", sub: "@milesmusicmedia · 860 likes · Mar 9, 2026", plays: "13.1K", mp4: "/reels/2026/Miles-Music-Media/Whats-the-Difference-Between-the_3.9.26.mp4", postUrl: "https://www.instagram.com/p/DVp_PjbiHwO/" },
      { title: "Now Watch Again What Color Was", sub: "@milesmusicmedia · 421 likes · May 2, 2026", plays: "7.3K", mp4: "/reels/2026/Miles-Music-Media/Now-Watch-Again-What-Color-was_5.2.26.mp4", postUrl: "https://www.instagram.com/p/DX03tWKORZB/" },
      { title: "Ornithology Was Written by a Trumpet", sub: "@milesmusicmedia · 367 likes · Apr 21, 2026", plays: "6.7K", mp4: "/reels/2026/Miles-Music-Media/Ornithology-was-Written-by-a-Trumpet_4.21.26.mp4", postUrl: "https://www.instagram.com/p/DXaBNKyEoDF/" },
      { title: "Guess Who I've Been Listening", sub: "@milesmusicmedia · 301 likes · May 29, 2026", plays: "5.8K", mp4: "/reels/2026/Miles-Music-Media/Guess-Who-Ive-Been-Listening_5.29.26.mp4", postUrl: "https://www.instagram.com/p/DY8JAhlvSX_/" },
      { title: "Miles Davis Might Be a Thief", sub: "@milesmusicmedia · 393 likes · Mar 4, 2026", plays: "5.7K", mp4: "/reels/2026/Miles-Music-Media/Miles-Davis-Might-Be-a-Thief_3.4.26.mp4", postUrl: "https://www.instagram.com/p/DVd7SiIlCid/" },
      { title: "Have You Ever Just Binged Research", sub: "@milesmusicmedia · 248 likes · Apr 12, 2026", plays: "5.2K", mp4: "/reels/2026/Miles-Music-Media/Have-You-Ever-Just-Binged-Research_4.12.26.mp4", postUrl: "https://www.instagram.com/p/DXBii0_DhKB/" },
      { title: "You Either Love the Tune or", sub: "@milesmusicmedia · 394 likes · Feb 23, 2026", plays: "5.1K", mp4: "/reels/2026/Miles-Music-Media/You-Either-Love-the-Tune-or_2.23.26.mp4", postUrl: "https://www.instagram.com/p/DVFcFplCAHW/" },
      { title: "Sonny Rollins to Pay Tribute Rest", sub: "@milesmusicmedia · 379 likes · May 27, 2026", plays: "4.6K", mp4: "/reels/2026/Miles-Music-Media/Sonny-Rollins-to-Pay-Tribute-Rest_5.27.26.mp4", postUrl: "https://www.instagram.com/p/DY0p3nZoWrp/" },
      { title: "Bruh First Time Playing a Transcription", sub: "@milesmusicmedia · 208 likes · May 25, 2026", plays: "4.4K", mp4: "/reels/2026/Miles-Music-Media/Bruh-First-Time-Playing-a-Transcription_5.25.26.mp4", postUrl: "https://www.instagram.com/p/DYxliOySZLr/" },
      { title: "Ear Training Is the Most Underrated", sub: "@milesmusicmedia · 87 likes · Mar 11, 2026", plays: "4.4K", mp4: "/reels/2026/Miles-Music-Media/Ear-Training-is-the-Most-Underrated_3.11.26.mp4", postUrl: "https://www.instagram.com/p/DVutESTiEm-/" },
      { title: "Happy Jazz History Month More to", sub: "@milesmusicmedia · 248 likes · Apr 2, 2026", plays: "4.1K", mp4: "/reels/2026/Miles-Music-Media/Happy-Jazz-History-Month-More-to_4.2.26.mp4", postUrl: "https://www.instagram.com/p/DWnr7lKiI15/" },
      { title: "Back in New York I Had", sub: "@milesmusicmedia · 114 likes · Mar 4, 2026", plays: "4K", mp4: "/reels/2026/Miles-Music-Media/Back-in-New-York-I-Had_3.4.26.mp4", postUrl: "https://www.instagram.com/p/DVc0W4SCFnI/" },
      { title: "Confirmation Is a Beast but Hopefully", sub: "@milesmusicmedia · 301 likes · Mar 14, 2026", plays: "4K", mp4: "/reels/2026/Miles-Music-Media/Confirmation-is-a-Beast-but-Hopefully_3.14.26.mp4", postUrl: "https://www.instagram.com/p/DV2e_-DiJf7/" },
    ],
  },
  {
    // Sep 22 2026: UC's College Tour episode segment (YouTube, 3:50). Watch-only
    // row: official YouTube thumbnail, opens on YouTube. 1,152 views seen Sep 22.
    event: "The College Tour",
    reels: [
      { title: "The College Tour: University of Cincinnati", sub: "YouTube · Feb 17, 2022", plays: "1.2K", landscape: true, thumb: "/thumbs/2022/College-Tour/College-Tour-UC_2.17.22.jpg", postUrl: "https://www.youtube.com/watch?v=d4TIPsFDl5I" },
    ],
  },
  {
    event: "Miles.Spearman",
    reels: [
      { title: "Behind the Product", sub: "@miles.spearman · 21 likes · Jul 3, 2026", plays: "287", mp4: "/reels/2026/Behind-the-Vision/Behind-the-Vision_7.3.26.mp4", postUrl: "https://www.instagram.com/reel/DaVOW5YB-nb/" },
    ],
  },
  {
    // "Miles Music & Media" YouTube channel (UCIcilFbIwXOdH1bYFoF632Q) — the
    // 12 highest-viewed of the 41 videos clearing 2K views (harvested Jul 6
    // via yt-dlp, exact public counts). Remaining 29 listed in the handoff.
    event: "Miles on YouTube",
    reels: [
      { title: "Trying Out My First Marching Band Meme", sub: "YouTube · Feb 9, 2024", plays: "12.2K", mp4: "/reels/2024/Miles-on-YouTube/Marching-Band-Meme.mp4", postUrl: "https://www.youtube.com/watch?v=s2zRgn_c8nE" },
      { title: "Play THIS if You Want to Sound Good in Jazz", sub: "YouTube · Jan 28, 2024", plays: "11.6K", mp4: "/reels/2024/Miles-on-YouTube/Play-This-Sound-Good-Jazz.mp4", postUrl: "https://www.youtube.com/watch?v=hAA_rZcaOYI" },
      { title: "Play THIS Lick if You Want to Sound Good in Jazz", sub: "YouTube · Apr 11, 2024", plays: "11.5K", mp4: "/reels/2024/Miles-on-YouTube/Play-This-Lick-Sound-Good-Jazz.mp4", postUrl: "https://www.youtube.com/watch?v=bPA8Br0JBCM" },
      { title: "POV: Your Trumpet Lips Are Feeling Good", sub: "YouTube · Mar 5, 2024", plays: "10.1K", mp4: "/reels/2024/Miles-on-YouTube/POV-Trumpet-Lips.mp4", postUrl: "https://www.youtube.com/watch?v=-uUmEoFVeFI" },
      { title: "Day 12 of Testing My High Range on Trumpet", sub: "YouTube · Mar 22, 2024", plays: "8.6K", mp4: "/reels/2024/Miles-on-YouTube/Day-12-High-Range.mp4", postUrl: "https://www.youtube.com/watch?v=zwae6cauLlU" },
      { title: "Play THIS if You Sound Good in Jazz Pt 3", sub: "YouTube · Mar 10, 2024", plays: "8.5K", mp4: "/reels/2024/Miles-on-YouTube/Play-This-Sound-Good-Jazz-Pt3.mp4", postUrl: "https://www.youtube.com/watch?v=v69bdadlUJY" },
      { title: "How to SOLO Over Autumn Leaves | Full Jazz Improvisation Lesson", sub: "YouTube · Mar 11, 2024", plays: "7.5K", landscape: true, mp4: "/reels/2024/Miles-on-YouTube/Autumn-Leaves-Improv-Lesson.mp4", postUrl: "https://www.youtube.com/watch?v=Oq86rsWwyzU" },
      { title: "Day 7 of Testing My High Range on Trumpet", sub: "YouTube · Mar 15, 2024", plays: "7.1K", mp4: "/reels/2024/Miles-on-YouTube/Day-7-High-Range.mp4", postUrl: "https://www.youtube.com/watch?v=YPkEz-51QzY" },
      { title: "How to Solo Over “Take the A-Train” | Full Jazz Improvisation Lesson", sub: "YouTube · Feb 6, 2024", plays: "6.9K", landscape: true, mp4: "/reels/2024/Miles-on-YouTube/A-Train-Improv-Lesson.mp4", postUrl: "https://www.youtube.com/watch?v=NCzKGl8uunU" },
      { title: "Funkytown / I Got You (Lucky Chops)", sub: "YouTube · Dec 1, 2018", plays: "6.6K", landscape: true, mp4: "/reels/2024/Miles-on-YouTube/Funkytown-Lucky-Chops.mp4", postUrl: "https://www.youtube.com/watch?v=gIKN0Ddz4F4" },
      { title: "There Will Never Be Another You", sub: "YouTube · Feb 5, 2024", plays: "6.3K", mp4: "/reels/2024/Miles-on-YouTube/There-Will-Never-Be-Another-You.mp4", postUrl: "https://www.youtube.com/watch?v=G9UHGABsRhU" },
      { title: "Play This Jazz Lick in Your Next Solo", sub: "YouTube · Feb 5, 2024", plays: "5.6K", mp4: "/reels/2024/Miles-on-YouTube/Play-This-Lick-Next-Solo.mp4", postUrl: "https://www.youtube.com/watch?v=501sl93NYy0" },
    ],
  },
];

// Miles's four TYPE buckets (confirmed Aug 7 2026) — every playlist belongs to
// exactly one. Supersedes the old 3-library split (Events / In-House / Off The
// Clock): Brand Partnerships is now its own type, and it is built to grow.
const BUCKET_OF = {
  // Event Coverage — the on-location event runs
  "’24 MAX Miami": "Event Coverage", "’25 MAX LA": "Event Coverage", "’25 MAX London": "Event Coverage",
  "’25 Summit Vegas": "Event Coverage", "’24 NAB Vegas": "Event Coverage", "’25 NAB Vegas": "Event Coverage", "’26 NAB Vegas": "Event Coverage",
  "’24 IBC Amsterdam": "Event Coverage", "’25 IBC Amsterdam": "Event Coverage", "’26 Summit": "Event Coverage",
  // In-House Production — evergreen producing, employee/always-on, side projects
  "Employee Spotlights: Season 1": "In-House Production", "Employee Spotlights: Season 2": "In-House Production", "Employee Spotlights: Season 3": "In-House Production",
  "Artist Spotlights": "In-House Production", "Always-On": "In-House Production", "Photoshop Archives": "In-House Production",
  "Adobe MAX Product Demos": "In-House Production", "’25 MAX Customer Stories": "In-House Production",
  // Nov 1 2026: Adobe For All is an internal Adobe event, so it files with the internal work
  // (Intern Day lives in Always-On here), not the commercial trade-show runs. Default, his veto.
  "’26 Adobe For All": "In-House Production",
  "You Asked We Answered Creative Cloud Series": "In-House Production", // Nov 4 2026: the 12 YAWA pieces, Producer
  // Dec 17 2026 FY26 additions (defaults, his veto): two in-house series.
  "The Brief: Season 2": "In-House Production", "Convert to Layers": "In-House Production",
  // Dec 17 2026: '26 MAX is an on-location event run, the same bucket as every other MAX.
  "’26 MAX Miami": "Event Coverage",
  // Dec 17 2026: a partnership, the same bucket as Adobe × NFL.
  "Adobe × Parsons": "Brand Partnerships",
  // Brand Partnerships — the NWSL/O'Hara playlist plus the NFL partnership.
  // More reels land here later; the group grows, no placeholder rows.
  "Brand Partnerships": "Brand Partnerships", "Adobe × NFL": "Brand Partnerships",
  // Nov 7 2026: Miles, "Partnerships include The College Tour , Taco Bell"
  "Side Projects": "Brand Partnerships",
  // Nov 7 2026: Miles, "Partnerships include The College Tour , Taco Bell"
  "The College Tour": "Brand Partnerships",
  // Off the Clock — unchanged
  "Miles Music Media": "Off the Clock", "Miles.Spearman": "Off the Clock", "Miles on YouTube": "Off the Clock",
};
const BUCKET_ORDER = ["Event Coverage", "In-House Production", "Brand Partnerships", "Off the Clock"];
// Oct 6 2026 cross-check: the same category read "Commercial Event Coverage" on the
// home page, "ON LOCATION" on the timeline and "Event Coverage" in the playlist.
// One display name per bucket now, the home page's (What I Do rows), and every
// surface prints it. The bucket keys above stay the data; only the label is shared.
const TYPE_LABEL = { "Event Coverage": "Event Coverage", "In-House Production": "In-House Productions", "Brand Partnerships": "Brand Partnerships", "Off the Clock": "Off the Clock" };
const typeLabel = (b) => TYPE_LABEL[b] || b;
const bucketSlug = (b) => b.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Bucket order first, most recent projects first within each (Miles's call).
// Off the Clock keeps his authored order: Miles Music Media, then Miles.Spearman.
// A bare year ("2026") is ISO to Date.parse: Jan 1 UTC, which is Dec 31 of the year before in US time.
// Year-only subs count for the year and for order, and stay out of the posting window (reelDay).
const subDate = (r) => (r.sub.split(" · ").pop() || "").trim();
const reelDate = (r) => { const s = subDate(r); return /^\d{4}$/.test(s) ? new Date(+s, 0, 1).getTime() : (Date.parse(s) || 0); };
const reelDay = (r) => /^\d{4}$/.test(subDate(r)) ? 0 : reelDate(r);
// Sep 22 2026, Miles: the "Making B2B Social Friendly" pinned playlist is out; retired for good Oct 11 2026 (spec parked in research/PARKED-2026-10-11-b2b-playlist-spec.md).
portfolio.sort((a, b) => {
  const la = BUCKET_ORDER.indexOf(BUCKET_OF[a.event]), lb = BUCKET_ORDER.indexOf(BUCKET_OF[b.event]);
  if (la !== lb) return la - lb;
  if (BUCKET_OF[a.event] === "Off the Clock") return 0; // authored order
  return Math.max(...b.reels.map(reelDate)) - Math.max(...a.reels.map(reelDate));
});

// Derived stats (computed from the data above, never hand-typed)
const fmtWindow = (ev) => {
  const ds = ev.reels.map(reelDay).filter(Boolean);
  if (!ds.length) return "";
  const a = new Date(Math.min(...ds)), b = new Date(Math.max(...ds));
  const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (a.getTime() === b.getTime()) return `${md(a)}, ${a.getFullYear()}`;
  if (a.getFullYear() === b.getFullYear()) return `${md(a)} – ${md(b)}, ${a.getFullYear()}`;
  return `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}`;
};
const eventStats = portfolio.map((ev, i) => {
  const top = [...ev.reels].sort((a, b) => playsNum(b.plays) - playsNum(a.plays))[0];
  return {
    ...ev, idx: i,
    cover: thumbOf(top), // playlist art = frame from its top-played reel
    role: EVENT_ROLES[ev.event] || "",
    totalPlays: ev.reels.reduce((s, r) => s + playsNum(r.plays), 0),
    window: fmtWindow(ev), // posting window, derived from reel dates only
  };
});
const TOTAL_REELS = portfolio.reduce((s, ev) => s + ev.reels.length, 0);
const TOTAL_PLAYS = eventStats.reduce((s, ev) => s + ev.totalPlays, 0);
// Likes live inside each reel's sub string ("· 1.8K likes ·") — derived, never typed
const likesNum = (sub) => { const m = sub.match(/([\d.]+K|[\d.]+M|\d+) likes/i); return m ? playsNum(m[1]) : 0; };
const TOTAL_LIKES = portfolio.reduce((s, ev) => s + ev.reels.reduce((a, r) => a + likesNum(r.sub), 0), 0);

// ===== #/work shelves (Nov 7 2026) =====
// Sorted by what the work IS, the way Wheaton, Tyler and Herman sort theirs.
// Role stays a credit on every row (CreditChip + the role line) and in the Feed.
// Miles, Jul 19 2026: "Commercial , Events , In-House Productions, Hosting/Creative Direction".
// Four kind shelves from BUCKET_OF/TYPE_LABEL plus Hosting, the one role shelf.
// (Until Nov 7 2026 #/work grouped by role through ROLE_CLASS_OF: Cut by Me,
// Hosted on Camera, Produced, In-House Series, Off the Clock. The undo tag keeps
// that code. Old slugs such as #/work/hosted-on-camera miss the shelf lookup and
// routeFromHash falls back to the #/work grid, never a 404.)
// A playlist with no BUCKET_OF line throws at module load and
// scripts/check-kind-map.mjs fails `npm run build` with the same name.
const SHELF_HOSTING = "Hosting"; // same label as the Feed door he approved Oct 11 2026
// Chapter names (Nov 27 2026, Miles: replace marketing campaigns with
// "Campaigns / Franchises" and Event Coverage with "Event Coverage / Hosting";
// create a new one, "Edits"). Only the CHAPTER names change: the playlist TYPE
// "Event Coverage" (BUCKET_OF, the timeline, the Feed doors) and Hosting's own
// "Event Coverage" sub-group keep their words.
const CH_EC = "Event Coverage / Hosting";
const CH_CAMPAIGNS = "Campaigns / Franchises";
const SHELF_EDITS = "Edits"; // role chapter since Nov 29 2026 (ROLE_CHAPTERS, By role view)
// ===== Tyler build (Nov 20 2026): #/work chapters = campaigns =====
// Every playlist names its chapter here, one line each. scripts/check-kind-map.mjs
// checks this map against portfolio the same way it checks BUCKET_OF, so a new
// playlist with no chapter fails `npm run build`. BUCKET_OF stays: the timeline,
// the Feed doors and the Off the Clock fence still read it.
const CHAPTER_OF = {
  "’24 MAX Miami": CH_EC,
  "’25 MAX LA": CH_EC,
  "’25 MAX London": CH_EC,
  "’25 Summit Vegas": CH_EC,
  "’26 Summit": CH_EC,
  "’24 NAB Vegas": CH_EC,
  "’25 NAB Vegas": CH_EC,
  "’26 NAB Vegas": CH_EC,
  "’24 IBC Amsterdam": CH_EC,
  "’25 IBC Amsterdam": CH_EC,
  "Employee Spotlights: Season 1": CH_CAMPAIGNS,
  "Employee Spotlights: Season 2": CH_CAMPAIGNS,
  "Employee Spotlights: Season 3": CH_CAMPAIGNS,
  "Artist Spotlights": CH_CAMPAIGNS,
  "You Asked We Answered Creative Cloud Series": CH_CAMPAIGNS,
  "Always-On": "In-House Productions",
  "Photoshop Archives": CH_CAMPAIGNS,                // Nov 27 2026: his campaign list ends "Phtoshop Archives"
  "Adobe MAX Product Demos": "In-House Productions",
  "’25 MAX Customer Stories": "In-House Productions",
  "’26 Adobe For All": "In-House Productions",
  "Brand Partnerships": "In-House Productions",
  "Adobe × NFL": "In-House Productions",
  // Dec 17 2026 FY26 additions (defaults, his veto): MAX with the other events, the two series with the campaigns,
  // Parsons with the one-off productions beside Adobe × NFL.
  "’26 MAX Miami": CH_EC,
  "The Brief: Season 2": CH_CAMPAIGNS,
  "Convert to Layers": CH_CAMPAIGNS,
  "Adobe × Parsons": "In-House Productions",
  "Side Projects": "Brand Collabs",
  "The College Tour": "Brand Collabs",
  "Miles Music Media": "Off the Clock",
  "Miles.Spearman": "Off the Clock",
  "Miles on YouTube": "Off the Clock",
};
// The chapter names, in no order (the page sorts them by plays). Edits is the
// a role chapter since Nov 29 2026 (ROLE_CHAPTERS); the last two always sit at the end.
// Hosting merged into Event Coverage / Hosting (Nov 27 2026, Miles: "hosting own chapter its goign to merge just because the manorith of my hosting is events"):
// the hosted events already sit there by year and his other two hosting groups
// (hostedSections) follow them; #/work/hosting redirects.
// Regroup (Nov 26 2026, Miles): MAX, Summit, NAB and IBC fold into Event Coverage;
// the one-off productions (Brand Partnerships, Adobe × NFL) join In-House
// Productions; Talent Spotlights and You Asked We Answered become Marketing
// Campaigns. Old chapter slugs redirect (OLD_CHAPTER_SLUGS, near the router).
// Renamed Nov 27 2026: Event Coverage / Hosting (CH_EC), Campaigns / Franchises
// (CH_CAMPAIGNS); Edits added.
// Nov 29 2026 (C-58): Edits left this list for the By role view (ROLE_CHAPTERS).
const CHAPTER_NAMES = [CH_EC, "In-House Productions", CH_CAMPAIGNS, "Brand Collabs", "Off the Clock"];
const CHAPTER_TAIL = ["Brand Collabs", "Off the Clock"];
// Row-level moves (the playlist rows themselves stay where they are in portfolio).
// section = the event header the row sits under inside its new chapter. A section
// that names an existing playlist joins it; any other name is its own section.
const ROW_CHAPTER = {
  "’25 MAX: Navin’s Coolest Job": { chapter: CH_CAMPAIGNS, section: "Sarah & Navin" },
  "’25 MAX: Sarah Shen’s Coolest Job": { chapter: CH_CAMPAIGNS, section: "Sarah & Navin" },
  "Coolest Job: Eric": { chapter: CH_EC, section: "’25 MAX LA" },
  "Coolest Job: Tongyu": { chapter: CH_EC, section: "’25 MAX LA" },
  "San Jose Semaphore": { chapter: "In-House Productions", section: "San Jose Semaphore" },
  "Cracking the Semaphore Code": { chapter: "In-House Productions", section: "San Jose Semaphore" },
};
const SECTION_NOTES = { "San Jose Semaphore": "Standalone, not part of a campaign." };
// Tyler build pass 2 (Nov 20 2026) folded '25 MAX London into '25 MAX LA as one
// "’25 MAX" section. Reversed Nov 30 2026, Miles: "we neeed to separate '25 MAX LA
// from '25 MAX London". Each is its own campaign again, under its own name. The
// merge machinery stays, empty, in case a merge is wanted later.
const SECTION_MERGE = {};
const SECTION_TITLES = {
  "Brand Partnerships": "Adobe × Partners", // Dec 11 2026, Miles approved the rename (display only; the key stays)
};
// Row order inside a section, top to bottom. head null = loose rows, no header.
// Each pattern is a substring of a reel title; a row takes the first match.
const SECTION_GROUPS = {
  "’25 MAX LA": [
    [null, ["Project Trace Erase", "Day in the Life"]],
    ["Coolest Job Series", ["Firefly Feature", "Coolest Job: Eric", "Coolest Job: Tongyu"]],
    ["Creator Assignments", ["Mark Rober", "Jessica Williams", "James Gunn"]],
    ["Acrobat Booth", ["’25 MAX: Acrobat Booth", "PDF Spaces"]],
  ],
};
// Reorders a section's rows by SECTION_GROUPS and returns heads[n] = the header
// that opens before row n (only on a group's first row). Unmatched rows go last, loose.
const groupSection = (event, reels) => {
  const spec = SECTION_GROUPS[event];
  if (!spec) return { reels, heads: [] };
  const used = new Set(), out = [], heads = [];
  for (const [head, pats] of spec) {
    let first = true;
    for (const p of pats) for (const r of reels) {
      if (used.has(r) || !r.title.includes(p)) continue;
      used.add(r);
      if (first && head) heads[out.length] = head;
      first = false;
      out.push(r);
    }
  }
  for (const r of reels) if (!used.has(r)) out.push(r);
  return { reels: out, heads };
};
{
  for (const v of Object.values(CHAPTER_OF)) if (!CHAPTER_NAMES.includes(v)) throw new Error(`CHAPTER_OF names unknown chapter "${v}".`);
  for (const ev of portfolio) if (!CHAPTER_OF[ev.event]) throw new Error(`CHAPTER_OF has no entry for playlist "${ev.event}".`);
}

const kindOf = (ev) => {
  const b = BUCKET_OF[ev.event];
  if (!b) throw new Error(`BUCKET_OF has no entry for playlist "${ev.event}". Add one in src/Portfolio.jsx.`);
  return b;
};
// Reverse check: no stale or misspelled key. Runs once at module load.
{
  const names = new Set(portfolio.map(ev => ev.event));
  for (const k of Object.keys(BUCKET_OF)) {
    if (!names.has(k)) throw new Error(`BUCKET_OF names "${k}", which is not a playlist in portfolio.`);
  }
}

// Hosting is a MIRROR shelf (the Cut by Me pattern above), holding only the reels
// Miles hosted. "Hosted" = reelRoleTabs(r)[3], the same test the Feed's Hosting
// door runs, so the site has one definition.
// Sub-groups (Nov 26 2026): Miles's three, in his order, his intros verbatim
// (spec §5). Derived from the tags, never hand-picked: Event Coverage = a hosted
// row whose chapter is Event Coverage (ROW_CHAPTER moves count); Talent & Creative
// = outside it, with the Concept/Script code; Talent Only = every other hosted
// row (one with D/P/E but no Concept/Script lands here too). A section (one event,
// same header and merge rules as its chapter page) renders under each sub-group
// that holds at least one of its hosted rows, rows filtered to that sub-group.
// Order: Event Coverage by year then first post (its chapter's order), the other
// two by plays.
// LAZY on purpose: reelRoleTabs is a const defined further down this file, and
// calling it at module load is a TDZ ReferenceError in the browser that
// `vite build` does not catch. Built on first use, from a component or route.
const HOSTED_GROUPS = [
  ["Event Coverage", "I was the creative, the director, and producer on the videos, while also hosting."],
  ["Talent & Creative", "I was the creative behind the videos you are seeing below. That means I created several concepts, got buy in, and happen to also to be the host of the videos."],
  ["Talent Only", "Give me a script and a brief and I'll read it."],
];
const hostedGroupOf = (r) => chapterOfReel(r) === CH_EC ? "Event Coverage" : reelRoleTabs(r)[0] ? "Talent & Creative" : "Talent Only";
let _hostedSections = null;
const hostedSections = () => {
  if (_hostedSections) return _hostedSections;
  const secs = new Map(); // "group|section" -> {group, base, reels}
  for (const ev of eventStats) for (const r of ev.reels) {
    if (!reelRoleTabs(r)[3]) continue;
    const mv = ROW_CHAPTER[r.title];
    const section = mv ? mv.section : SECTION_MERGE[ev.event] || ev.event;
    const group = hostedGroupOf(r);
    const k = `${group}|${section}`;
    if (!secs.has(k)) {
      const own = eventStats.find(e => e.event === section);
      const base = own || { ...ev, event: section, homeEvent: ev.event, role: "" };
      secs.set(k, { group, base: SECTION_TITLES[section] ? { ...base, title: SECTION_TITLES[section] } : base, reels: [] });
    }
    secs.get(k).reels.push(r);
  }
  const all = [...secs.values()].map(x => {
    const g = groupSection(x.base.event, x.reels);
    return { ...sectionStats(x.base, g.reels), heads: g.heads, subgroup: x.group };
  });
  return (_hostedSections = HOSTED_GROUPS.flatMap(([name, intro]) => {
    const list = all.filter(p => p.subgroup === name);
    list.sort(name === "Event Coverage"
      ? (a, b) => eventYear(a) - eventYear(b) || firstPost(a) - firstPost(b)
      : (a, b) => b.totalPlays - a.totalPlays);
    return list.map(p => ({ ...p, subgroupIntro: intro }));
  }));
};
// ===== BY ROLE (Nov 29 2026, C-58) =====
// Miles: "also i need one, Shot / Videography / Creative Direction / Production / Edits / Directing / Shooting / idk have somebody think through it".
// Spec SPEC-2026-11-29-role-chapters.md, defaults: Directing folds into Creative
// Direction, Shooting into Shot / Videography, no Hosting row, Edits moves here.
// A video counts when its own tag OR his role line (the playlist's, or the
// video's own) names the role, the rule the playlist matrix already uses. Every
// role chapter is a mirror: its rows live in a project chapter too. Sections =
// the section each row sits in on its own chapter, by plays. No intros until he
// writes them. Lazy for the same TDZ reason as Hosting.
const roleLineOf = (r) => `${EVENT_ROLES[(REEL_HOME.get(r) || {}).event] || ""} ${r.role || ""}`;
const ROLE_CHAPTERS = [
  ["Creative Direction", (r, line) => reelRoleTabs(r)[2] || /direct/i.test(line)],
  ["Production", (r, line) => reelRoleTabs(r)[1] || /\bproduce[rd]\b/i.test(line)],
  ["Shot / Videography", (r, line) => /\bshot\b|\bshooter\b/i.test(line)],
  [SHELF_EDITS, (r, line) => reelRoleTabs(r)[4] || /\bedit(ed|or)\b/i.test(line)],
];
const ROLE_CHAPTER_NAMES = ROLE_CHAPTERS.map(([n]) => n);
// Nov 30 2026, Miles: "also, we should make sure that the videography one shows up.
// We will need to showcase a couple new videos coming later this month."
// Shot / Videography also sits on the default #/work view (card + tile row), not
// only behind the By role switch. NEW VIDEOS: add the reel to its playlist in
// `portfolio` with a role line that says "Shot" (his words), plus `pin: true`.
// A pinned reel leads its tiles on #/work and its section leads the chapter page.
// No pinned reels = nothing changes on the site.
const SHELF_SHOT = "Shot / Videography";
const isPinned = (r) => !!(r && r.pin);
const pinFirst = (a, b) => isPinned(b) - isPinned(a);
const _roleSections = {};
const roleSections = (name) => {
  if (_roleSections[name]) return _roleSections[name];
  const test = ROLE_CHAPTERS.find(([n]) => n === name)[1];
  const secs = new Map(); // section -> {base, reels}
  for (const ev of eventStats) for (const r of ev.reels) {
    // Nov 29 2026, Miles: "also the edits doesnt include the trevor noah video and alysa liu".
    // His playlist-level Edited word (MATRIX_OVERRIDES) counts for Edits too.
    if (!test(r, roleLineOf(r)) && !(name === SHELF_EDITS && (MATRIX_OVERRIDES[ev.event] || {}).Edited)) continue;
    const mv = ROW_CHAPTER[r.title];
    const section = mv ? mv.section : SECTION_MERGE[ev.event] || ev.event;
    if (!secs.has(section)) {
      const own = eventStats.find(e => e.event === section);
      const base = own || { ...ev, event: section, homeEvent: ev.event, role: "" };
      secs.set(section, { base: SECTION_TITLES[section] ? { ...base, title: SECTION_TITLES[section] } : base, reels: [] });
    }
    secs.get(section).reels.push(r);
  }
  return (_roleSections[name] = [...secs.values()]
    .map(x => { const g = groupSection(x.base.event, x.reels); return { ...sectionStats(x.base, g.reels), heads: g.heads }; })
    // Nov 29 2026, Miles (Edits): "it should be organized in that way" (read: by year, like
    // Campaigns / Franchises). Newest year first, plays inside a year. Other role chapters: by plays.
    // Nov 30 2026, Miles: "the milesmusicmedia section should be ... at the bottom when you tap into edits".
    .sort((a, b) => (a.reels.some(isPinned) ? 0 : 1) - (b.reels.some(isPinned) ? 0 : 1) || (name === SHELF_EDITS && ((isMMM(a) - isMMM(b)) || (eventYear(b) - eventYear(a)))) || (b.totalPlays - a.totalPlays)));
};
const isMMM = (sec) => sec.reels.some(r => /@milesmusicmedia/.test(r.sub || "")) ? 1 : 0;

// Shelf-level stats for the #/work grid. Every number DERIVED from the same
// rows the player uses, never hand-typed. Card art follows the playlist-cover
// rule: the real frame from the shelf's top-played reel, never emoji/stock.
// Lazy for the same TDZ reason as hostedSections.
// Tyler build (Nov 20 2026): the shelves ARE the campaign chapters now. Same
// object shape as before ({name, slug, playlists, mirror, reelCount, totalPlays,
// cover}) so BucketCard, roleRosters and BucketPage keep working unchanged.
const REEL_HOME = new Map(eventStats.flatMap(ev => ev.reels.map(r => [r, ev])));
const chapterOfReel = (r) => (ROW_CHAPTER[r.title] || {}).chapter || CHAPTER_OF[(REEL_HOME.get(r) || {}).event];
const sectionStats = (base, reels) => {
  const top = [...reels].sort((a, b) => playsNum(b.plays) - playsNum(a.plays))[0];
  return { ...base, reels, cover: top ? thumbOf(top) : base.cover,
    totalPlays: reels.reduce((s, r) => s + playsNum(r.plays), 0), window: fmtWindow({ reels }) };
};
// Sub-header tier inside a chapter (Nov 26 2026). Event Coverage: the year, read
// from the playlist key ("’24 ..." is 2024), oldest first (Miles: "chronological"),
// then each event's first post date inside the year. Never hand-ordered.
// Campaigns / Franchises (Nov 27 2026, Miles: "portfolio by campaign yes once you
// tal into campaign . and it will then be organized by year", then "YAWA will be up
// on top,", "Be You Talent Spotlight Season 5 will be below with each season
// separating", "Coolest Job", "Phtoshop Archives"): his four families in his order.
// Inside a family, newest year first, then newest first post; the seasons stay
// together (each its own block, newest season first) ahead of Artist Spotlights.
// The site has Seasons 1 to 3 and the codename stays private (Miles Jul 4), so the
// family label stays "Talent Spotlights". The hosting groups (hostedSections) carry
// their own sub-groups onto Event Coverage / Hosting, after the years.
// Dec 17 2026: The Brief and Convert to Layers added (The Brief first: his proudest production, per his deck notes).
const SUBGROUP_ORDER = { [CH_CAMPAIGNS]: ["The Brief", "You Asked We Answered", "Talent Spotlights", "Coolest Job", "Photoshop Archives", "Convert to Layers"] };
const SUBGROUP_OF = {
  "The Brief: Season 2": "The Brief",
  "Convert to Layers": "Convert to Layers",
  "Employee Spotlights: Season 1": "Talent Spotlights",
  "Employee Spotlights: Season 2": "Talent Spotlights",
  "Employee Spotlights: Season 3": "Talent Spotlights",
  "Artist Spotlights": "Talent Spotlights",
  "Sarah & Navin": "Coolest Job",
  "You Asked We Answered Creative Cloud Series": "You Asked We Answered",
  "Photoshop Archives": "Photoshop Archives",
};
{
  for (const [k, v] of Object.entries(CHAPTER_OF)) if (v === CH_CAMPAIGNS && !SUBGROUP_OF[k]) throw new Error(`SUBGROUP_OF has no sub-header for "${k}".`);
  for (const mv of Object.values(ROW_CHAPTER)) if (mv.chapter === CH_CAMPAIGNS && !SUBGROUP_OF[mv.section]) throw new Error(`SUBGROUP_OF has no sub-header for "${mv.section}".`);
}
// A section's year: its playlist key (a row-moved section reads its home playlist's).
const eventYear = (sec) => {
  const m = /^’(\d\d)\s/.exec(sec.homeEvent || sec.event);
  if (m) return 2000 + Number(m[1]);
  const ds = sec.reels.map(reelDate).filter(Boolean);
  return ds.length ? new Date(Math.min(...ds)).getFullYear() : 0;
};
// First post date of a section's own rows. Rows merged in (’25 MAX London) or
// moved in (Coolest Job) don't count, so ’25 MAX keeps the LA date.
const firstPost = (sec) => {
  const own = sec.reels.filter(r => (REEL_HOME.get(r) || {}).event === sec.event);
  const ds = (own.length ? own : sec.reels).map(reelDate).filter(Boolean);
  return ds.length ? Math.min(...ds) : Infinity;
};
// "each season separating": the numbered seasons sort as one run, ahead of the
// family's other playlists, so a newer non-season playlist can't split them.
const seasonRank = (sec) => (/: Season \d+$/.test(sec.event) ? 0 : 1);
const subgroupOf = (chapter, sec) =>
  chapter === CH_EC ? String(eventYear(sec))
  : chapter === CH_CAMPAIGNS ? SUBGROUP_OF[sec.event] || null
  : null;
// Dec 11 2026, Miles: "the customer stories are not showing up anymore on my portfolio,
// I need to show ase those they were at my MAX 2025", then "the one i added to my email
// and the customer stories ones need to be added." Nothing was deleted: LinkedIn posts
// carry no play count, so the plays sort dropped both sections (the customer stories, and
// the exec thought leadership videos inside Adobe MAX Product Demos) to the foot of the
// chapter page and kept them out of the #/work tiles. A section named here leads its
// chapter page, in this order; the rest keep the plays sort. The first one also puts its
// first two videos on the chapter's first two #/work tiles.
const SECTION_LEAD = { "In-House Productions": ["’25 MAX Customer Stories", "Adobe MAX Product Demos"] };
const leadRank = (chapter, event) => { const l = SECTION_LEAD[chapter] || [], i = l.indexOf(event); return i < 0 ? l.length : i; };
{
  for (const [ch, list] of Object.entries(SECTION_LEAD)) for (const e of list) if (CHAPTER_OF[e] !== ch) throw new Error(`SECTION_LEAD: "${e}" is not a playlist in "${ch}".`);
}
let _shelfStats = null;
const shelfStats = () => {
  if (_shelfStats) return _shelfStats;
  const secs = {}; // chapter -> [{base, reels}]
  for (const ev of eventStats) {
    const ch = CHAPTER_OF[ev.event];
    const keep = ev.reels.filter(r => !ROW_CHAPTER[r.title]);
    (secs[ch] = secs[ch] || []).push({ base: ev, reels: keep });
  }
  for (const ev of eventStats) for (const r of ev.reels) {
    const mv = ROW_CHAPTER[r.title];
    if (!mv) continue;
    const list = (secs[mv.chapter] = secs[mv.chapter] || []);
    let sec = list.find(x => x.base.event === mv.section);
    if (!sec) list.push(sec = { base: { ...ev, event: mv.section, homeEvent: ev.event, role: "" }, reels: [] });
    sec.reels.push(r);
  }
  for (const [from, into] of Object.entries(SECTION_MERGE)) {
    const list = secs[CHAPTER_OF[into]] || [];
    const src = list.find(x => x.base.event === from), dst = list.find(x => x.base.event === into);
    if (!src || !dst) continue;
    dst.reels.push(...src.reels);
    list.splice(list.indexOf(src), 1);
  }
  // Nov 27 2026, Miles: "portfolio off the clock keep to 15". The 15 most-played videos
  // across the chapter stay, each playlist keeping its authored order; a playlist left
  // empty drops (the filter in the map below).
  {
    const otc = secs["Off the Clock"] || [];
    const keep = new Set(otc.flatMap(x => x.reels).sort((a, b) => playsNum(b.plays) - playsNum(a.plays)).slice(0, 15));
    for (const x of otc) x.reels = x.reels.filter(r => keep.has(r));
  }
  for (const list of Object.values(secs)) for (const x of list) {
    const g = groupSection(x.base.event, x.reels);
    x.reels = g.reels; x.heads = g.heads;
    if (SECTION_TITLES[x.base.event]) x.base = { ...x.base, title: SECTION_TITLES[x.base.event] };
  }
  const out = CHAPTER_NAMES.map(name => {
    const mirror = false;
    let playlists = (secs[name] || []).filter(x => x.reels.length).map(x => ({ ...sectionStats(x.base, x.reels), heads: x.heads || [] }));
    const ord = SUBGROUP_ORDER[name];
    const oi = (p) => { const i = ord.indexOf(subgroupOf(name, p)); return i < 0 ? ord.length : i; };
    // Nov 29 2026 (fix list #9): newest first, same as the Timeline.
    if (!mirror && name === CH_EC) playlists = [...playlists].sort((a, b) => eventYear(b) - eventYear(a) || firstPost(b) - firstPost(a));
    else if (!mirror && ord) playlists = [...playlists].sort((a, b) => oi(a) - oi(b) || seasonRank(a) - seasonRank(b) || eventYear(b) - eventYear(a) || firstPost(b) - firstPost(a));
    else if (!mirror && name !== "Off the Clock") playlists = [...playlists].sort((a, b) => b.totalPlays - a.totalPlays);
    if (SECTION_LEAD[name]) playlists = [...playlists].sort((a, b) => leadRank(name, a.event) - leadRank(name, b.event));
    if (!mirror) playlists = playlists.map(p => ({ ...p, subgroup: subgroupOf(name, p) }));
    // Nov 27 2026, Miles: "hosting own chapter its goign to merge just because the manorith of my hosting is events".
    // The hosted events already sit here by year; his other two hosting groups follow with his
    // intro lines. Their rows live in other chapters too (mirror: true), so they draw as the
    // Hosting page drew them and never take a #/work tile or card clip from their home chapter.
    if (name === CH_EC) playlists = [...playlists, ...hostedSections().filter(p => p.subgroup !== "Event Coverage").map(p => ({ ...p, mirror: true }))];
    const reels = playlists.flatMap(ev => ev.reels);
    const top = [...reels].sort((a, b) => playsNum(b.plays) - playsNum(a.plays))[0];
    return {
      name, slug: bucketSlug(name), playlists, mirror,
      reelCount: reels.length,
      totalPlays: reels.reduce((s, r) => s + playsNum(r.plays), 0),
      cover: top ? thumbOf(top) : "",
    };
  }).filter(g => g.playlists.length);
  const head = out.filter(g => !CHAPTER_TAIL.includes(g.name)).sort((a, b) => b.totalPlays - a.totalPlays);
  const tail = CHAPTER_TAIL.map(n => out.find(g => g.name === n)).filter(Boolean);
  // By role (C-58): the four role chapters, in the spec's order, after the projects.
  const roles = ROLE_CHAPTER_NAMES.map(name => {
    const playlists = roleSections(name);
    const reels = playlists.flatMap(ev => ev.reels);
    const top = [...reels].sort((a, b) => playsNum(b.plays) - playsNum(a.plays))[0];
    return { name, slug: bucketSlug(name), playlists, mirror: true, role: true,
      reelCount: reels.length, totalPlays: reels.reduce((s, r) => s + playsNum(r.plays), 0), cover: top ? thumbOf(top) : "" };
  }).filter(g => g.playlists.length);
  return (_shelfStats = [...head, ...tail, ...roles]);
};
const shelfBySlug = (slug) => (shelfStats().find(g => g.slug === slug) || {}).name || null;
// The one derived count string every chapter surface prints, card and page.
const groupCount = (g) => `${g.reelCount} ${g.reelCount === 1 ? "video" : "videos"}${g.totalPlays > 0 ? ` · ${fmtPlays(g.totalPlays)} plays` : ""}`;

// ===== CAREER TIMELINE data (professional work only; jazz/Off the Clock fenced out) =====
// Nov 29 2026 (Miles: "lets totally fix the timeline i think its out of date"):
// the timeline files every project under its Work chapter (CHAPTER_OF / ROW_CHAPTER),
// so Work and Timeline share one category system. The old Aug 7 buckets
// (BUCKET_OF) still fence out Off the Clock and feed the Feed doors.
const TL_CAT = {
  [CH_EC]: { accent: C.gold, chip: CH_EC },
  "In-House Productions": { accent: "#4EA8DE", chip: "In-House Productions" },
  [CH_CAMPAIGNS]: { accent: "#2EC4B6", chip: CH_CAMPAIGNS },
  "Brand Collabs": { accent: "#FF6A38", chip: "Brand Collabs" },
};
const proEvents = eventStats.filter(ev => BUCKET_OF[ev.event] !== "Off the Clock");
// Year bucket = the event's MODAL year (the year most of its reels landed in), tie-break to the
// later year. Keeps "'25 MAX LA" under 2025 even though a couple of reels slipped into 2026.
const yearOf = (ev) => {
  const h = {}; ev.reels.forEach(r => { const t = reelDate(r); if (!t) return; const y = new Date(t).getFullYear(); h[y] = (h[y] || 0) + 1; });
  let best = 0, bc = -1; for (const y in h) { if (h[y] > bc || (h[y] === bc && +y > best)) { bc = h[y]; best = +y; } } return best;
};
// Spine nodes: Event Coverage runs stay whole (one on-location trip); ongoing
// projects (In-House Production, Brand Partnerships) split into one node PER
// year, each carrying that year's reels, so an ongoing series lands each reel
// where it actually happened. Playlists stay whole — only the spine splits.
const _spineNode = (ev, reels, uid, chapter, title) => {
  const top = [...reels].sort((a, b) => playsNum(b.plays) - playsNum(a.plays))[0];
  const moved = title !== ev.event;
  return { ...ev, ...(moved ? { role: "" } : {}), idx: uid, reels, chapter, title, cover: thumbOf(top), coverLandscape: !!top.landscape, totalPlays: reels.reduce((s, r) => s + playsNum(r.plays), 0), window: fmtWindow({ reels }) };
};
const timelineNodes = [];
proEvents.forEach(ev => {
  // Rows Work moved out of their playlist (ROW_CHAPTER: Coolest Job, Semaphore)
  // get their own node under the same section name and chapter Work gives them.
  const parts = new Map();
  ev.reels.forEach(r => {
    const mv = ROW_CHAPTER[r.title];
    const title = mv && mv.section !== ev.event ? mv.section : ev.event;
    const chapter = mv ? mv.chapter : CHAPTER_OF[ev.event];
    const k = `${chapter}|${title}`;
    if (!parts.has(k)) parts.set(k, { chapter, title, reels: [] });
    parts.get(k).reels.push(r);
  });
  [...parts.values()].forEach(({ chapter, title, reels }, n) => {
    const uid = n ? `${ev.idx}.${n}` : `${ev.idx}`;
    if (chapter !== CH_EC) {
      const byYear = {};
      reels.forEach(r => { const y = new Date(reelDate(r)).getFullYear() || 0; (byYear[y] = byYear[y] || []).push(r); });
      Object.keys(byYear).forEach(y => timelineNodes.push(_spineNode(ev, byYear[y], `${uid}:${y}`, chapter, title)));
    } else {
      timelineNodes.push(_spineNode(ev, reels, `e${uid}`, chapter, title));
    }
  });
});
// Modal-year desc, then most-recently-active within the year — buckets and order agree.
timelineNodes.sort((a, b) => (yearOf(b) - yearOf(a)) || (Math.max(...b.reels.map(reelDate)) - Math.max(...a.reels.map(reelDate))));
const TL_YEARS = [...new Set(timelineNodes.map(yearOf))].sort((a, b) => b - a);
// The three numbers a year header prints, over ANY set of nodes. Pulled out as a
// function (Aug 10) so the filtered timeline can recompute them over just the
// nodes still on screen instead of printing the unfiltered year totals over a
// filtered list. Same arithmetic either way — nothing here is ever hand-typed.
const metaOf = (evs) => ({ count: evs.length, reels: evs.reduce((s, e) => s + e.reels.length, 0), plays: evs.reduce((s, e) => s + e.totalPlays, 0) });
const yearMeta = Object.fromEntries(TL_YEARS.map(y => [y, metaOf(timelineNodes.filter(ev => yearOf(ev) === y))]));
// ===== TIMELINE ROLE FILTER (Aug 10 2026) =====
// Miles: "i need the timeline to be updated now that we have the role tagging
// completed so it can populate based on the things i owned" — and his original
// spec for it: "the 5 tabs up above and it can categorize, the things i hosted,
// and it will populate on the timeline, and for the produced, it will highlight
// so people can see it at a glance".
// The five booleans per node come from `roleTabsFor`, the SAME derivation the
// playlist-header matrix prints: his reel tags OR'd with the playlist's role
// line, with MATRIX_OVERRIDES still able to dim a cell. There is deliberately
// no second source of truth here — retag a reel and the timeline moves with the
// matrix, in one place, forever.
// Note on the year-split nodes: an ongoing project splits into one node per
// year and each node carries only that year's reels, so a node's tag-derived
// cells describe that year's work. That is the point, not a rounding error.
const TL_NODE_ROLES = Object.fromEntries(timelineNodes.map(ev => [ev.idx, roleTabsFor(ev)]));

// Opening wall: top Adobe reels + MAX London + the personal side (musician line earns its backdrop)
const _allFlat = (() => {
  const flat = [];
  portfolio.forEach((ev, e) => { ev.reels.forEach((r, i) => flat.push({ ...r, e, r: i, event: ev.event })); });
  flat.sort((a, b) => playsNum(b.plays) - playsNum(a.plays));
  return flat;
})();
const heroReels = (() => {
  const top = _allFlat.slice(0, 12);
  ["’25 MAX London: Fonts Creator Game", "Behind the Product", "Happy 100th Birthday Miles Davis", "Donna Lee"].forEach(t => {
    const x = _allFlat.find(f => f.title === t);
    if (x && !top.includes(x)) top.push(x);
  });
  return top;
})();
// The wall (Miles: "show volume") — biggest plays first. R2 design: at 84 the
// collage is 2x viewport, center-clipped, hiding the best cards off-top; cap to
// what fills one screen densely (the literal "84 reels · 24.1M" volume claim
// lives in Selected Work). R3 mobile: never 80+ videos on a phone; cap live +
// card count by device, read once at module load.
const _isPhone = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width: 900px)").matches;
const _finePointer = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const _reduceMotion = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wallReels = _allFlat.slice(0, _isPhone ? 12 : 32);
const LIVE_WALL = _isPhone ? 3 : 14;

// Card copy = Miles's own words (Jul 4 picks), fact-checked against the
// portfolio array; meta lines are Navin-style (events · years), facts only.
const capabilities = [
  {
    img: "/cards/on-camera-hosting.jpg", imgPos: "50% 27%", title: "On-Camera Hosting & Producing",
    meta: "Adobe MAX · Summit · NAB · 2024–Present",
    body: "One-off influencer posts don't scale, so I concepted a repeatable hosted sizzle format for Adobe's flagship events. Summit 2025 was a hosted run: I pitched the concepts, wrote the scripts, and hosted on camera. Created 9 posts over a 3 day event, published between March 20 and April 2, including a Ken Jeong interview and the Acrobat Escape Room at 2.6M plays.",
    linkUrl: "https://www.instagram.com/reel/DH9hfTmBvr-/", linkLabel: "Play: ’25 Summit Vegas →",
  },
  {
    img: "/cards/content-strategy.jpg", imgPos: "50% 40%", title: "Content Strategy, Concept to Published",
    meta: "IBC · MAX · Summit · 2024–2026",
    body: "“Make the Firefly Video product release fun” was my brief. So as a creative producer on this piece, I built content strategy with PMMs, PR, and editorial, then wrote the scripts myself. The proof is a format: emoji reactions, 1.5M at IBC 2024, repeated at NAB and Summit.",
    linkUrl: "https://www.instagram.com/reel/DJC2KUPPwh3/", linkLabel: "Play: ’24 IBC Amsterdam →",
  },
  {
    img: "/cards/directing-coaching.jpg", imgPos: "50% 32%", title: "Directing & On-Camera Coaching",
    meta: "Adobe MAX · Summit · @adobelife · 2025–2026",
    body: "At MAX 2025 in LA I coached James Gunn, Mark Rober, and Kelley O'Hara on camera. That meant coordinating with strategy to craft talking tracks: I wrote the words, got them approved, then made sure we delivered them in our 10 minute time slot. The Rober reel sits at 2.2M plays.",
    linkUrl: "https://www.instagram.com/reel/DA6zD2MA7Jh/", linkLabel: "Play: ’25 MAX LA →",
  },
  {
    img: "/cards/video-production.jpg", imgPos: "50% 28%", title: "Producing: Talent Marketing & Employee Comms",
    meta: "@adobelife · 2025–2026",
    body: "Talent marketing at Adobe means making employees the story. I produced and creatively directed the Dave interview feature in-house, and it hit 1.9M plays on @adobelife. On the San Jose Semaphore piece I handled directing and on-camera coaching.",
    linkUrl: "https://www.instagram.com/reel/DNgTb3hthgJ/", linkLabel: "Play: In-House Production →",
  },
  {
    img: "/thumbs/2026/Miles-Music-Media/Happy-100th-Birthday-Miles-Davis_10.15.26.jpg", imgPos: "50% 30%", title: "Staying Busy Off The Clock",
    meta: "@MilesMusicMedia IG & MilesSpearman YT",
    body: "Off the clock I'm a creator myself: jazz history lessons and trumpet performances on @milesmusicmedia, plus my own YouTube channel. Brainstormed, researched, shot, scripted, edited, and posted as a one-person production. It keeps me fluent in how creators actually build an audience.",
    linkUrl: "https://www.instagram.com/milesmusicmedia/", linkLabel: "Play: Miles Music Media →",
  },
];

// ===== ROLE-PAGE SUMMARIES (Aug 9 2026) =====
// The green-border summary at the top of each role page is Miles's own What I
// Do card body, moved verbatim. Looked up BY CARD TITLE rather than retyped, so
// the string on the role page is byte-identical to the one he wrote and editing
// his copy in one place still changes it everywhere.
// Mapping (flagged in the report): hosting body -> the hosted-run page;
// talent-marketing body -> the produced page; the concept-to-published body ->
// Cut by Me, because the reels it names (the emoji-reaction format, 1.5M at IBC
// 2024) are literally the reels on that page; off-the-clock body -> Off the
// Clock. Two bodies render nowhere today: "Directing & On-Camera Coaching" and
// "Content Strategy, Concept to Published". The "Making B2B Social Friendly"
// card was deleted in the Tyler build (Nov 20 2026).
const capBody = (t) => (capabilities.find(c => c.title === t) || {}).body || "";
const BUCKET_INTROS = {
  [SHELF_HOSTING]: capBody("On-Camera Hosting & Producing"),          // carried over from Hosted on Camera; no chapter by this name since the Nov 27 2026 merge, so it renders nowhere
  [typeLabel("Off the Clock")]: capBody("Staying Busy Off The Clock"), // carried over from Off the Clock
  // Miles's words, byte-verbatim (spec 2026-11-26 §6.4): his note to the builder in parentheses removed, punctuation as he typed it.
  [CH_EC]: "I have been covering events for major organizations since 2024. The events listed below are listed in chronological order swipe through to see the videos I created for a specific event.",
  // In-House Productions, Campaigns / Franchises: Miles writes these (owed, W2'/W3'). Nov 26 2026.
  // Edits (new Nov 27 2026): no intro until he writes one.
};

// ===== DESIGN NORTH STAR (Aug 10 2026) — Miles's three words =====
// His answer to Tyler's exercise, exactly as he wrote them, periods included.
// It RENDERED on the About card for part of Aug 10 and he killed it the same
// day, verbatim: "i don't love this, i think it's supposed to be unconscious it
// shouldn't be shared like that." He is right, and the rule generalises: a site
// that TELLS you it is organized is doing the opposite of being organized.
// So this is the brief, not the copy. It is what every layout call on this site
// should be measured against, and it must RENDER NOWHERE — nothing reads it,
// and putting it back on screen reverses his decision.
// const DESIGN_NORTH_STAR = ["Creative.", "Organized.", "Easy to work with."];

// Phase-1 deep-links: #/case/<slug> opens one reel playing. The slug is DERIVED
// from the reel title (never hardcoded) so links track the data. First title wins
// on ties.
const slugify = (s) => (s || "").toLowerCase().replace(/['’"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const CASE_INDEX = {};
portfolio.forEach((ev, e) => {
  ev.reels.forEach((reel, r) => { const s = slugify(reel.title); if (s && !(s in CASE_INDEX)) CASE_INDEX[s] = { e, r }; });
});
// Parse #/case/<slug> → {e,r} (or null). Unknown/malformed slug returns null (no-op).
const caseFromHash = () => { const m = window.location.hash.match(/^#\/case\/(.+?)\/?$/); return m ? CASE_INDEX[m[1].toLowerCase()] || null : null; };

// Per-reel descriptions, shown when a bucket-page row expands — published IG
// caption lines (verbatim, emoji/CTA trimmed) or Miles's own words; more land
// with the Workfront ingest. A reel with no entry shows none. NEVER invent one.
const REEL_DESCS = {
  // Oct 6 2026: the Oct 1 commit (399dc58) put this caption in REEL_TAGS, where the tag row below it overwrote it. Moved here, verbatim.
  "’25 MAX: Project Trace Erase: Adobe Researcher Sneaks Interview": "In this video, Research Scientist Lingzhi Zhang takes you behind the scenes of the demo. His team is exploring powerful new ways to remove objects and reflections in a single click while keeping important details intact. The crowd's reaction says everything.",
  "Adobe x NWSL: 2025 Creator Club": "Say hello to the 2025 Creator Club, brought to you by Adobe and the NWSL. A love letter to the fans who bring the game to life, with Adobe Express templates to rep your team your way.",
  "Adobe x Golden State Warriors: Creative Threads": "At the Adobe x Warriors Creative Threads workshops, emerging Bay Area artists design sneakers that speak louder than words, facilitated by The Campus Worldwide.",
  "Photoshop x Marvel: Eyes of Wakanda": "How the team behind Marvel Animation's Eyes of Wakanda illustrated the series, and how custom brushes in Photoshop helped bring it to life.",
  "Building Murals: Laura Garcia": "Illustrator Laura Garcia brings her Nicaraguan roots to life at Adobe's San Francisco office, transforming a window into a vibrant mural that celebrates creativity, culture, and community.",
  "’26 PS Archives: Russell Brown x Matthew Richmond (Podcast)": "Matthew Richmond, Adobe VP of Design for Pro Products, joins Russell Preston Brown to reflect on his early career, from having Adobe as a client to the early days of Photoshop, and where AI and creative control go next.",
  "’26 PS Archives: The Power of Small Tools": "Not every feature is front and center, but for someone, it's the whole workflow.",
  "’26 PS Archives: 1st Satisfying Project": "What was your first satisfying Photoshop project? The Photoshop Archives crew shares theirs.",
  "’26 PS Archives: Tools Don’t Make Things": "Tools don't make things, people do. Matthew Richmond, Adobe VP of Design, joins Russell Preston Brown on Photoshop Archives to discuss the early days of Photoshop and the future of Adobe's professional tools.",
  "’26 PS Archives: Tools Don’t Know When Something is Good": "Creative tools can generate possibilities, but knowing what's good is still a human skill.",
  "’26 Summit: Words of Wisdom with Iliza Shlesinger": "We went backstage at Adobe Summit to chat with Iliza Shlesinger, comedian and celebrity co-host of Adobe Sneaks, about how creativity shows up around her stand-up specials.",
  // Hand-written spotlight lines (verbatim):
  "Dave Werner Employee Spotlight": "Meet Dave Werner, Senior Staff Designer in our Video and Animation team. From designs that help bring animated characters to life to performing in local theatre productions, Dave's creativity thrives both inside and outside of work.",
  "Gizem Dal Employee Spotlight": "Meet Gizem Dal, Graphic Software Engineer at Adobe and drummer.",
  "Amanda Valenzuela Employee Spotlight": "Meet Amanda Valenzuela, Business Development Representative at Adobe and a multi-disciplinary artist.",
  "Bowen Wang Employee Spotlight": "Meet Bowen Wang, Manager of Machine Learning at Adobe. From developing AI models that help marketers understand performance to crafting projects in his woodworking shop, Bowen thrives on creativity and problem-solving.",
  "Manasa Hari Employee Spotlight": "Meet Manasa Hari, Software Development Engineer at Adobe. From building features for Adobe's Real-Time Customer Data Platform to performing as a singer and dancer, Manasa brings creativity, discipline, and stage presence into everything she does.",
  "Intern Day Creative Cloud": "Welcome to Adobe Intern Day! From real-world projects to exclusive perks, here's what building your future with us gets you.",
  // Caption-sourced (complete sentences only, event names kept, R1-clean):
  // Oct 11 2026: the 20 timeline videos that had no entry (his yes on PROPOSAL-2026-10-10); published captions, house-trimmed.
  "’25 MAX: Acrobat Booth": "The snack thief doesn't stand a chance against Acrobat Studio",
  "’24 IBC: Premiere Pro Release (Customer Interviews)": "Releasing #PremierePro (beta) innovations? The likely thing for us to do. See how #IBC2024 reacted to our Color Management and Properties Panel updates.",
  "’26 PS Archives: Renee Robyn’s Top Tools": "@reneerobynphotography shares her top Photoshop tools and highlights how innovation within the creative community pushes art forward.",
  "’25 PS Archives: Renee Robyn on Harmonize": "@reneerobynphotography explains why tools like Harmonize matter. Not as shortcuts, but as a strong baseline that helps creatives build better work more quickly.",
  "’26 PS Archives: Experiment, Fail, Repeat": "Experiment, fail, repeat. @reneerobynphotography on learning new tools, because the only way out is through.",
  "’26 PS Archives: Why Layers Exist": "The glow up from floating selections to layers in Photoshop? Unmatched. @dr_brown breaks down the lore behind why layers exist.",
  "’24 MAX: Photoshop New Feature Demo": "At MAX, we unveiled the latest Photoshop tools, and they’re already making waves! Detect distractions like wires and cables or people, add 3D objects to 2D spaces, and try the enhanced Generative Extend, all designed to boost your creativity right now.",
  "’25 Summit: Ken Jeong Interview": "Decisions, decisions… We put @kenjeong through our @AdobeExpress quadrants icebreaker, and let’s just say, he understood the assignment! From AI to hotel splurges to the great soda vs. pop debate, his answers did not disappoint.",
  "’25 PS Archives Episode: Renee Robyn": "Join digital artist and photographer Renee Robyn in this episode of The Photoshop Archives with Russell Preston Brown as she shares her journey from childhood inspirations to professional creativity. From early analog experiences growing up on a farm to influences from painting and illustration, Renee explains how these moments shaped her artistic vision and creative approach. She walks through the evolution of compositing and photorealistic digital art, exploring how experimentation, persistence, and modern tools have expanded the possibilities for visual storytelling. Learn how Renee approaches brushes, textures, and digital techniques, and gain insight into the process that fuels her distinctive style perfect for photographers, designers, and digital artists looking for inspiration.",
  "’24 MAX: Beyond Your Job Title": "Join us at #AdobeMax as we ditch titles and share what we REALLY do.",
  "’25 MAX: PDF Spaces is Everywhere": "We call this professionally documented fun",
  "’25 MAX London: Arches of Inspiration": "Heavy rock music? The Tube? Nature? What do *you* get inspired by? We asked #AdobeMAX London attendees where they get their inspiration from.",
  "’24 NAB: Day-in-the-Life Recap": "NAB 2024. Exciting things coming soon.",
  "’25 PS Archives Episode: Joel Grimes": "Celebrate Adobe Photoshop's 35th Anniversary by stepping into a rich conversation between two creative pioneers: Russell Preston Brown, Adobe's longest-serving employee, and Joel Grimes, a master photographer. Together, they reflect on how Photoshop has evolved and revolutionized their photography careers. From the darkroom days of dodging, burning, and dust removal, to today’s advanced AI tools, Russell and Joel reminisce about the challenges and breakthroughs that helped shape modern photography. Get a behind-the-scenes look at the tools that transformed the creative process, from early compositing and masking to the innovations that make it all faster, smarter, and more efficient today. Plus, discover how social media and digital tools helped both Russell and Joel share their work with the world and elevate their craft. Watch as these two industry legends dive deep into how Photoshop tools, like layers, selections, and more, have shaped their careers, pushing the limits of what's possible in photography and design.",
  "@UofCincy Social": "For trumpet player Miles Spearman experience, like hosting his own radio show and working for companies like @jpmorgan and @NBCUniversal, changes everything.",
  "’25 PS Archives Episode: Jeff Schewe": "Join legendary creatives Russell Preston Brown and Jeff Schewe as they take a nostalgic journey from traditional analog photo editing tools to the powerful digital equivalents we use today in Photoshop. Discover how techniques like masking, dodging, burning, and filtering have evolved and why the fundamentals still matter in a high-tech creative world. In this in-depth conversation, they share stories from the early days of photo editing, explore the transition to digital workflows, and highlight how classic methods continue to inspire modern design and photography. Whether you’re a seasoned pro or just getting started, this video offers timeless insights and inspiration straight from two icons of the industry.",
  "’25 PS Archives Episode: John & Thomas Knoll": "Step inside the origin story of Photoshop with Thomas Knoll, John Knoll, and Russell Preston Brown as they revisit the pivotal moments that transformed a small side project into the world’s most iconic image-editing software. From early demos and cowboy-hat presentations to groundbreaking tools like Layers and Levels, this rare conversation traces Photoshop’s journey from its humble beginnings to its place at the heart of modern creativity. Recorded July 2025.",
  "’25 PS Archives Episode: Michael Shainblum": "Michael Shainblum’s photography journey is nothing short of inspiring. From getting his start in landscape and timelapse photography to turning his passion into a full-time career, he’s built a name for himself through persistence and creativity. In this episode, he shares how he carved out his own space in the industry, the challenges he faced, and what keeps him motivated. Beyond capturing breathtaking images, Michael dives into the business side of photography: how he finds clients, prices his work, and sustains a career in an ever-changing landscape. He also reflects on the importance of personal projects and staying true to his artistic vision. Then, we get hands-on in Photoshop as Michael breaks down his editing techniques. He walks through his approach to compositing, color grading, and fine-tuning details to bring his images to life. Whether you're a seasoned photographer or just starting out, there’s plenty to learn from his process.",
  "’25 PS Archives Episode: The Design Journey": "Join Senior Principal Designer Russell Preston Brown as he looks back on his remarkable career, from the early days of Photoshop to decades of creative innovation. With Erik Kuna from KelbyOne guiding the conversation, this interview dives into the challenges, passions, and experiences that shaped his journey as Russell shares stories and lessons from his decades of creative exploration.",
  "’25 MAX: Day in the Life of Miles Spearman": "@miles.smiles is gearing up to make this #AdobeMAX the best one yet. Watch what it takes to bring it to your screens.",
  "TacoBell x Upworthy Feature": "Play it loud Miles! Miles is a @tacobell Foundation Live Más Scholarship recipient who's passionate about jazz and playing the trumpet.",
  "’24 IBC: Premiere Pro AI: Emoji Reactions": "At IBC, we asked our attendees to describe their excitement for the new Adobe Firefly Video Model. Watch as their imaginations run wild with the new updates.",
  "’24 IBC: Event Recap": "We're all heading back into the office, but emotionally, we're still at IBC! Check out some of our fave highlights, including the latest cinema camera releases from @CanonUSA and @Sony and, of course, our new updates.",
  "’24 MAX: Project Watercolor Master: Adobe Researcher Sneaks Interview": "What if you could paint, blend, and flow like a watercolor master on a digital canvas? Introducing Web-Based Painting, an experimental technology developed by our team in Paris.",
  "’24 MAX: Project Type Lab: Adobe Researcher Sneaks Interview": "Take your text effects to the next level with Project Type Lab! This cutting edge tech allows you to generate, edit and reposition text seamlessly within your design using generative AI.",
  "’24 MAX: Project Generative Physics": "Create life in your scenes with a single click with Project Generative Physics! In this Adobe Research Sneak, realistic physics are a snap with a simple text prompt.",
  "’24 MAX: In-Office Trivia": "How much do YOU know about Adobe MAX? In addition to having amazing Sneaks, it's the perfect place to brush up on your creative skills and learn some new ones.",
  "’24 MAX: Attendee Scavenger Hunt": "They come from near and far, but our incredible community all agrees: the best thing about Adobe MAX is everything!",
  "’24 MAX: 3 Things We Didn’t Expect": "From secret escape rooms to birthday ambushes, Adobe MAX was full of surprises! What captured your delight or broke your brain over the past few days?",
  "’24 MAX: Sneaks Reactions One Emoji": "Adobe MAX Sneaks = next-level creativity.",
  "’24 MAX: Premiere Pro Demo": "Still reeling from Adobe MAX! From dropping Generative Extend in (beta) to Firefly's Generate Video (beta), the future of video editing is looking bright.",
  "’24 MAX: Adobe x Gatorade Activation": "In case you missed this iconic partnership at Adobe MAX, @gatorade and Firefly have teamed up to take your hydration game to the next level.",
  "’24 NAB: Emoji Reaction Interviews": "Firefly is coming to NAB! Drop an emoji that sums up your reaction.",
  "’24 NAB: Premiere Pro AI Announcement Reactions": "Generative AI in Premiere Pro is around the corner. Which feature do you think you'll use the most, Object Addition, Object Removal, or Generative Extend?",
  "’24 NAB: Premiere Enhanced Speech Live Test": "Last week at NAB we put Enhance Speech and all of the new audio features to the test: can they beat the noise of the crowd?",
  "’25 Summit: Coca-Cola Activation": "Refreshing. Legendary.",
  "’25 Summit: Over & Under AI Enterprise Activity": "The sky is the limit for AI! Our recent study shows AI is streamlining the way we travel, shop, and more.",
  "’25 Summit: Acrobat Escape Room": "Cracking codes, unlocking clues and winning escape rooms at Adobe Summit thanks, AI Assistant!",
  "’25 Summit: “Describe Your Job” Interviews": "No titles, no problem. We put Adobe Summit attendees on the spot, and their answers were priceless!",
  "’25 Summit: Coolest Job @Adobe S1": "\"Who do you think has the coolest job at Adobe?\" Easy question, right?",
  "’25 Summit: Sneaks Emoji Reactions": "Big ideas, bold innovations! We unveiled potential new features at Adobe Summit Sneaks on the keynote stage, and our dedicated correspondent Miles was on the ground capturing attendee reactions.",
  "’25 Summit: Hosted Event Recap": "Have you heard that Adobe Summit's celebrity host @KenJeong can't stop talking about this new technology? Agentic AI blew us away this year and totally stole the spotlight.",
  "’25 Summit: Escalator ‘Hot’ Takes": "We asked the experts at Adobe Summit to serve up their best rapid-fire insights on agentic AI. The takeaway?",
  "’25 MAX: James Gunn’s Filmmaking Assignment": "That project sitting in your drafts? @jamesgunn has a message for you.",
  "’25 MAX: “Coolest Job” @Adobe | Firefly Feature": "We asked: who has the coolest job at Adobe? The @adobefirefly team had a few ideas.",
  "Kelley O'Hara x NWSL x Adobe": "From the pitch to producing, former @NWSL athlete @kelleyohara is redefining success. We are teaming up with Kelley, who is using our tools to empower her next chapter, growing the game, on and off the field.",
  "’25 MAX: Mark Rober’s Creator Assignment": "\"Your most viral clips are the ones that create the biggest visceral response.\" Adobe MAX keynote speaker @markrober offers advice on how to level up your content.",
  "’25 MAX: Jessica Williams’ Creator Assignment": "\"Follow your instinct, not the trends.\" Adobe MAX Sneaks host @msjwilly reminds us that our instinct is the most powerful thing we can tap into as creators.",
  "’25 MAX: Navin’s Coolest Job": "What's it like to work on the Adobe Firefly team? Navin Watumull, Senior Product Marketing Manager, gives us a peek inside his role helping shape how creators experience our generative AI tools.",
  "’25 MAX: Sarah Shen’s Coolest Job": "Designing generative AI tools for creators looks like this: Sarah Shen, Director of Design for @adobefirefly, shares how she connects cutting-edge technology with real creative needs.",
  "’25 MAX London: Recap": "No matter where you traveled from, we're so grateful you're part of our bold, brilliant creative community. Thanks for making Adobe MAX London unforgettable.",
  "’25 MAX London: Fonts Creator Game": "Helvetica vs. Times New Roman: the ultimate font-off.",
  "’25 MAX London: Firefly Explainer": "We stopped in at Adobe MAX London to reveal 5 simple steps to better prompts for video generation. Let's see what fun scenes we came up with using the latest updates in Firefly.",
  "’25 NAB: Premiere Pro Releases": "Brewing groundbreaking innovations = our cup of tea. Steep yourself in all the NAB buzz as we recap your favorite new features.",
  "’25 NAB: Generative Extend Demo": "Adobe content producers, they're just like us. We all need a little Generative Extend sometimes.",
  "’25 NAB: Event Coverage": "Out: Scouring your media library for a misplaced shot. In: Empowering your editing workflow with Media Intelligence. Using casual language, you can search for filmed subject matter, video specs, and more.",
  "Firefly Interview Demo": "Current office mood: excitedly experimenting with the new Firefly Video Model. Go behind the curtain as the team generates powerful outputs with Text-to-Video and Image-to-Video, coming soon to beta.",
  "Creative Cloud for Students Black Friday Discount": "Deal Alert! Unlock 70% OFF @AdobeCreativeCloud with your student email.",
  "Russell Preston Brown Employee Spotlight": "Meet Russell Preston Brown, Senior Principal Designer, who has worked at Adobe for 41 years! Outside the office, Russell is a costume maker, designer, and photographer.",
  "Artist Spotlight: Aaron Gonzalez": "We love seeing creativity come to life! Aaron Gonzalez of @flosseditions took a risk to start creating art.",
  "Em Siegel Employee Spotlight": "Meet @ecs.ceramics, Staff Product Designer at Adobe.",
  "Coolest Job: Eric": "Cool job alert! @ericmatisoff is a Customer Experience Orchestration at Adobe, but he's also been the host of Adobe Summit's Sneaks for the last four years!",
  "Coolest Job: Tongyu": "Adobe Research Scientist Tongyu Zhou levels up her passion for gaming through the projects she leads every day at Adobe.",
  "Brand Intelligence B2B Interview": "At Adobe Summit, we introduced Adobe Brand Intelligence. It took a diverse team of individuals from all over the globe at different stages of their careers to work together and launch something this big.",
  "Imran Idzqandar Employee Spotlight": "Meet Imran Idzqandar, Enterprise Architect at Adobe. Outside of work, Imran is a pilot and part of the Adobe Aviators community.",
  "San Jose Semaphore": "The San Jose Semaphore has been solved! The puzzle, created by Ben Rubin, featured rotating discs at the top of Adobe's Almaden Tower that hid a message through data points of bytes and numbered colors.",
  "’26 Summit: Sneaks Celebrity Host Interview": "We went backstage at Adobe Summit to chat with @ilizas, comedian and celebrity co-host of Adobe Sneaks. Here's what she had to say about creativity, failure, and technology.",
  "NFL x Adobe: Behind the Lens (LCC)": "When seconds count, creativity can't wait. Diego Galicia and Payton Gygax are NFL Live Content Correspondents, who capture, edit, and publish from the sidelines in real time. Every game, every play, every post has a deadline measured in seconds. From the field to fans, they're using Adobe tools to move at the speed of the game without sacrificing their creative vision.",
  "NFL x Adobe: Season Opener Kickoff": "It's time for a new season, and we're teaming up with the @NFL to make fandom more personal than ever. From AI-powered fan experiences to My Cause My Cleats designs and @AdobeExpress templates, fans can get closer to the game, the players, and the culture of football. Creativity is officially on the field 🏈",
  "’26 NAB: Object Matte (OTG)": "If we could be anywhere in the world right now, we'd be at #NABShow demoing our new Object Matte feature in After Effects. This just-announced tool overhauls rotoscoping, so you can now instantly isolate and track your subjects with just a click. Say goodbye to manual tasks and hello to intuitive masks. Try it today in After Effects!",
  "’26 NAB: Color Mode (OTG)": "Live from #NABShow, it's Color Mode! We introduced attendees to our brand-new color grading experience in Premiere (beta), and we made sure to capture their hot takes on the technology. (Spoiler alert: they loved it). Try it for yourself by downloading the beta today.",
  "’25 IBC: Recap": "\"You look happier.\" Thanks, we just updated our Premiere Pro to 25.5 and gained 90+ new effects, faster timelines, and more intuitive workflows.",
  "’25 IBC: Favorite Premiere Transitions": "Jump cut: the camera holds to reveal IBC 2025 attendees sharing their favorite editing transitions. Discover your fave with our 90+ new effects, transitions, and animations now live in the latest Premiere Pro.",
  "’25 IBC: Premiere Pro Transitions Release": "Three words. Five syllables. (Hint: It's \"Update Premiere Pro!\") Get the latest and greatest features, effects, and performance by upgrading to Premiere Pro 25.5 today.",
  "’25 IBC: Premiere on Mobile Release": "Our team at Adobe is thrilled to bring Premiere to the iPhone. A favorite feature: the ability to use your voice to generate sound effects. If you create video, give it a try.",
  "Cracking the Semaphore Code": "After three years, the San Jose Semaphore has been solved. The puzzle, created by Ben Rubin, uses rotating discs atop Adobe's Almaden Tower to hide a secret message in data. Here's the story of cracking the code.",
  "’26 Summit: Behind the Scenes of Sneaks": "Go behind the scenes of Adobe Summit Sneaks with host and Principal Evangelist Eric Matisoff and Research Scientist Yuzhe You. What it takes to bring the biggest innovations from the Adobe lab to the main stage.",
  "GenStudio for Performance Marketing Demo": "At Adobe MAX, we showcased the possibilities of Adobe GenStudio for Performance Marketing, including how work that could have taken weeks can now be done in minutes.",
  "Exec Thought Leadership: TikTok Your Ad Has Just 10 Seconds to Live": "Tap into TikTok's 1.8 billion monthly users with content that performs. GenStudio for Performance Marketing powers fast, on-brand creation and optimization at scale.",
  "Exec Thought Leadership: Global Consumers Prefer Content in Their Own Language": "Go global with confidence. GenStudio for Performance Marketing helps you localize personalized content at scale to reach every market, faster.",
  "Exec Thought Leadership: Humans Now Have a Shorter Attention Span Than a Goldfish": "Attention spans are shorter than ever, and that's exactly why video has become one of the most powerful ways to connect with audiences everywhere they are. I loved helping bring this piece to life to showcase the innovations Adobe is delivering around video.",
  "’25 MAX Customer Story: Intuit": "Intuit's Audrey Timpe shares how AI has become the team's ultimate brainstorming partner, helping them create faster, react quicker, and stay focused on bold, standout ideas with Adobe GenStudio for Performance Marketing.",
  "’25 MAX Customer Story: Wyndham Hotels": "Everything good comes from real human insight. Wyndham Hotels & Resorts' Marissa Yoss shares how AI is closing the gap between ideas and execution, turning data into personalized experiences, faster.",
  "’26 Summit: Anil Chakravarthy Exec Interview": "We asked Adobe's President of Customer Experience Orchestration Business, Anil Chakravarthy, some burning questions about AI ahead of Adobe Summit. Here's the real talk on agentic AI.",
};

// ===== "WHY IT MATTERED" (Aug 11 2026) — Semaphore =====
// Q7 of research/DECISION-BATCH-2026-08-11.md. Tyler's frame was "it can be
// projects that were the most challenging", and the Semaphore is the one pick
// whose number is small on purpose. Miles's answer, ~3:21 AM: "line 1 + his add
// 'NYC & San Jose Shoot'". Both strings are copied byte for byte — line 1 from
// Q7 draft (1), which was itself grounded only in the existing description, and
// the second is his own addition, typed as he typed it.
// TWO STRINGS, two registers: the first is the reason, the second is a
// production detail, so it renders smaller and quieter beneath it (the same
// gray the site uses for meta lines) rather than as a second claim.
const SEMAPHORE_WHY = [
  "A three-year puzzle on Adobe's own tower finally cracked, and I produced the story.",
  "NYC & San Jose Shoot",
];
// Keyed by reel title so the pattern is data, not a hardcoded branch: any reel
// Miles later writes a why-line for is one entry here and renders everywhere
// this map is read (the Set List tile + the expanded track row).
const REEL_WHY = {
  "San Jose Semaphore": SEMAPHORE_WHY,
};

// ===== THE SET LIST (Aug 11 2026) — on #/work since Sep 22 2026, under the category grid =====
// Heading is Miles's own ("i love the set list"). Layout is mock D, his pick at
// ~3:32 AM after a first pass at C: "sorry im in love with D, maybe do that?...
// as long as we make it so the links hyper link to the full playlist, or the way
// the bottom is organized makes sense". Visual target:
// research/mock-2026-08-11-d.html.
//
// D = TWO TIERS. Five featured works as IG-native 3:4 tiles, each carrying its
// own write-up, then the rest of the catalog beneath them as art + title + count
// and nothing else. The demoted tier is deliberately thin: tyler-lens's rule is
// that a fill tile with no description is only honest if it stops pretending to
// be a case, so down there it is a link, not a claim.
//
// WHAT LEFT THIS SLOT: the full 23-playlist WorkPlayer and the four shelf
// carousels. Both were deleted in the Tyler build (Nov 20 2026); #/playlist now
// redirects to #/work. The homepage had been showing the
// entire library twice over before a reader had been given a reason to care
// about any single piece of it.
//
// HIS ROUTING CONSTRAINT, absolute: "i just don't think for D, we should be
// linking outside of the portfolio." Every tile in both tiers is an in-site
// link. No tile carries a postUrl.
// ===== THE FIVE WRITE-UPS — selection, not authorship =====
// Every paragraph is LIFTED whole from copy that already exists in this file.
// Nothing is retyped, re-split, trimmed inside a sentence, or newly written.
// What follows documents WHICH paragraphs each tile takes and why:
//
//   NWSL     CASE_TEXTS["Brand Partnerships"]
//              [0] his opener, which already carries "The goal:"
//              [3] the metric paragraph
//            (skipped: [1] the O'Hara companion piece and [2] his crew credit —
//             both belong to the case page, neither is this reel's story)
//   ESCAPE   CASE_TEXTS["’25 Summit Vegas"]
//              [0] the goal-framed opener (the problem the format solved)
//              [1] what the thing actually was
//              [3] the metric paragraph, which carries his franchise line
//            (skipped: [2], the credit paragraph)
//   MAX      CASE_TEXTS["’25 MAX LA"]
//              [0] his goal clause (Change 2 above)
//              [3] what the thing actually was
//              [5] the metric paragraph
//            (skipped: [1] and [2], the split; [4], the credit paragraph)
//   IBC      REEL_DESCS entry, whole, one paragraph
//   SEMAPHORE REEL_DESCS entry, whole, one paragraph
//
// The goal-framed openers on ESCAPE and MAX are here on purpose: the mocks
// trimmed them and tyler-lens's single note on treatment C was that dropping
// them is what turns a case into a caption.
const pickParas = (paras, idx) => idx.map(n => paras[n]).filter(Boolean);
const SET_LIST_DESCS = {
  "Adobe x NWSL: 2025 Creator Club": pickParas(CASE_TEXTS["Brand Partnerships"], [0, 3]),
  "’25 Summit: Acrobat Escape Room": pickParas(CASE_TEXTS["’25 Summit Vegas"], [0, 1, 3]),
  "’25 MAX: Mark Rober’s Creator Assignment": pickParas(CASE_TEXTS["’25 MAX LA"], [0, 3, 5]),
  "’24 IBC: Premiere Pro AI: Emoji Reactions": pickParas([REEL_DESCS["’24 IBC: Premiere Pro AI: Emoji Reactions"]], [0]),
  "San Jose Semaphore": pickParas([REEL_DESCS["San Jose Semaphore"]], [0]),
};

// The role chips a SINGLE reel earns, in the site's five-tab vocabulary. Same
// clauses `roleTabsFor` runs per reel (D lights Concept/Script unless his column
// says "no concept"; P, D, H light theirs; a cut credit lights Edited) — the
// playlist's own role LINE is deliberately not consulted, because a tile makes a
// claim about one video, not about the run it came from. No new mapping: the
// names are ROLE_TABS, the hues are ROLE_TAB_COLORS, the tags are his.
const reelRoleTabs = (r) => {
  const t = tagsOf(r);
  return [
    t.includes("D") && !tagNoConcept(r),
    t.includes("P"),
    t.includes("D"),
    t.includes("H"),
    cutByMeReel(r),
  ];
};

// ===== THE SET LIST, BY ROLE (Sep 22 2026, Miles) =====
// "the set list should be categorized by the hosting, edited, produced,
// directed". Membership is DERIVED from his own role tags, never hand-listed:
// every reel outside Off the Clock, ranked by its own play count,
// dealt into the four groups in this order. A reel is taken by the FIRST group
// it qualifies for, so it appears exactly once on the page.
// Tyler build (Nov 20 2026): the Set List is his five picks only, the
// SET_LIST_DESCS keys, in the order he wrote them. The role groups and the
// 15-tile catalog tier under them are gone (spec "Dies").
const SET_LIST_FEATURED = Object.keys(SET_LIST_DESCS).flatMap(title => {
  for (let e = 0; e < portfolio.length; e++) {
    const r = portfolio[e].reels.findIndex(x => x.title === title);
    if (r >= 0) return [{ e, r, reel: portfolio[e].reels[r] }];
  }
  return [];
});

// Where a tile goes. #/case/<slug> is the deep link this site already had; since
// the Tyler build (Nov 20 2026) it opens that video's own page (CasePage). Slug is
// derived from the title by the same `slugify` CASE_INDEX is built with, so a tile
// can only ever point at a real entry; anything else falls back to #/work.
const caseHref = (reel) => { const s = slugify(reel.title); return s && CASE_INDEX[s] ? `#/case/${s}` : "#/work"; };
// Nov 30 2026, Miles: "when i push the acrobat, it should go straight to the video
// highlighed in its corresponding campaign". A thumbnail opens the chapter page at
// #/work/<chapter>/at/<case-slug>: the page scrolls to that video's campaign and
// its carousel starts on (and highlights) that video. First non-mirror section
// holding the reel wins. A reel no chapter shows (Off the Clock past its 15)
// keeps its own page.
const reelHref = (reel) => {
  const s = slugify(reel.title);
  if (!s || !CASE_INDEX[s]) return "#/work";
  for (const b of shelfStats()) for (const ev of b.playlists) {
    if (!b.mirror && !ev.mirror && ev.reels.includes(reel)) return `#/work/${b.slug}/at/${s}`;
  }
  return caseHref(reel);
};

// The play glyph + count that rides the bottom-left of every tile, both tiers.
function TilePlays({ reel }) {
  return (
    <span style={{
      position: "absolute", left: 12, bottom: 10, display: "inline-flex", alignItems: "center", gap: 6,
      fontFamily: F, fontSize: 13, fontWeight: 600, color: "#FFFFFF" /* on media */, fontVariantNumeric: "tabular-nums",
      textShadow: "0 1px 3px rgba(0,0,0,0.6)", pointerEvents: "none",
    }}><IcPlay s={11} c="#FFFFFF" />{playsLabel(reel)}</span>
  );
}

// ONE <video> in this whole section, mounted inside whichever featured tile is
// active — the site's one-video law, kept the way the rest of the file keeps it.
// Active = the tile with the most of itself on screen (phones, where the tiles
// stack and you scroll through them one at a time), or the tile the pointer is
// on (desktop, where all five are on screen at once and the hover is the tell).
// Every other tile is its poster, which is what `thumbOf` exists for.
function SetListTile({ item, live, onActivate, innerRef }) {
  const reel = item.reel;
  const tabs = reelRoleTabs(reel);
  // His signed case write-ups keep their size; a published caption (REEL_DESCS) sits a step
  // quieter and one paragraph only (design + tyler checks, Sep 22 2026). No new copy either way.
  const cased = !!SET_LIST_DESCS[reel.title];
  const paras = (SET_LIST_DESCS[reel.title] || (REEL_DESCS[reel.title] ? [REEL_DESCS[reel.title]] : [])).slice(0, cased ? 99 : 1);
  const why = REEL_WHY[reel.title] || null;
  return (
    <div style={{ minWidth: 0 }}>
      <a href={reelHref(reel)} ref={innerRef}
        onMouseEnter={onActivate} onFocus={onActivate}
        aria-label={`Play ${reel.title}`}
        style={{ position: "relative", display: "block", aspectRatio: "3 / 4", overflow: "hidden", background: "#111", textDecoration: "none" }}>
        {live
          ? <video src={srcOf(reel)} poster={thumbOf(reel)} muted loop playsInline autoPlay preload="metadata"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          : <img src={thumbOf(reel)} alt="" loading="lazy" decoding="async"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />}
        <span style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 55%, rgba(0,0,0,0.60))", pointerEvents: "none" }} />
        <TilePlays reel={reel} />
      </a>
      <div style={{ padding: "13px 16px 0 0" }}>
        <p style={{ fontFamily: F, fontSize: 14.5, fontWeight: 700, color: C.white, lineHeight: 1.3, margin: "0 0 4px" }}>{reel.title}</p>
        <p style={{ fontFamily: F, fontSize: 12, color: C.gray, margin: "0 0 8px", fontVariantNumeric: "tabular-nums" }}>{playsLabel(reel)} plays</p>
        {/* Chips: only the roles this reel earned, lit in the role's own hue —
            the same word in the same colour the matrix and the timeline use. */}
        <span style={{ display: "flex", flexWrap: "wrap", gap: 5, margin: "0 0 7px" }}>
          {tabs.map((on, n) => on && (
            <span key={ROLE_TABS[n]} style={{
              fontFamily: F, fontSize: 10.5, fontWeight: 600, lineHeight: 1.3, borderRadius: 4, padding: "2px 7px", whiteSpace: "nowrap",
              color: inkHue(ROLE_TAB_COLORS[ROLE_TABS[n]]), background: tabFill(ROLE_TAB_COLORS[ROLE_TABS[n]]), border: `1px solid ${tabEdge(ROLE_TAB_COLORS[ROLE_TABS[n]])}`,
            }}>{ROLE_TABS[n]}</span>
          ))}
        </span>
        {paras.map((p, n) => (
          <p key={n} style={{ fontFamily: F, fontSize: cased ? 13 : 12, color: cased ? "var(--c-sub)" : C.gray, lineHeight: 1.55, margin: "0 0 9px", maxWidth: "46ch", textWrap: "pretty" }}>{p}</p>
        ))}
        {/* Why it mattered, his two strings, reason then production detail. */}
        {why && (
          <>
            <p style={{ fontFamily: F, fontSize: 13, color: "rgba(var(--c-ink-rgb),0.84)", lineHeight: 1.55, margin: "0 0 3px", maxWidth: "46ch" }}>{why[0]}</p>
            <p style={{ fontFamily: F, fontSize: 12, color: C.gray, lineHeight: 1.5, margin: 0, maxWidth: "46ch" }}>{why[1]}</p>
          </>
        )}
      </div>
    </div>
  );
}

function SetList({ embedded = false }) {
  const [active, setActive] = useState(-1);
  const tiles = useRef([]);
  const ratios = useRef(new Map());
  const io = useRef(null);
  const attachers = useRef([]);
  // Which tile owns the section's single <video>. On a phone the tiles stack, so
  // the observer hands it to whichever one is most on screen. On a desktop all
  // five are fully visible at once and every ratio is 1, so the strictly-greater
  // test below leaves it on the first tile until the pointer moves it — no
  // thrash, no five tiles fighting over one element.
  //
  // The observer is wired from the REF CALLBACK, not from a mount effect, and
  // that is load-bearing: under StrictMode React detaches every ref and
  // re-attaches it around the double-invoked mount, so an effect that reads
  // `tiles.current` on mount can read an array of nulls and silently observe
  // nothing. Measured, not guessed — the first build of this did exactly that
  // and the video never left tile 1. Observing as each node attaches cannot
  // race, because there is no moment where the node exists and the observer
  // has not been told about it.
  const observer = () => {
    if (!io.current && typeof IntersectionObserver !== "undefined") {
      io.current = new IntersectionObserver(entries => {
        entries.forEach(en => ratios.current.set(en.target, en.intersectionRatio));
        let best = 0, bestIdx = -1;
        tiles.current.forEach((el, i) => { const r = el ? (ratios.current.get(el) || 0) : 0; if (r > best) { best = r; bestIdx = i; } });
        setActive(bestIdx);
      }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    }
    return io.current;
  };
  // One STABLE callback per tile: a fresh closure each render would make React
  // detach and re-attach on every state change, which is a churn loop.
  const attach = (i) => (attachers.current[i] || (attachers.current[i] = (el) => {
    const o = observer();
    const prev = tiles.current[i];
    if (prev && o) { o.unobserve(prev); ratios.current.delete(prev); }
    tiles.current[i] = el;
    if (el && o) o.observe(el);
  }));
  useEffect(() => () => { if (io.current) { io.current.disconnect(); io.current = null; } ratios.current.clear(); }, []);
  return (
    <section id="set-list" style={{ padding: embedded ? "0 0 56px" : "24px clamp(24px, 5vw, 80px) 64px" }}>
      {/* 1400 so five text columns are five readable columns. At the old
          860-ish measure each one lands near 30 characters, which is a word a
          line and reads as broken rather than as five write-ups. */}
      <div style={{ maxWidth: 1400, margin: "0 auto" }}>
        <FadeIn>
          <h2 className="serif-h chap-h" style={{ margin: "0 0 32px 0" }}>The Set List</h2>
        </FadeIn>
        <div className="set-grid">
          {SET_LIST_FEATURED.map((item, n) => (
            <SetListTile key={item.reel.title} item={item} live={n === active}
              onActivate={() => setActive(n)}
              innerRef={attach(n)} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ===== CLIENT STRIP (Aug 10 2026) — logos, not text =====
// Miles: "I like this marquee label, just use the logos again like tyler did".
// So the label stays and the row below it becomes real marks.
//
// SOURCING RULE, absolute: an OFFICIAL mark or nothing. Every logo here is the
// brand's real file off Wikimedia Commons, licensed Public domain (PD-textlogo
// — below the threshold of originality, so the copyright is free and only the
// trademark remains, which is exactly the nominative use a portfolio makes).
// No redraws, no lookalikes, no tracing. A brand with no officially sourceable
// mark stays TEXT in the same row rather than getting a fake one — the four
// text entries below are that rule doing its job, not an oversight.
//   Adobe     commons File:Adobe logo and wordmark (2017).svg
//   NFL       commons File:NFL wordmark logo 2008.svg
//   Warriors  commons File:Golden State Warriors wordmark logo.svg
//   Marvel    commons File:Marvel Logo.svg (background plate removed, see the
//             comment inside public/logos/marvel.svg — letterforms untouched)
// NOT SOURCEABLE, kept as text: NAB Show and IBC have no free SVG on Commons at
// all (NAB only as a dated JPG, which has no transparency and would render as a
// white box here); Taco Bell and NWSL have no current mark on Commons either.
//
// The three Adobe shows (MAX, MAX London, Summit) collapse into the one Adobe
// mark: three near-identical wordmarks in an eight-item row read as padding, and
// the shows are named in full on the timeline and every playlist header anyway.
const clientStrip = [
  { name: "Adobe", logo: "/logos/adobe.svg" },
  { name: "NAB Show" },
  { name: "IBC" },
  { name: "NFL", logo: "/logos/nfl.svg" },
  { name: "NWSL" },
  { name: "Marvel", logo: "/logos/marvel.svg" },
  { name: "Golden State Warriors", logo: "/logos/warriors.svg", wide: true },
  { name: "Taco Bell" },
];

// "About the Artist" swipe stack — one word at a time; the labels come and
// go, the person stays. A shared module ticker (useSwipeTick) advances them.
const SWIPE_WORDS = ["Creative", "Producer", "Host", "Director", "Teammate"];
let _swipeTick = 0; const _swipeSubs = new Set(); let _swipeTimer = null;
function useSwipeTick() {
  const [, force] = useState(0);
  useEffect(() => {
    _swipeSubs.add(force);
    if (!_swipeTimer) _swipeTimer = setInterval(() => { _swipeTick++; _swipeSubs.forEach(f => f(v => v + 1)); }, 2600);
    return () => { _swipeSubs.delete(force); if (!_swipeSubs.size && _swipeTimer) { clearInterval(_swipeTimer); _swipeTimer = null; } };
  }, []);
  return _swipeTick;
}
function SwipeWord() {
  const tick = useSwipeTick();
  const idx = tick % SWIPE_WORDS.length;
  const prev = (idx + SWIPE_WORDS.length - 1) % SWIPE_WORDS.length;
  return (
    <span style={{ position: "relative", display: "inline-block", overflow: "hidden", verticalAlign: "bottom" }}>
      {tick > 0 && (
        <span key={`out${tick}`} style={{ position: "absolute", left: 0, top: 0, color: C.mint, whiteSpace: "nowrap", animation: "swipeOut 0.5s cubic-bezier(0.55,0,0.45,1) both" }}>
          {SWIPE_WORDS[prev]}
        </span>
      )}
      <span key={`in${tick}`} style={{ display: "inline-block", color: C.mint, whiteSpace: "nowrap", animation: tick > 0 ? "swipeIn 0.5s cubic-bezier(0.55,0,0.45,1) both" : "none" }}>
        {SWIPE_WORDS[idx]}
      </span>
    </span>
  );
}
// Scroll-triggered count-up stack, styled after Miles's EOY deck: number in
// red, descriptor beside it. Every number is DERIVED from the data, never typed.
function PlaysCounter() {
  const ref = useRef(null);
  const [p, setP] = useState(0); // eased 0..1 progress shared by all rows
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setP(1); return; }
    let started = false;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || started) return;
      started = true; io.disconnect();
      const t0 = performance.now(), dur = 1600;
      const step = (t) => {
        const x = Math.min(1, (t - t0) / dur);
        setP(1 - Math.pow(1 - x, 3));
        if (x < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const rows = [
    [fmtPlays(Math.round(TOTAL_PLAYS * p)), "plays"],
    [fmtPlays(Math.round(TOTAL_LIKES * p)), "likes"],
    // MILES-CLAIM Jul 4: "100+ ... it's a cumulative on all of my creative
    // output" — career total. Floor is now DERIVED (library count rounded
    // down to a ten, "+"), so the counter can never read smaller than the
    // playable library beneath it (123 reels made "100+" an undersell).
    [String(Math.round(Math.floor(TOTAL_REELS / 10) * 10 * p)) + (p >= 1 ? "+" : ""), "videos created"],
  ];
  return (
    <div ref={ref} style={{ margin: "0 0 32px" }}>
      {rows.map(([num, label]) => (
        <div key={label} style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 4 }}>
          <span style={{ fontFamily: F, fontSize: "clamp(30px, 4vw, 46px)", fontWeight: 800, color: "#FA0F00", lineHeight: 1.2, letterSpacing: -1, minWidth: "3.2ch" }}>{num}</span>
          <span style={{ fontFamily: F, fontSize: "clamp(22px, 2.8vw, 32px)", fontWeight: 700, color: C.white, lineHeight: 1.2 }}>{label}</span>
        </div>
      ))}
    </div>
  );
}

// ===== CLIENT STRIP =====
// The label (Aug 10 2026, kept on Miles's "I like this marquee label"): the row
// used to drift eight brand names past with nothing saying what they were, so a
// first-time reader had to guess whether they were clients, credits or
// decoration. Styling is the site's QUIET eyebrow (11px, 700, gray, uppercase,
// 0.16em) rather than the loud mint one, so the marks stay the loudest thing in
// the block. Kill the <span> to kill the label.
const MARQUEE_LABEL = "Selected Clients & Stages";
// STATIC, NOT DRIFTING — my call, flagged for him. Two reasons the motion came
// off: logos are scanned, not read, and a moving row makes the eye chase marks
// it is trying to identify; and he asked for the row to WRAP on mobile, which a
// single-line marquee cannot do (wrapping and horizontal drift are mutually
// exclusive). The unused @keyframes marquee rule was removed Sep 23 2026, so
// restoring the drift means adding that keyframe back first.
//
// Uniform white-on-dark via filter: every mark is a different brand colour
// (Adobe red, NFL red, Warriors blue, Marvel's white knockout), and a row of
// clashing brand colours reads as a sponsor board, not a credit list.
// brightness(0) flattens each mark to black at full alpha, invert(1) lifts it
// to white — shape and transparency survive, colour does not. Opacity 0.72
// keeps them quiet against the work.
const LOGO_H = 28;      // uniform mark height (his 26-30 range)
const LOGO_MAX_W = 112; // ...but a very wide wordmark (Warriors, 5:1) is capped
                        // by width too and scales down inside the box, so one
                        // long mark cannot dominate the row optically.
function Marquee() {
  // Sep 22 2026, Miles: "the clients should be floating and centered". The label centers, the
  // box lines go, and the marks drift past on the site's own drift loop (two copies, seamless),
  // fading at both edges. Reduced-motion users get a still row they can scroll.
  const ref = useRef(null);
  useDriftScroll(ref, 60);
  const marks = (copy) => clientStrip.map(c => c.logo ? (
    <img key={`${copy}-${c.name}`} src={c.logo} alt={copy ? "" : c.name} loading="lazy"
      style={{ height: LOGO_H, maxWidth: LOGO_MAX_W, width: "auto", objectFit: "contain", filter: "brightness(0) invert(1)", opacity: 0.72, display: "block", flexShrink: 0 }} />
  ) : (
    <span key={`${copy}-${c.name}`} style={{ fontFamily: F, fontSize: 14, fontWeight: 600, color: "rgba(var(--c-ink-rgb),0.72)", letterSpacing: 2, textTransform: "uppercase", flexShrink: 0, whiteSpace: "nowrap" }}>{c.name}</span>
  ));
  return (
    <div style={{ width: "100%", padding: "8px 0 0" }}>
      <span style={{ display: "block", textAlign: "center", fontFamily: F, fontSize: 11, fontWeight: 700, color: C.gray, textTransform: "uppercase", letterSpacing: "0.16em", marginBottom: 18 }}>{MARQUEE_LABEL}</span>
      <div ref={ref} className="marquee-scroll" style={{ overflowX: "auto", overflowY: "hidden", overscrollBehaviorX: "contain", WebkitOverflowScrolling: "touch", scrollbarWidth: "none", msOverflowStyle: "none", margin: "0 calc(-1 * clamp(24px, 5vw, 80px))", maskImage: "linear-gradient(90deg, transparent, black 10%, black 90%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 10%, black 90%, transparent)" }}>
        <div style={{ display: "flex", alignItems: "center", width: "max-content", padding: "6px clamp(24px, 5vw, 80px)" }}>
          {[0, 1].map(copy => (
            <div key={copy} data-copy={copy} aria-hidden={copy === 1 ? "true" : undefined} style={{ display: "flex", alignItems: "center", gap: 44, paddingRight: 44 }}>{marks(copy)}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ===== HERO REEL WALL — live muted videos =====
const TILTS = [-3, 2, -1.5, 2.5, -2, 1.5];
function HeroCard({ reel, i, live = true }) {
  const [h, setH] = useState(false);
  // Aug 9 2026: the Specialty Drawer is retired, so every wall card now takes
  // the case-link path that half of them already took — scroll to the player and
  // play this exact reel. The player's own URL-reflect effect then writes
  // #/case/<slug>, so the card lands on the reel's case link without a page swap.
  // Aug 11: the destination moved to #/playlist with the player, so this goes
  // through goPlay. Same reel, same "press a card and it plays" behaviour.
  const open = () => goPlay(reel.e, reel.r);
  const vh = [26, 21, 30, 23][i % 4];
  return (
    <button className="wall-card" onClick={open} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      aria-label={`Play ${reel.title}`}
      style={{
        position: "relative", height: `clamp(170px, ${vh}vh, 300px)`, aspectRatio: "9 / 16", borderRadius: 14, overflow: "hidden", flexShrink: 0,
        border: `1px solid ${h ? alpha(C.mint, 65) : C.border}`, padding: 0, cursor: "pointer",
        background: "#111",
        boxShadow: h ? `0 26px 70px rgba(0,0,0,0.55), 0 0 0 1px ${alpha(C.mint, 25)}, 0 10px 40px ${alpha(C.mint, 20)}` : "0 16px 48px rgba(0,0,0,0.45)",
        // Magnet: the hovered card straightens (rotate 0), lifts, and scales up.
        transform: h ? "translateY(-10px) scale(1.06) rotate(0deg)" : `rotate(${TILTS[i % TILTS.length]}deg)`,
        transition: "transform 0.32s cubic-bezier(0.22,1,0.36,1), box-shadow 0.32s ease, border-color 0.32s ease",
        zIndex: h ? 5 : 1,
      }}>
      {live && !watchOnly(reel)
        ? <video src={srcOf(reel)} poster={thumbOf(reel)} muted loop playsInline autoPlay preload="metadata"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        : <img src={thumbOf(reel)} alt="" loading="lazy" decoding="async"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} onError={e => { e.currentTarget.style.display = "none"; }} />}
      {/* per-card veil — lifts on hover so the card spotlights out of the dim */}
      <span style={{ position: "absolute", inset: 0, background: "rgba(10,10,10,0.55)", opacity: h ? 0 : 1, transition: "opacity 0.3s ease", pointerEvents: "none" }} />
      <span style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 50%, rgba(10,10,10,0.9))" }} />
      <span style={{ position: "absolute", left: 10, right: 10, bottom: 9, textAlign: "left" }}>
        <span style={{ fontFamily: F, fontSize: 11.5, fontWeight: 700, color: "#FFFFFF" /* on media */, lineHeight: 1.25, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{reel.title}</span>
        <span style={{ display: "block", fontFamily: F, fontSize: 10.5, fontWeight: 600, color: "#FFFFFF" /* on media */, marginTop: 3 }}>▶ {playsLabel(reel)} plays</span>
      </span>
      <span className="wall-play" style={{
        position: "absolute", top: "38%", left: "50%", transform: `translate(-50%,-50%) scale(${h ? 1 : 0.6})`,
        width: 44, height: 44, borderRadius: "50%", background: C.mint, display: "flex", alignItems: "center",
        justifyContent: "center", opacity: h ? 1 : 0, transition: "all 0.2s", boxShadow: `0 6px 24px ${alpha(C.mint, 31)}`,
      }}><IcPlay s={15} /></span>
    </button>
  );
}

// Fun row set (Miles Jul 4: "focus on fun emotion and happiness") — games,
// reactions, activations, celebrations. Curated titles, indices derived.
const FUN_ROW_TITLES = [
  "’25 Summit: Ken Jeong Interview",
  "’25 Summit: Acrobat Escape Room",
  "’25 MAX London: Fonts Creator Game",
  "’24 MAX: Attendee Scavenger Hunt",
  "’24 MAX: In-Office Trivia",
  "’25 Summit: Escalator ‘Hot’ Takes",
  "’25 Summit: Over & Under AI Enterprise Activity",
  "’25 Summit: Coca-Cola Activation",
  "’24 MAX: Adobe x Gatorade Activation",
  "TacoBell x Upworthy Feature",
  "’25 MAX London: Arches of Inspiration",
  "Intern Day Creative Cloud",
  "Happy 100th Birthday Miles Davis",
];
const funReels = (() => {
  const flat = [];
  portfolio.forEach((ev, e) => ev.reels.forEach((r, i) => flat.push({ ...r, e, r: i })));
  return FUN_ROW_TITLES.map(t => flat.find(f => f.title === t)).filter(Boolean);
})();

// ===== #/work CARD ROSTERS (Aug 9 2026) — the moments each role card swipes
// through, IG-stories style. DERIVED, never hand-typed: Miles's own
// FUN_ROW_TITLES curation ("focus on fun emotion and happiness") filtered to the
// group, then padded with that group's top-played reels until there are at
// least 4, capped at 6. Re-tagging FUN_ROW_TITLES re-cuts every card for free.
// The cap is a legibility floor, not a data limit: a card 158px wide on a phone
// cannot show ten progress dashes, so a big group cycles its best six.
const CARD_ROSTER_MIN = 4, CARD_ROSTER_MAX = 6;
// Nov 7 2026: lazy, because it reads shelfStats() (see the TDZ note there).
let _roleRosters = null;
const roleRosters = () => _roleRosters || (_roleRosters = (() => {
  // Tyler build (Nov 20 2026): Edits (and the hosting rows on Event Coverage /
  // Hosting) mirror other chapters' videos, so two
  // cards could open on the same clip. Each card's opening clip must be one no
  // earlier card opens on; rotate the roster until it is.
  const opened = new Set();
  return Object.fromEntries(shelfStats().map(b => {
    const reels = b.playlists.filter(ev => b.mirror || !ev.mirror).flatMap(ev => ev.reels);
    const roster = FUN_ROW_TITLES.map(t => reels.find(r => r.title === t)).filter(Boolean);
    [...reels].sort((x, y) => playsNum(y.plays) - playsNum(x.plays)).forEach(r => {
      if (roster.length < CARD_ROSTER_MIN && !roster.includes(r)) roster.push(r);
    });
    let list = roster.slice(0, CARD_ROSTER_MAX);
    const k = list.findIndex(r => !opened.has(r.mp4));
    if (k > 0) list = [...list.slice(k), ...list.slice(0, k)];
    if (list[0]) opened.add(list[0].mp4);
    return [b.slug, list];
  }));
})());
// Where each moment starts, in seconds — a card seeks here BEFORE it shows the
// reel, so it opens on the fun beat instead of a title card. Keyed by IG
// shortcode; anything missing uses the default. TUNABLE: Miles can change any
// single number (or add a row) without touching the card component. The four
// seeded values are the ones from his approved mock, variant D
// (research/card-mock-2026-08-09.html).
const FUN_AT_DEFAULT = 3;
const FUN_AT = {
  "DHb0O45vPtj": 3, // ’25 Summit: Acrobat Escape Room
  "DJAQxdstxfx": 4, // ’25 MAX London: Fonts Creator Game
  "DH9hfTmBvr-": 5, // ’25 Summit: Escalator ‘Hot’ Takes
  "DA_xlkkJYTb": 3, // ’24 MAX: In-Office Trivia
};
const funAtOf = (r) => {
  const at = FUN_AT[shortcodeOf(r)];
  return typeof at === "number" ? at : FUN_AT_DEFAULT;
};

// Hero marquee rows (Miles Jul 4): square album-art tiles drifting left in an
// infinite loop. Hover pauses the row so the magnet/click still work. Sets are
// duplicated (two copies) for a seamless wrap. Two placements: top row (biggest plays,
// About -> What I Do) and fun row (emotion picks, What I Do -> client strip).
// JS scroll-advance marquee (Miles Jul 4 + mobile research): auto-drifts AND is
// finger-swipeable. rAF nudges scrollLeft; hover, pointer-down, or any manual
// scroll pauses it, then it resumes after a short idle. Native momentum + a
// hidden scrollbar give touch users a real swipe. reduced-motion: no drift.
// One drift loop for every marquee on the site: the hero rows and the Type Cut
// rows share it, so touch-swipe, hover-pause, and reduced-motion behave the same.
function useDriftScroll(ref, duration) {
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, idle = 0, paused = false;
    // The loop period is exactly one copy of the cards (the first copy's box,
    // trailing gap included), never scrollWidth / 2: the track's own side padding
    // made that half a copy-and-some, so every wrap jumped ~72 px (design check,
    // Sep 4 2026). A row that fits in one copy has nothing to loop and stays put.
    const copy0 = el.querySelector('[data-copy="0"]');
    if (!el.querySelector('[data-copy="1"]')) return;
    const period = () => (copy0 ? copy0.offsetWidth : el.scrollWidth / 2);
    const speed = () => Math.max(0.3, period() / (duration * 60)); // px/frame ~ old loop feel
    // No frames while the row is off screen (five rows plus the hero rows would
    // otherwise write scrollLeft 60 times a second from the bottom of the page).
    let offscreen = false;
    const io = new IntersectionObserver(([e]) => { offscreen = !e.isIntersecting; }, { threshold: 0 });
    io.observe(el);
    // Chrome snaps scrollLeft to whole pixels, so a sub-pixel step on its own
    // never moves the row (measured Sep 4 2026 in headless Chrome: a 0.415 px
    // step read back as 0 and the hero row sat still). Carry the remainder
    // across frames and write whole pixels; a finger-scroll still lands in
    // scrollLeft and is picked up on the next frame.
    let frac = 0;
    const step = () => {
      if (!paused && !offscreen && el.scrollWidth > el.clientWidth) {
        const pos = el.scrollLeft + frac + speed();
        let whole = Math.floor(pos);
        frac = pos - whole;
        const p = period();
        if (whole >= p) whole -= p; // seamless wrap at exactly one copy
        el.scrollLeft = whole;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Wrap on the scroll event too — native touch momentum keeps scrolling
    // while `paused`, and without this the "infinite" row dead-ends at both
    // seams under a finger.
    const onScroll = () => {
      const p = period();
      if (el.scrollLeft >= p) el.scrollLeft -= p;
      else if (el.scrollLeft < 2 && p > el.clientWidth) el.scrollLeft += p;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const pause = () => { paused = true; };
    const resume = () => { paused = false; };
    const pauseIdle = () => { paused = true; clearTimeout(idle); idle = setTimeout(() => { paused = false; }, 1800); };
    el.addEventListener("mouseenter", pause);
    el.addEventListener("mouseleave", resume);
    el.addEventListener("pointerdown", pause);
    el.addEventListener("pointerup", pauseIdle);       // R3 B3: browsers firing pointer but not touch don't pause forever
    el.addEventListener("pointercancel", pauseIdle);
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("touchend", pauseIdle, { passive: true });
    el.addEventListener("wheel", pauseIdle, { passive: true });
    return () => { cancelAnimationFrame(raf); clearTimeout(idle); io.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("mouseenter", pause); el.removeEventListener("mouseleave", resume);
      el.removeEventListener("pointerdown", pause); el.removeEventListener("pointerup", pauseIdle); el.removeEventListener("pointercancel", pauseIdle);
      el.removeEventListener("touchstart", pause); el.removeEventListener("touchend", pauseIdle); el.removeEventListener("wheel", pauseIdle);
    };
  }, [ref, duration]);
}
function HeroMarqueeRow({ reels, duration, offset }) {
  const ref = useRef(null);
  useDriftScroll(ref, duration);
  return (
    <div ref={ref} className="marquee-scroll" style={{ overflowX: "auto", overflowY: "hidden", overscrollBehaviorX: "contain", WebkitOverflowScrolling: "touch", scrollbarWidth: "none", msOverflowStyle: "none", margin: "0 calc(-1 * clamp(24px, 5vw, 80px))", maskImage: "linear-gradient(90deg, transparent, black 5%, black 95%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 5%, black 95%, transparent)" }}>
      <div style={{ display: "flex", alignItems: "center", width: "max-content", padding: "10px clamp(24px, 5vw, 80px)" }}>
        {[0, 1].map(copy => (
          <div key={copy} data-copy={copy} style={{ display: "flex", alignItems: "center", gap: 18, paddingRight: 18 }}>
            {reels.map((reel, i) => <HeroCard key={`c${copy}-${reel.postUrl}`} reel={reel} i={i + offset} live={_finePointer} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
function HeroRow({ reels = heroReels, duration = 80 }) {
  const rowRef = useRef(null);
  usePlayWhenVisible(rowRef);
  return (
    <div ref={rowRef}>
      <HeroMarqueeRow reels={reels} duration={duration} offset={0} />
    </div>
  );
}

// Parallax depth per card — alternating so neighbours drift at different rates
// (the depth illusion). Deterministic, spread ~0.35 (back) .. ~1.35 (front).
const depthFor = (i) => 0.55 + ((i * 37) % 100) / 100; // 0.55 .. 1.55, pseudo-random but stable

// Full-viewport opening: the work plays behind the words.
// THE HEADLINE ACT — cursor-driven parallax on the wall (transform-only,
// requestAnimationFrame-throttled, no layout thrash) + per-card magnet in HeroCard.
// Touch / no-hover pointers skip the pointer effects entirely.
// ===== INTRO #2 — Live Flip Wall (draft 4, Nov 30 2026) =====
// One <canvas>, painted from a single gold-on-black thumbnail sheet
// (public/intro2/sheet.jpg, 24 frames, ~0.36 MB). Big panels deal pages faster
// and faster, with motion blur, while the camera levels out of a 30° tilt; a
// slanted edge drains the wall to black while the 13 letters of his name land
// one by one as split-flap tiles, each holding a piece of his work; they flip
// to solid gold in a left-to-right wave with a small hop; the card then lifts
// away like the last page. Black + gold only, name only.
// Once per visit (?intro replays · ?intro=1.4 holds one frame for checking).
// Tap / scroll / key skips. Reduced motion: the gold name fades in, nothing moves.
// Brightness is capped (DIM / INK) so the fast page changes stay under the
// WCAG 2.3.1 flash limits — an estimate made from the sheet, not a lab test.
const INTRO2_FORCE = typeof window !== "undefined" && /[?&]intro\b/.test(window.location.search);
const INTRO2_FREEZE = (() => {
  if (typeof window === "undefined") return null;
  const m = /[?&]intro=([\d.]+)/.exec(window.location.search);
  return m ? parseFloat(m[1]) : null;
})();
const INTRO2_WILL_PLAY = (() => {
  if (typeof window === "undefined") return false;
  if (INTRO2_FORCE) return true;
  try { return !sessionStorage.getItem("intro2Seen"); } catch { return true; }
})();
const INTRO2_SHEET = "/intro2/sheet.jpg";
const INTRO2_END = 3.2, INTRO2_HIT = 2.2, INTRO2_OPEN = 0.68, INTRO2_DIM = 0.42, INTRO2_INK = 0.58;
// Start the download with the page, not after React mounts.
const INTRO2_IMG = INTRO2_WILL_PLAY && !_reduceMotion ? Object.assign(new Image(), { src: INTRO2_SHEET }) : null;
// Headline "Musician." — note onsets (swung eighths, 2:1), heights on the staff, valve taps.
const I2_SWING = [0, 0.17, 0.255, 0.425, 0.51, 0.68, 0.765, 0.935, 1.02];
const I2_PITCH = [-0.21, -0.105, -0.315, -0.21, -0.42, -0.315, -0.105, -0.21, 0];
const I2_VALVE = { 2: 1.62, 4: 1.62, 3: 1.82 };

// cubic-bezier(x1,y1,x2,y2) as a function, same curves CSS uses
function i2Bez(x1, y1, x2, y2) {
  return x => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, u = x;
    for (let i = 0; i < 14; i++) {
      const bx = 3 * u * (1 - u) * (1 - u) * x1 + 3 * u * u * (1 - u) * x2 + u * u * u;
      if (bx < x) lo = u; else hi = u;
      u = (lo + hi) / 2;
    }
    return 3 * u * (1 - u) * (1 - u) * y1 + 3 * u * u * (1 - u) * y2 + u * u * u;
  };
}

// Returns draw(t): paints the whole intro at t seconds. No state between frames.
function intro2Painter(cvs, img) {
  const W = window.innerWidth, H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, _isPhone ? 2 : 1.5);
  cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
  const ctx = cvs.getContext("2d");
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const wall = mk(W, H), wctx = wall.getContext("2d");            // pictures: soft anyway, 1x is enough
  const ink = mk(cvs.width, cvs.height), ictx = ink.getContext("2d"); // letters: full sharpness
  const BG = "#0A0A0A", GOLD = "#F5C518";
  const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const eFlip = i2Bez(0.3, 0, 0.1, 1), eCam = i2Bez(0.65, 0, 0.2, 1), eIO = i2Bez(0.6, 0, 0.3, 1);
  const eOut = v => 1 - Math.pow(1 - clamp(v), 3);

  // Panels: 5:9 pages, as big as the screen is tall. Phone = one panel.
  const cols = Math.max(1, Math.min(4, Math.round(W / (H * 5 / 9))));
  let fw = W / cols, fh = fw * 1.8;
  if (fh < H) { fh = H; fw = H / 1.8; }
  const gap = Math.max(4, Math.round(fw * 0.012)), pw = fw - gap, ph = fh - gap;

  // Page turns: start slow, end at ~14 a second. Each page takes D to land, so late ones overlap.
  const T = [], D = 0.12;
  for (let t = 0.12, g = 0.2; t < 2.25; t += g, g = Math.max(0.07, g * 0.9)) T.push(t);

  const page = (f, x, y) => {
    f = ((f % 24) + 24) % 24;
    wctx.drawImage(img, (f % 6) * 320 + 1, ((f / 6) | 0) * 576 + 1, 318, 574, x, y, pw, ph);
  };
  const panel = (x, y, tc, base) => {
    let n = 0; while (n < T.length && tc >= T[n]) n++;      // pages started
    let a = n; while (a > 0 && tc < T[a - 1] + D) a--;      // pages landed
    wctx.save(); wctx.beginPath(); wctx.rect(x, y, pw, ph); wctx.clip();
    page(base + a, x, y);
    for (let k = a; k < n; k++) {
      const off = (1 - eFlip((tc - T[k]) / D)) * ph;
      // shadow the incoming page throws on the one below
      const sh = wctx.createLinearGradient(0, y + off - ph * 0.14, 0, y + off);
      sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.65)");
      wctx.globalAlpha = 1; wctx.fillStyle = sh; wctx.fillRect(x, y + off - ph * 0.14, pw, ph * 0.14);
      // motion blur: where the page was over the last ~13 ms, oldest first
      let i = 0;
      for (let s = 3; s >= 0; s--) {
        const o = s ? (1 - eFlip((tc - s * 0.0045 - T[k]) / D)) * ph : off;
        if (s && o - off < 1.5) continue;
        wctx.globalAlpha = 1 / ++i;
        page(base + k + 1, x, y + o);
      }
      wctx.globalAlpha = 1;
    }
    wctx.restore();
  };

  // Name: two lines, as wide as the screen allows. Every letter is measured and drawn on its own,
  // so each one can flip like a flap on a departures board (and no browser letter-spacing is needed).
  const FAM = "Outfit, system-ui, sans-serif";
  ctx.font = `800 100px ${FAM}`;
  const w100 = (ctx.measureText("SPEARMAN").width || 540) - 14;
  const capR = (ctx.measureText("M").actualBoundingBoxAscent || 70) / 100;
  const fpx = Math.min((_isPhone ? 0.9 : 0.84) * W * 100 / w100, 0.34 * H);
  const FONT = `800 ${fpx.toFixed(1)}px ${FAM}`, lh = fpx * 0.86, cap = fpx * capR, track = -0.02 * fpx;
  ctx.font = FONT;
  const mS = ctx.measureText("S"); // round letters reach a little past the flat ones
  const asc = Math.ceil((mS.actualBoundingBoxAscent || cap) + 1), desc = Math.ceil((mS.actualBoundingBoxDescent || fpx * 0.02) + 1);
  const lw = Math.max(1.25, fpx * 0.009), pad = Math.ceil(lw + 2);
  const snap = v => Math.round(v * dpr) / dpr;
  const LET = [];
  let nameL = 0, nameR = 0;
  ["MILES", "SPEARMAN"].forEach((str, ln) => {
    const full = ctx.measureText(str).width + track * (str.length - 1);
    for (let i = 0; i < str.length; i++) {
      const w = ctx.measureText(str[i]).width;
      const x = ctx.measureText(str.slice(0, i)).width + track * i - full / 2; // kerning kept
      const base = ln ? (cap + lh) / 2 : (cap - lh) / 2;
      // x, y = top-left of this letter's tile, measured from the middle of the screen, on whole pixels
      LET.push({ ch: str[i], w, cx: x + w / 2, x: snap(W / 2 + x - pad) - W / 2, y: snap(H / 2 + base - asc - pad) - H / 2 });
    }
    nameL = Math.min(nameL, -full / 2); nameR = Math.max(nameR, full / 2);
  });
  // Each letter flips four times: lands, a second look, one more while the name holds, then gold.
  const FD = [0.16, 0.13, 0.14, 0.15], WAVE = 0.18, GOLD_ST = 4;
  const rnd = i => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
  LET.forEach((L, i) => {
    L.n = i;
    let a = 0.7; for (let k = 0, g = 0.13; k < i; k++, g *= 0.88) a += g; // landings speed up, like the pages
    L.F = [a, a + 0.14, Math.max(1.72 + rnd(i) * 0.3, a + 0.4), INTRO2_HIT + WAVE * (L.cx - nameL) / (nameR - nameL)];
  });
  const TWc = Math.ceil(Math.max(...LET.map(L => L.w)) + 2 * pad), THc = asc + desc + 2 * pad;
  const tc = mk(Math.ceil(TWc * dpr), Math.ceil(THc * dpr)), tctx = tc.getContext("2d");
  const midP = Math.round((pad + asc - cap / 2) * dpr), midC = midP / dpr; // where the flap splits
  const glyph = (g, L, stroke) => {
    g.font = FONT; g.textAlign = "left"; g.textBaseline = "alphabetic";
    if (stroke) g.strokeText(L.ch, pad, pad + asc); else g.fillText(L.ch, pad, pad + asc);
  };
  // Gold outline = stroke minus fill. A plain strokeText also traces the seams inside each letter
  // (the font's shapes overlap), which shows as stray lines through E, A, M, R.
  const ring = L => {
    if (L.ring) return L.ring;
    const c = mk(tc.width, tc.height), g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.strokeStyle = GOLD; g.lineWidth = 2 * lw; g.lineJoin = "round"; glyph(g, L, true);
    g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; glyph(g, L);
    return (L.ring = c);
  };
  const dark = a => {
    if (a <= 0) return;
    tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.globalCompositeOperation = "source-atop"; tctx.globalAlpha = a;
    tctx.fillStyle = "#000"; tctx.fillRect(0, 0, tc.width, tc.height);
  };
  // Paint one letter in one of its looks into the shared tile: a piece of his work, or solid gold.
  const tile = (L, st, bright) => {
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0); tctx.globalCompositeOperation = "source-over"; tctx.globalAlpha = 1;
    tctx.clearRect(0, 0, TWc + 1, THc + 1);
    if (st >= GOLD_ST) { tctx.fillStyle = GOLD; glyph(tctx, L); return; }
    tctx.fillStyle = BG; glyph(tctx, L);
    tctx.globalCompositeOperation = "source-atop"; tctx.globalAlpha = bright;
    const f = (L.n * 5 + st * 7 + 1) % 24, bw = Math.max(L.w + 2 * pad, THc * 5 / 9) * 1.15, bh = bw * 1.8;
    tctx.drawImage(img, (f % 6) * 320 + 1, ((f / 6) | 0) * 576 + 1, 318, 574, pad + L.w / 2 - bw / 2, THc / 2 - bh * 0.42, bw, bh);
    tctx.globalAlpha = 1; tctx.fillStyle = BG; tctx.fillRect(0, midC - 0.6, TWc, 1.2); // the split across the flap
    tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.globalCompositeOperation = "source-over"; tctx.globalAlpha = 0.85;
    tctx.drawImage(ring(L), 0, 0);
  };
  // Draw the top or bottom half of the tile; sy < 1 squashes it toward the split (a flap seen edge-on).
  const half = (L, top, sy) => {
    if (sy < 0.02) return;
    ctx.save(); ctx.translate(L.x, L.y + midC); ctx.scale(1, sy);
    if (top) ctx.drawImage(tc, 0, 0, tc.width, midP, 0, -midC, tc.width / dpr, midC);
    else ctx.drawImage(tc, 0, midP, tc.width, tc.height - midP, 0, 0, tc.width / dpr, (tc.height - midP) / dpr);
    ctx.restore();
  };
  let goldC = null; // the finished gold name, built once: source for the glow and the pass of light
  const gold = () => {
    if (goldC) return goldC;
    goldC = mk(cvs.width, cvs.height);
    const g = goldC.getContext("2d");
    for (const L of LET) { tile(L, GOLD_ST, 1); g.drawImage(tc, Math.round((W / 2 + L.x) * dpr), Math.round((H / 2 + L.y) * dpr)); }
    return goldC;
  };

  const vig = wctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  vig.addColorStop(0, "rgba(10,10,10,0)"); vig.addColorStop(1, "rgba(10,10,10,.6)");
  const sl = H * 0.18; // slant of the wipe edge

  return t => {
    // 1 — the wall, through one eased camera move (30° tilt + close → level, then a slow push)
    const wp = eIO((t - 1.0) / 0.75), xe = -sl + wp * (W + 2 * sl);
    if (wp < 1) {
      wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.globalAlpha = 1;
      wctx.fillStyle = BG; wctx.fillRect(0, 0, W, H);
      const k = eCam(t / 1.4);
      const sc = (1.75 - 0.75 * k) * (1 + 0.06 * clamp((t - 1.4) / (INTRO2_END - 1.4)));
      wctx.translate(W / 2, H / 2); wctx.rotate(-Math.PI / 6 * (1 - k)); wctx.scale(sc, sc);
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= cols; c++) {
        panel((c - (cols - 1) / 2) * fw - fw / 2 + gap / 2, r * fh - fh / 2 + gap / 2,
          t - (c + 1) * 0.03 - (r + 1) * 0.02, c * 7 + r * 11 + 48);
      }
      wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.globalAlpha = 1;
      wctx.fillStyle = vig; wctx.fillRect(0, 0, W, H);
    }

    // 2 — screen: black, then the wall wherever the wipe has not reached yet
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    const li = clamp((t - 0.7) / 0.25); // letters arriving
    if (wp < 1) {
      ctx.save(); ctx.beginPath();
      ctx.moveTo(xe + sl / 2, 0); ctx.lineTo(W + 1, 0); ctx.lineTo(W + 1, H); ctx.lineTo(xe - sl / 2, H);
      ctx.closePath(); ctx.clip();
      // Bright while the pages are still slow enough to read (3 turns), down to DIM before they speed up,
      // then a step further back as the name arrives.
      const dim = INTRO2_DIM + (INTRO2_OPEN - INTRO2_DIM) * (1 - eIO((t - 0.5) / 0.3));
      ctx.globalAlpha = dim * clamp(t / 0.18) * (1 - 0.45 * li);
      ctx.drawImage(wall, 0, 0, W, H);
      ctx.restore();
    }

    // 3 — the glow under the gold, growing as the gold runs across the name.
    // Only the shadow is wanted, so the picture itself is drawn off-screen and its shadow thrown back.
    const gT = t - INTRO2_HIT - FD[3];
    if (gT > 0) {
      ctx.save();
      ctx.shadowColor = `rgba(245,197,24,${(clamp(gT / WAVE) * (0.25 + 0.6 * (1 - eOut((gT - WAVE) / 0.6)))).toFixed(3)})`;
      ctx.shadowBlur = fpx * 0.3 * dpr; ctx.shadowOffsetX = 2 * W * dpr;
      ctx.drawImage(gold(), -2 * W, 0, W, H);
      ctx.restore();
    }

    // 4 — the name: every letter is its own flap. Top half of the new look shows at once, the old top
    // falls forward and darkens, then the new bottom swings down and brightens.
    const s = 1 + 0.18 * (1 - eOut((t - 0.7) / 0.9));
    const bright = INTRO2_INK + (0.94 - INTRO2_INK) * eIO((t - 1.5) / 0.6);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(s, s);
    for (const L of LET) {
      let n = 0; while (n < 4 && t >= L.F[n]) n++; // flips started
      if (!n) continue;
      const p0 = Math.pow(clamp((t - L.F[n - 1]) / FD[n - 1]), 1.5);  // falls faster as it goes
      const p = n === 1 ? 0.5 + 0.5 * p0 : p0;                        // first landing: only the bottom swings
      if (p >= 1) {
        const u = n === GOLD_ST ? t - L.F[3] - FD[3] : 1;             // gold just landed: a small hop, like a valve
        tile(L, n, bright);
        if (u < 0.7) {
          const px = L.x + pad + L.w / 2, py = L.y + midC, z = 1 + 0.07 * Math.exp(-10 * u);
          ctx.save(); ctx.translate(px, py - 0.07 * fpx * Math.exp(-7 * u) * Math.sin(2 * Math.PI * u / 0.3)); ctx.scale(z, z); ctx.translate(-px, -py);
          ctx.drawImage(tc, L.x, L.y, tc.width / dpr, tc.height / dpr);
          ctx.restore();
        } else ctx.drawImage(tc, L.x, L.y, tc.width / dpr, tc.height / dpr);
        continue;
      }
      tile(L, n, bright); half(L, true, 1);
      if (n > 1) { tile(L, n - 1, bright); half(L, false, 1); }
      if (p < 0.5) { if (n > 1) { dark(1.2 * p); half(L, true, Math.cos(p * Math.PI)); } }
      else { tile(L, n, bright); dark(0.9 * (1 - p)); half(L, false, -Math.cos(p * Math.PI)); }
    }
    ctx.restore();

    // the wipe's leading edge: one thin gold line
    if (wp > 0 && wp < 1) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 6 * wp * (1 - wp));
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.shadowColor = GOLD; ctx.shadowBlur = 18 * dpr;
      ctx.beginPath(); ctx.moveTo(xe + sl / 2, 0); ctx.lineTo(xe - sl / 2, H); ctx.stroke();
      ctx.restore();
    }

    // 5 — one pass of light across the gold name
    const sw = (t - INTRO2_HIT - 0.42) / 0.5;
    if (sw > 0 && sw < 1) {
      ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.globalCompositeOperation = "source-over"; ictx.globalAlpha = 1;
      ictx.clearRect(0, 0, ink.width, ink.height); ictx.drawImage(gold(), 0, 0);
      ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const x = -W * 0.25 + eIO(sw) * W * 1.5, b = W * 0.09;
      const g = ictx.createLinearGradient(x - b, 0, x + b, b * 0.7);
      g.addColorStop(0, "rgba(255,247,205,0)"); g.addColorStop(0.5, "rgba(255,247,205,.9)"); g.addColorStop(1, "rgba(255,247,205,0)");
      ictx.globalCompositeOperation = "source-in"; ictx.fillStyle = g; ictx.fillRect(0, 0, W, H);
      ictx.globalCompositeOperation = "source-over";
      ctx.drawImage(ink, 0, 0, W, H);
    }
  };
}

function IntroFlipWall() {
  const [on, setOn] = useState(INTRO2_WILL_PLAY);
  const [out, setOut] = useState(false);
  const cvsRef = useRef(null);
  const skipRef = useRef(() => {});
  useEffect(() => {
    if (!on) return;
    try { sessionStorage.setItem("intro2Seen", "1"); } catch { /* private mode: plays again next visit */ }
    let dead = false, started = false, raf = 0;
    const finish = () => { if (!dead) { dead = true; setOut(true); } };
    skipRef.current = finish;
    const evs = ["pointerdown", "wheel", "keydown", "touchmove"];
    evs.forEach(e => window.addEventListener(e, finish, { passive: true }));
    document.documentElement.style.overflow = "hidden";
    const timers = [];
    const img = INTRO2_IMG;
    if (_reduceMotion || !img) timers.push(setTimeout(finish, 1500));
    else {
      timers.push(setTimeout(() => { if (!started) finish(); }, 2500)); // slow line: skip the intro, never stall the site
      const imgReady = new Promise((res, rej) => {
        if (img.complete && img.naturalWidth) return res();
        img.addEventListener("load", res, { once: true }); img.addEventListener("error", rej, { once: true });
      }).then(() => (img.decode // decode off the main thread, but never wait on it (a background tab may not answer)
        ? Promise.race([img.decode().catch(() => {}), new Promise(r => timers.push(setTimeout(r, 300)))])
        : null));
      // Outfit arrives through an @import further down the page, so ask until the face exists (cap 0.9 s).
      const fontReady = new Promise(res => {
        const f0 = performance.now();
        const ask = () => {
          if (dead || !document.fonts || !document.fonts.load) return res();
          document.fonts.load("800 100px Outfit").then(got => {
            if ((got && got.length) || performance.now() - f0 > 900) res();
            else timers.push(setTimeout(ask, 60));
          }).catch(res);
        };
        ask();
      });
      Promise.all([imgReady, fontReady]).then(() => {
        if (dead || !cvsRef.current) return;
        started = true;
        const draw = intro2Painter(cvsRef.current, img);
        if (INTRO2_FREEZE != null) { draw(INTRO2_FREEZE); return; }
        let t0 = 0; // clock starts on the first frame the screen really paints (a tab opened in the background waits)
        const tick = now => {
          if (dead) return;
          if (!t0) t0 = now;
          const t = Math.max(0, (now - t0) / 1000);
          try { draw(Math.min(t, INTRO2_END)); } catch (e) { console.warn("intro2 skipped:", e); finish(); return; }
          if (t >= INTRO2_END) finish(); else raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }).catch(e => { console.warn("intro2 skipped:", e); finish(); });
    }
    return () => {
      dead = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout);
      evs.forEach(e => window.removeEventListener(e, finish));
      document.documentElement.style.overflow = "";
    };
  }, [on]);
  useEffect(() => {
    if (!out) return;
    document.documentElement.style.overflow = "";
    window.dispatchEvent(new Event("intro2:done")); // Home's headline starts as the intro lifts
    const t = setTimeout(() => setOn(false), 620);
    return () => clearTimeout(t);
  }, [out]);
  if (!on) return null;
  return (
    <div className={"i2" + (out ? " i2-out" : "")}>
      <style>{`
        .i2{position:fixed;inset:0;z-index:9999;background:#0A0A0A;overflow:hidden;transition:transform .55s cubic-bezier(.7,0,.2,1);will-change:transform}
        .i2::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:#F5C518;opacity:0}
        .i2-out{transform:translateY(-101%);pointer-events:none}
        .i2-out::after{opacity:1}
        .i2-c{position:absolute;inset:0;width:100%;height:100%;display:block}
        .i2-rm{display:none}
        .i2-skip{position:absolute;right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));z-index:2;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(10,10,10,.55);color:#fff;font-family:${F};font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;animation:i2skip .3s ease .4s forwards;transition:background .15s,border-color .15s}
        .i2-skip:hover,.i2-skip:focus-visible{background:rgba(255,255,255,.14);border-color:#fff;outline:none}
        .i2-out .i2-skip{display:none}
        @keyframes i2skip{to{opacity:1}}
        @media (max-width:640px){.i2-skip{right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));font-size:12px;padding:0 16px}}
        @media (prefers-reduced-motion: reduce){
          .i2{transition:opacity .45s ease}
          .i2-out{transform:none;opacity:0}
          .i2-c,.i2::after{display:none}
          .i2-rm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font-family:${F};font-weight:800;text-transform:uppercase;line-height:.86;letter-spacing:-.02em;font-size:min(15vw,40vh);white-space:nowrap;color:#F5C518;animation:i2rm .6s ease .1s both}
          @keyframes i2rm{from{opacity:0}to{opacity:1}}
        }
      `}</style>
      <canvas ref={cvsRef} className="i2-c" aria-hidden="true" />
      <div className="i2-rm" aria-hidden="true">Miles<br />Spearman</div>
      <button type="button" className="i2-skip" onClick={() => skipRef.current()} aria-label="Skip intro">Skip intro <span aria-hidden="true">→</span></button>
    </div>
  );
}

function OpeningWall() {
  const wrapRef = useRef(null);
  const collageRef = useRef(null);
  const cardRefs = useRef([]);
  const wordsRef = useRef(null);
  // Headline entrance waits for the intro to lift (or plays straight away when there's no intro).
  const [wordsGo, setWordsGo] = useState(!INTRO2_WILL_PLAY);
  useEffect(() => {
    if (wordsGo) return;
    const start = () => setWordsGo(true);
    window.addEventListener("intro2:done", start);
    const t = setTimeout(start, 6000);
    return () => { window.removeEventListener("intro2:done", start); clearTimeout(t); };
  }, [wordsGo]);
  const veilRef = useRef(null);
  // Play the wall only while it's on screen — muted videos otherwise burn CPU.
  usePlayWhenVisible(wrapRef);

  // Scroll-dissolve (Miles Jul 4): as you scroll the opening, the triad
  // EVAPORATES and the dim veil LIFTS so the reels brighten into tappability.
  // Applied imperatively via refs (no setState) so the 84-card wall never
  // re-renders on scroll. reduced-motion: leave everything at rest.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const h = window.innerHeight || 1;
      const p = Math.min(1, Math.max(0, window.scrollY / (h * 0.85))); // 0..1 over ~first screen
      if (wordsRef.current) { wordsRef.current.style.opacity = String(1 - Math.min(1, p * 1.25)); wordsRef.current.style.transform = `translateY(${(-p * 26).toFixed(1)}px)`; }
      if (veilRef.current) veilRef.current.style.opacity = String(1 - p); // veil lifts fully -> reels reach true brightness
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(apply); };
    window.addEventListener("scroll", onScroll, { passive: true });
    apply();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Cursor parallax: pointer position drives a per-card translate, applied
  // imperatively to each wrapper's style (never React state) so 60fps pointer
  // moves cause zero re-renders and no layout thrash — transform only, on GPU.
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || reduce.matches) return; // touch / reduced-motion: no parallax

    const el = wrapRef.current;
    if (!el) return;
    const target = { x: 0, y: 0 };  // where the pointer wants the cards
    const cur = { x: 0, y: 0 };     // eased current offset
    let raf = 0;
    let running = false;

    const MAXX = 26, MAXY = 16; // px budget at the deepest layer

    const frame = () => {
      // ease toward target for a soft, springy follow
      cur.x += (target.x - cur.x) * 0.09;
      cur.y += (target.y - cur.y) * 0.09;
      cardRefs.current.forEach((node, i) => {
        if (!node) return;
        const d = depthFor(i);
        node.style.transform = `translate3d(${(cur.x * MAXX * d).toFixed(2)}px, ${(cur.y * MAXY * d).toFixed(2)}px, 0)`;
      });
      // keep running until we've essentially reached the target
      if (Math.abs(target.x - cur.x) > 0.001 || Math.abs(target.y - cur.y) > 0.001) {
        raf = requestAnimationFrame(frame);
      } else {
        running = false;
      }
    };
    const kick = () => { if (!running) { running = true; raf = requestAnimationFrame(frame); } };

    const onMove = (e) => {
      const w = window.innerWidth || 1, h = window.innerHeight || 1;
      // normalize to [-1, 1] around screen center; negate so cards drift AWAY
      // from the cursor (subject leans in, background parallaxes out)
      target.x = -((e.clientX / w) * 2 - 1);
      target.y = -((e.clientY / h) * 2 - 1);
      kick();
    };
    const onLeave = () => { target.x = 0; target.y = 0; kick(); };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={wrapRef} style={{ position: "relative", minHeight: "100svh", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
      {/* video collage backdrop */}
      <div ref={collageRef} style={{ position: "absolute", inset: "-6% -5%", display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center", justifyContent: "center", alignContent: "center", transform: "rotate(-3deg)", animation: _reduceMotion ? "none" : "i2drift 18s ease-in-out infinite alternate" }}>
        {wallReels.map((reel, i) => {
          const live = i < LIVE_WALL;
          // Parallax refs only on live cards (cheap set); poster cards stay static.
          return (
            <div key={reel.postUrl} ref={live ? (n => { cardRefs.current[i] = n; }) : undefined} style={{ flexShrink: 0, willChange: live ? "transform" : "auto" }}>
              <HeroCard reel={reel} i={i} live={live} />
            </div>
          );
        })}
      </div>
      {/* dim so type owns the frame — lifts on scroll (opacity via ref, no re-render) */}
      <div ref={veilRef} style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(var(--c-bg-rgb),0.34) 0%, rgba(var(--c-bg-rgb),0.62) 100%)", pointerEvents: "none", willChange: "opacity" }} />
      {/* the words — evaporate on scroll */}
      <div ref={wordsRef} style={{ position: "relative", textAlign: "center", padding: "0 24px", pointerEvents: "none", willChange: "opacity, transform" }}>
        {/* Aug 27 2026, Miles: "remove the green social producer at adobe maybe make
            it something that it like a sticky note or something more creatively
            chill". Same words, on a sticky note. */}
        <span className="tc-sticky" data-eyebrow="" style={{ display: "inline-block", position: "relative", fontFamily: "'Caveat', cursive", fontSize: 22, fontWeight: 600, lineHeight: 1.15, color: "#3A3323", background: "#FFE97A", padding: "12px 18px 14px", borderRadius: 2, transform: "rotate(-2.5deg)", boxShadow: "0 8px 20px rgba(0,0,0,0.45)", marginBottom: 18 }}>Social Producer @Adobe | San Francisco</span>
        <h1 className={"i2h" + (wordsGo ? " i2h-go" : "")} aria-label="Creative. Producer. Musician." style={{ fontFamily: F, fontWeight: 800, fontSize: "clamp(44px, 8.5vw, 110px)", lineHeight: 0.98, letterSpacing: -2.5, margin: 0, color: C.white }}>
          {/* Creative. — his work runs through the letters like a reel, then the word prints solid.
              Safari holds a step-end animation on its second-to-last keyframe when it ends, so the end state sits at 99.9% as well as 100%. */}
          <span className="i2w i2-creative" aria-hidden="true"><span className="i2reel">Creative</span><span className="i2dot" style={{ color: C.mint }}>.</span></span><br />
          {/* Producer. — three shots, hard cuts: wide, tight, final (his jump-cut edit), framed by a viewfinder */}
          <span className="i2w i2-producer" aria-hidden="true"><span className="i2cut"><span className="i2shot">Producer<span style={{ color: C.mint }}>.</span></span></span><span className="i2vf"><i /><i /><i /><i /><b>REC</b></span></span><br />
          {/* Musician. — letters land as notes on a staff in swung eighths, resolve to the line, then three valve taps */}
          <span className="i2w i2-musician" aria-hidden="true" style={{ color: C.goldInk }}><span className="i2staff"><i /><i /><i /><i /><i /></span>{"Musician.".split("").map((ch, k) => (
            <span key={k} className={"i2n" + (I2_VALVE[k] != null ? " i2v" : "")} style={{ "--t": `${I2_SWING[k]}s`, "--n": `${I2_PITCH[k]}em`, "--k": k, "--v": `${I2_VALVE[k] || 0}s` }}>{ch}</span>
          ))}</span>
        </h1>
        <style>{`
          .i2h{--d0:.35s;--p0:calc(var(--d0) + .72s);--m0:calc(var(--d0) + 1.34s)}
          .i2h .i2w{display:inline-block;position:relative;white-space:nowrap}

          .i2reel{display:inline-block;opacity:0;background-image:url(${INTRO2_SHEET}),linear-gradient(#8a6f12,#8a6f12);background-blend-mode:screen,normal;background-size:600% auto,100% 100%;background-repeat:no-repeat;-webkit-background-clip:text;background-clip:text}
          .i2h-go .i2reel{animation:i2reel .8s step-end var(--d0) forwards}
          @keyframes i2reel{
            0%{opacity:1;color:transparent;background-position:0% 10%,0 0}
            11%{background-position:40% 36%,0 0}
            22%{background-position:80% 62%,0 0}
            33%{background-position:20% 88%,0 0}
            44%{background-position:60% 10%,0 0}
            55%{background-position:100% 36%,0 0}
            66%{background-position:0% 62%,0 0}
            77%{background-position:40% 88%,0 0}
            88%{background-position:80% 36%,0 0}
            99.9%,100%{opacity:1;color:${C.white};background-position:0 0,0 0}
          }
          .i2h-go .i2-creative{animation:i2stamp .5s cubic-bezier(.2,1.5,.4,1) calc(var(--d0) + .8s)}
          @keyframes i2stamp{from{transform:scale(1.07)}to{transform:none}}
          .i2dot{display:inline-block;opacity:0;transform:scale(0)}
          .i2h-go .i2dot{animation:i2dot .4s cubic-bezier(.3,1.9,.5,1) calc(var(--d0) + .86s) forwards}
          @keyframes i2dot{to{opacity:1;transform:none}}

          .i2cut{display:inline-block;opacity:0}
          .i2h-go .i2cut{animation:i2cut .66s step-end var(--p0) forwards}
          @keyframes i2cut{0%{opacity:1;clip-path:inset(-.04em -.03em)}99.9%,100%{opacity:1;clip-path:none}}
          .i2shot{display:inline-block;transform-origin:50% 56%}
          .i2h-go .i2shot{animation:i2shot .66s step-end var(--p0)}
          @keyframes i2shot{0%{transform:scale(.5)}33%{transform:scale(2.2) translateX(9%)}66%,100%{transform:none}}
          .i2vf{position:absolute;inset:.02em -.08em .04em;opacity:0;pointer-events:none}
          .i2h-go .i2vf{animation:i2vf .66s step-end var(--p0)}
          @keyframes i2vf{0%{opacity:1;transform:scale(.6)}33%{opacity:1;transform:none}66%,100%{opacity:0}}
          .i2vf i{position:absolute;width:.16em;height:.16em;border:0 solid ${C.goldInk}}
          .i2vf i:nth-child(1){left:0;top:0;border-width:2px 0 0 2px}
          .i2vf i:nth-child(2){right:0;top:0;border-width:2px 2px 0 0}
          .i2vf i:nth-child(3){left:0;bottom:0;border-width:0 0 2px 2px}
          .i2vf i:nth-child(4){right:0;bottom:0;border-width:0 2px 2px 0}
          .i2vf b{position:absolute;left:.24em;top:.1em;display:flex;align-items:center;gap:.5em;font-size:max(10px,.1em);line-height:1;letter-spacing:.12em;font-weight:700;color:${C.goldInk}}
          .i2vf b::before{content:"";width:.7em;height:.7em;border-radius:50%;background:#FF4B3A}

          .i2staff{position:absolute;left:-.05em;right:-.05em;top:.05em;height:.84em;pointer-events:none}
          .i2staff i{position:absolute;left:0;right:0;height:max(1px,.014em);background:currentColor;opacity:0;transform-origin:0 50%}
          .i2staff i:nth-child(2){top:25%}.i2staff i:nth-child(3){top:50%}.i2staff i:nth-child(4){top:75%}.i2staff i:nth-child(5){top:100%}
          .i2h-go .i2staff i{animation:i2staff 1.62s cubic-bezier(.6,0,.2,1) calc(var(--m0) - .14s) both}
          @keyframes i2staff{0%{opacity:0;transform:scaleX(0)}16%{opacity:.42;transform:scaleX(1)}76%{opacity:.42;transform:scaleX(1)}100%{opacity:0;transform:scaleX(1)}}
          .i2n{display:inline-block;opacity:0}
          .i2h-go .i2n{animation:i2note .16s cubic-bezier(.2,.9,.3,1) calc(var(--m0) + var(--t)) forwards,i2res .5s cubic-bezier(.3,1.5,.5,1) calc(var(--m0) + 1.2s + var(--k) * .014s) forwards}
          .i2h-go .i2n.i2v{animation:i2note .16s cubic-bezier(.2,.9,.3,1) calc(var(--m0) + var(--t)) forwards,i2res .5s cubic-bezier(.3,1.5,.5,1) calc(var(--m0) + 1.2s + var(--k) * .014s) forwards,i2valve .2s cubic-bezier(.4,0,.4,1) calc(var(--m0) + var(--v))}
          @keyframes i2note{from{opacity:0;transform:translateY(calc(var(--n) - .12em)) scale(1.2)}to{opacity:1;transform:translateY(var(--n))}}
          @keyframes i2res{from{transform:translateY(var(--n))}to{transform:none}}
          @keyframes i2valve{50%{transform:translateY(.1em)}}

          @keyframes i2drift{0%{transform:rotate(-3deg) translate3d(0,0,0)}100%{transform:rotate(-3deg) translate3d(-2.5%,-1.5%,0)}}
          @media (prefers-reduced-motion: reduce){
            .i2reel,.i2dot,.i2cut,.i2shot,.i2n,.i2-creative{animation:none!important;opacity:1;transform:none;clip-path:none}
            .i2reel{background:none;color:inherit}
            .i2vf,.i2staff{display:none}
          }
        `}</style>
        <span style={{ display: "inline-flex", marginTop: 34, animation: "cuebounce 1.8s ease-in-out infinite", fontFamily: F, fontSize: 13, fontWeight: 600, color: C.gray, border: `1px solid ${C.border}`, borderRadius: 100, padding: "9px 18px", background: "rgba(var(--c-bg-rgb),0.6)" }}>↓ scroll</span>
      </div>
    </section>
  );
}

// ===== WORK — Spotify-pattern library player =====

function Thumb({ reel, size = 44, radius = 6 }) {
  const [failed, setFailed] = useState(false);
  return (
    <div style={{ width: size, height: size, borderRadius: radius, overflow: "hidden", flexShrink: 0, background: "linear-gradient(135deg, #16302A, #0D1F2E)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      {failed
        ? <IcPlay s={Math.round(size * 0.3)} c="rgba(255,255,255,0.35)" />
        : <img src={thumbOf(reel)} alt="" loading="lazy" onError={() => setFailed(true)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />}
    </div>
  );
}

// Role credit chips — Spotify's "E" tag idiom: small and quiet, riding the sub
// line next to the handle. The words are Miles's own: his Aug-1 email wording
// (ROLE_CREDITS) for the edit credit, then his Aug-10 tag codes spelled out.
// A reel he never tagged renders nothing at all.
// `big` = the Now Playing pane, where the chips sit on their own and can breathe.
// `md` = the bucket-page track rows (Aug 9): Miles's "what was your role in the
// video, it should be super clear, in the first glance" — a recruiter runs their
// eye down a track list, so the credit is set at 13px there, above the 12px
// floor, and never hidden behind hover.
// THREE OR MORE chips drop back to 12px and share one wrapping flex box: a row
// carrying "Mine end to end · Hosted · Directed · Produced" at 13px squeezes the
// handle line out of the track row entirely on a laptop, let alone a phone.
function CreditChip({ reel, big = false, md = false }) {
  const chips = roleChipsOf(reel);
  if (!chips.length) return null;
  const sz = (big || md) && chips.length < 3 ? 13 : 12;
  return (
    // The GROUP may shrink and wrap; an individual chip never may. That split
    // is what lets a four-chip row keep its handle line: the chips take the
    // width they need, wrap among themselves, and the sub line drops to the
    // next line instead of being crushed to zero.
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginRight: big ? 7 : 0, verticalAlign: "0.5px" }}>
      {chips.map(credit => (
        <span key={credit} title={`${credit} (Miles Spearman)`} style={{
          // Never mint: mint already means "playing" or "press this" on this site.
          display: "inline-block", fontFamily: F, fontSize: sz, fontWeight: 600, color: "rgba(var(--c-ink-rgb),0.72)",
          background: "rgba(var(--c-ink-rgb),0.06)", border: `1px solid ${C.border}`, borderRadius: 4,
          padding: big ? "4px 9px" : md ? "2px 8px" : "1px 6px", whiteSpace: "nowrap", lineHeight: 1.3,
          // Never shrink: a half-rendered credit reads as a different claim.
          flexShrink: 0,
        }}>{credit}</span>
      ))}
    </span>
  );
}

function EqBars() {
  return (
    <span style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 14 }} aria-label="Playing">
      {[0, 1, 2].map(i => (
        <span key={i} style={{ width: 3, background: C.mint, borderRadius: 1, animation: `eqbar 0.9s ease-in-out ${i * 0.18}s infinite` }} />
      ))}
    </span>
  );
}

// ===== CAREER TIMELINE — vertical spine, newest first, tap a node to play in place =====
// ── Timeline expand: poster carousel (won the 3-way prototype). Tap a project →
// swipe its reels as 9:16 posters, tap ▶ to play one inline; "Expand" opens a
// detail sheet with the reel's caption + which project it lived under.
function TLMiniBtn({ onMinimize }) {
  return (
    <button onClick={e => { e.stopPropagation(); onMinimize(); }} aria-label="Minimize this reel"
      style={{ fontFamily: F, fontSize: 12, fontWeight: 700, color: C.gray, background: "transparent", border: `1px solid ${C.border}`, borderRadius: 100, padding: "7px 14px", minHeight: 40, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
      ▲ Minimize</button>
  );
}
function TLMinimizeX({ onMinimize }) {
  return (
    <button onClick={e => { e.stopPropagation(); onMinimize(); }} aria-label="Minimize this reel"
      style={{ position: "absolute", top: 8, right: 2, width: 40, height: 40, borderRadius: "50%", border: `1px solid ${C.border}`, background: "rgba(var(--c-surface-rgb),0.5)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)", color: C.white, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, lineHeight: 1, zIndex: 5 }}>✕</button>
  );
}
const nearestChildIdx = (el) => {
  const center = el.scrollLeft + el.clientWidth / 2;
  let best = 0, bestD = Infinity;
  for (let i = 0; i < el.children.length; i++) {
    const c = el.children[i];
    const cc = c.offsetLeft + c.offsetWidth / 2;
    const d = Math.abs(cc - center);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
};
const reelDateStr = (r) => ((r.sub || "").split(" · ").pop() || "").trim();

// ── SwipeStrip (Nov 26 2026): the timeline's carousel, extracted so the
// timeline and Event Coverage run ONE implementation (spec 2026-11-26 §6.3).
// One strip, two views: carousel = posters with center snap; tap one = swipe
// view, one full-width slide per reel. Only the ACTIVE slide mounts a <video>
// (its neighbors show their poster), so a route never holds more than one.
// `swipe` is owned by the page, so opening one strip's videos closes any other.
// Timeline: its original geometry, untouched. Event Coverage (`centered`): the
// first and last cards can sit dead center, ‹ › arrows for a mouse (a mouse
// can't swipe and the dots aren't buttons), 44px tap targets, and per-reel
// lines from the caller (group header, role, feed link, why lines).
function SwipeStrip({ reels, accent, swipe, onSwipe, tlOpen = false, centered = false, top = null, actions = null,
  eyebrowOf, bylineOf, feedHref, extraOf, start = 0 }) {
  const [idx, setIdx] = useState(start);               // active reel (carousel + swipe share it)
  const scRef = useRef(null);                      // carousel pager
  const swRef = useRef(null);                      // swipe pager
  const rafRef = useRef(0);
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);
  // Entering swipe view, jump the pager to the reel you were on in the carousel;
  // back in the carousel, center the card you were on in the swipe view.
  useEffect(() => {
    if (swipe && swRef.current) { const el = swRef.current; el.scrollLeft = idx * el.clientWidth; }
    else if (!swipe && scRef.current) { const el = scRef.current, c = el.children[idx]; if (c) el.scrollLeft = c.offsetLeft + c.offsetWidth / 2 - el.clientWidth / 2; }
  }, [swipe]);
  const track = (ref) => {
    const el = ref.current; if (!el || rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = 0; setIdx(nearestChildIdx(el)); });
  };
  const n = reels.length;
  const at = Math.min(idx, n - 1);
  const active = reels[at];
  if (!active) return null;
  const go = (d) => {
    const el = (swipe ? swRef : scRef).current, j = at + d, c = el && el.children[j];
    if (!c) return;
    el.scrollTo({ left: swipe ? j * el.clientWidth : c.offsetLeft + c.offsetWidth / 2 - el.clientWidth / 2, behavior: "smooth" });
  };
  const tap = centered ? 44 : 40;
  const desc = REEL_DESCS[active.title] || "";
  const eyebrow = eyebrowOf ? eyebrowOf(active) : null;
  const byline = bylineOf ? bylineOf(active) : null;
  const feed = feedHref ? feedHref(active) : null;
  const rootAttrs = tlOpen ? { "data-tl-open": "" } : {};
  const contain = centered ? { containerType: "inline-size" } : null;
  const roundBtn = { width: tap, height: tap, borderRadius: "50%", border: `1px solid ${C.border}`, background: "rgba(var(--c-surface-rgb),0.5)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)", color: C.white, cursor: "pointer", alignItems: "center", justifyContent: "center", lineHeight: 1, zIndex: 5 };
  // Display comes from the .ss-arrow class (hover + fine pointer only), never inline.
  const arrows = centered && (
    <>
      {at > 0 && (
        <button className="ss-arrow" onClick={e => { e.stopPropagation(); go(-1); }} aria-label="Previous video"
          style={{ ...roundBtn, position: "absolute", top: "50%", left: 4, transform: "translateY(-50%)", fontSize: 24 }}>‹</button>
      )}
      {at < n - 1 && (
        <button className="ss-arrow" onClick={e => { e.stopPropagation(); go(1); }} aria-label="Next video"
          style={{ ...roundBtn, position: "absolute", top: "50%", right: 4, transform: "translateY(-50%)", fontSize: 24 }}>›</button>
      )}
    </>
  );
  const dots = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: 12 }}>
      {reels.map((r, i) => (
        <span key={r.postUrl} aria-hidden="true" style={{ width: i === at ? 18 : 6, height: 6, borderRadius: 3, background: i === at ? accent : "rgba(var(--c-ink-rgb),0.25)", transition: "width 0.2s, background 0.2s" }} />
      ))}
    </div>
  );
  const eyebrowEl = eyebrow && (
    <span style={{ display: "block", fontFamily: F, fontSize: 11, fontWeight: 700, color: C.gray, textTransform: "uppercase", letterSpacing: "0.14em", textAlign: "center", margin: "0 0 6px" }}>{eyebrow}</span>
  );
  const bylineEl = byline && (
    <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8 }}>{byline}</span>
  );
  const pill = { fontFamily: F, fontSize: 12.5, fontWeight: 700, borderRadius: 100, minHeight: tap, boxSizing: "border-box", cursor: "pointer" };

  // EXPANDED SWIPE VIEW — full videos, swipe left/right through the project's
  // reels, caption under each. "Minimize" / ✕ returns to the carousel.
  if (swipe) {
    return (
      <div {...rootAttrs} style={{ position: "relative", padding: "12px 0 8px", ...contain }}>
        <button onClick={e => { e.stopPropagation(); onSwipe(false); }} aria-label="Back to carousel"
          style={{ ...roundBtn, display: "inline-flex", position: "absolute", top: 8, right: 2, fontSize: 14 }}>✕</button>
        <div style={{ position: "relative" }}>
          <div ref={swRef} onScroll={() => track(swRef)} className="tl-pager"
            style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
            {reels.map((r, i) => (
              <div key={r.postUrl} style={{ flex: "0 0 100%", scrollSnapAlign: "center", display: "flex", justifyContent: "center", alignItems: "center", padding: "0 8px" }}>
                <div style={{ position: "relative", width: r.landscape ? "min(94%, 380px)" : "min(80%, 260px)", aspectRatio: r.landscape ? "16 / 9" : "9 / 16", borderRadius: 14, overflow: "hidden", background: "#000", boxShadow: i === at ? "0 12px 40px rgba(0,0,0,0.5)" : "none", opacity: i === at ? 1 : 0.45, transition: "opacity 0.25s" }}>
                  {watchOnly(r) ? (
                    <WatchFrame reel={r} radius={14} />
                  ) : i === at ? (
                    <video key={r.postUrl} src={srcOf(r)} poster={thumbOf(r)} controls muted playsInline autoPlay
                      ref={el => { if (el) el.play().catch(() => {}); }}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />
                  ) : (
                    <img src={thumbOf(r)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />
                  )}
                </div>
              </div>
            ))}
          </div>
          {arrows}
        </div>
        {dots}
        <div style={{ maxWidth: 420, margin: "12px auto 0", padding: "0 18px" }}>
          {eyebrowEl}
          <span style={{ display: "block", fontFamily: F, fontSize: 15, fontWeight: 700, color: C.white, lineHeight: 1.25, textAlign: "center" }}>{active.title}</span>
          <span style={{ display: "block", fontFamily: F, fontSize: 12, color: C.gray, marginTop: 4, textAlign: "center" }}>{[`${playsLabel(active)} plays`, reelDateStr(active) || null, `${at + 1} / ${n}`, "swipe"].filter(Boolean).join(" · ")}</span>
          {bylineEl}
          {centered ? (
            <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 2 }}>
              {active.postUrl && (
                <a href={active.postUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                  style={{ display: "inline-flex", alignItems: "center", minHeight: tap, fontFamily: F, fontSize: 12.5, fontWeight: 700, color: C.mint, textDecoration: "none" }}>
                  Watch on {platformOf(active)} ↗</a>
              )}
              {feed && (
                <a href={feed} style={{ display: "inline-flex", alignItems: "center", minHeight: tap, fontFamily: F, fontSize: 12.5, fontWeight: 700, color: C.gray, textDecoration: "none" }}>
                  In the feed ↗</a>
              )}
            </span>
          ) : active.postUrl && (
            <a href={active.postUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
              style={{ display: "block", fontFamily: F, fontSize: 12.5, fontWeight: 700, color: C.mint, textDecoration: "none", marginTop: 8, textAlign: "center" }}>
              Watch on {platformOf(active)} ↗</a>
          )}
          {desc ? (
            <p style={{ fontFamily: F, fontSize: 13, color: "rgba(var(--c-ink-rgb),0.84)", lineHeight: 1.6, margin: "12px 0 0", whiteSpace: "pre-line" }}>{desc}</p>
          ) : null /* Oct 6 2026: no placeholder line. Every other surface shows nothing when a video has no description (the bucket-page rule: "A reel with no entry shows none"). */}
          {extraOf ? extraOf(active) : null}
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
          <button onClick={e => { e.stopPropagation(); onSwipe(false); }} aria-label="Minimize to carousel"
            style={{ ...pill, color: "#0A0A0A", background: accent, border: "none", padding: "9px 20px" }}>
            ▲ Minimize</button>
        </div>
      </div>
    );
  }

  const edge = (r) => r.landscape ? "calc(50cqw - min(44cqw, 170px))" : "calc(50cqw - min(35cqw, 125px))";
  return (
    <div {...rootAttrs} style={{ position: "relative", padding: "16px 0 8px", ...contain }}>
      {top}
      <div style={{ position: "relative" }}>
        <div ref={scRef} onScroll={() => track(scRef)} className="tl-pager"
          style={{ display: "flex", gap: 12, overflowX: "auto", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", padding: centered ? `0 ${edge(reels[n - 1])} 0 ${edge(reels[0])}` : "0 18%", scrollbarWidth: "none" }}>
          {reels.map((r, i) => (
            <div key={r.postUrl} style={{ ...(centered
              ? { flex: "0 0 auto", width: r.landscape ? "min(88cqw, 340px)" : "min(70cqw, 250px)" }
              : { flex: r.landscape ? "0 0 88%" : "0 0 70%", maxWidth: r.landscape ? 340 : 250 }),
              scrollSnapAlign: "center", display: "flex", justifyContent: "center", alignItems: "center" }}>
              <div style={{ position: "relative", width: "100%", aspectRatio: r.landscape ? "16 / 9" : "9 / 16", borderRadius: 14, overflow: "hidden", background: "#000", boxShadow: i === at ? "0 12px 40px rgba(0,0,0,0.5)" : "none", opacity: i === at ? 1 : 0.5, transition: "opacity 0.25s" }}>
                <button onClick={() => { setIdx(i); onSwipe(true); }} aria-label={`Open ${r.title}`}
                  style={{ position: "absolute", inset: 0, border: "none", padding: 0, background: "transparent", cursor: "pointer" }}>
                  <img src={thumbOf(r)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />
                  <span aria-hidden="true" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 52, height: 52, borderRadius: "50%", background: "rgba(0,0,0,0.55)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>▶</span>
                </button>
              </div>
            </div>
          ))}
        </div>
        {arrows}
      </div>
      {dots}
      <div style={{ textAlign: "center", marginTop: 12, padding: "0 16px" }}>
        {eyebrowEl}
        <span style={{ display: "block", fontFamily: F, fontSize: 15, fontWeight: 700, color: C.white, lineHeight: 1.25 }}>{active.title}</span>
        <span style={{ display: "block", fontFamily: F, fontSize: 12, color: C.gray, marginTop: 4 }}>{[`${playsLabel(active)} plays`, reelDateStr(active) || null, "tap to open"].filter(Boolean).join(" · ")}</span>
        {bylineEl}
        <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "center", marginTop: 12, flexWrap: "wrap" }}>
          <button onClick={e => { e.stopPropagation(); onSwipe(true); }}
            style={{ ...pill, color: "#0A0A0A", background: accent, border: "none", padding: "9px 20px" }}>
            Expand</button>
          {active.postUrl && (
            <a href={active.postUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
              style={{ ...pill, color: C.mint, border: `1px solid ${C.border}`, padding: "9px 18px", display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              Watch on {platformOf(active)} ↗</a>
          )}
          {feed && (
            <a href={feed}
              style={{ ...pill, color: C.gray, border: `1px solid ${C.border}`, padding: "9px 18px", display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              In the feed ↗</a>
          )}
          {actions}
        </div>
      </div>
    </div>
  );
}

// Timeline expand: the shared strip in its original geometry, with the
// timeline's own minimize controls. Swipe state is local (one node opens at a time).
function TLExpand({ reels, cat, onMinimize }) {
  const [swipe, setSwipe] = useState(false);
  return (
    <SwipeStrip reels={reels} accent={cat.accent} swipe={swipe} onSwipe={setSwipe} tlOpen
      top={<TLMinimizeX onMinimize={onMinimize} />} actions={<TLMiniBtn onMinimize={onMinimize} />} />
  );
}

// ===== #/timeline — the career timeline as its own page (Miles, Aug 9: "the
// timeline should also be it's own page along with the work playlist, that way
// everything lives in a spot"). Same spine, same nodes, same carousel — it just
// has a permanent address now instead of being a stop on the homepage scroll.
// The homepage door to it was removed Sep 22 2026; the nav and tab bar reach it. =====
// ===== The timeline's role-filter chips =====
// Five tappable chips, one per ROLE_TABS entry, plus All. Single-select — a
// person is asking one question at a time ("what did he host?"), and two answers
// at once is a different question.
// Aug 10 2026, REPLACES the dim behaviour this comment used to describe. Miles
// used the live filter and said: "when i push something i want the other things
// to collapse, so it's easy to see the kind of work that i have done". So a
// miss no longer sits there at 0.25 opacity — it collapses out of the flow and
// the spine becomes a short list of just that kind of work. The old reasoning
// (keep the career shape visible) lost to the thing he actually wanted the
// filter FOR, which is reading one kind of work without the rest in the way.
// Colour: with nothing selected every chip carries its own hue, because with no
// filter running these are five available choices, not five claims. Select one
// and the rest go to the gray treatment, which is the same visual language the
// header matrix uses for off. The selected chip takes the full lit styling —
// hue text, hue fill, hue border — identical to a lit matrix chip, so the same
// word is the same colour everywhere on the site.
// Dec 11 2026, Miles: "i thought we had a section that was Shot". Timeline-only
// sixth chip; the role matrix on cards keeps its five. Lit by the same rule as the
// Shot / Videography role chapter (his role line says shot or shooter).
const TL_SHOT = "Shot";
const TL_SHOT_HUE = "#3CC8C8";
const TL_FILTER_TABS = [...ROLE_TABS.slice(0, 3), TL_SHOT, ...ROLE_TABS.slice(3)];
const tlShotLit = (ev) => /\bshot\b|\bshooter\b/i.test(EVENT_ROLES[ev.event] || "") || ev.reels.some(r => /\bshot\b|\bshooter\b/i.test(roleLineOf(r)));
function TLRoleFilter({ value, onPick }) {
  const base = { fontFamily: F, fontSize: 12.5, fontWeight: 700, lineHeight: 1, borderRadius: 100, padding: "11px 14px", minHeight: 40, cursor: "pointer", whiteSpace: "nowrap", transition: "color 0.2s, background 0.2s, border-color 0.2s" };
  return (
    <div role="group" aria-label="Filter the timeline by role" className="tl-filter"
      style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "0 0 26px" }}>
      <button type="button" aria-pressed={value === null} onClick={() => onPick(null)}
        style={{ ...base, color: value === null ? C.white : "rgba(var(--c-ink-rgb),0.45)", background: value === null ? "rgba(var(--c-ink-rgb),0.08)" : "transparent", border: `1px solid ${value === null ? "rgba(var(--c-ink-rgb),0.22)" : C.border}` }}>All</button>
      {TL_FILTER_TABS.map(tab => {
        const hue = tab === TL_SHOT ? TL_SHOT_HUE : ROLE_TAB_COLORS[tab];
        const on = value === tab;
        const idle = value === null; // nothing selected: every chip shows its hue
        return (
          <button key={tab} type="button" aria-pressed={on}
            // Tapping the live chip clears the filter, so the chip is its own
            // off switch and All is a shortcut rather than the only way back.
            onClick={() => onPick(on ? null : tab)}
            style={{
              ...base,
              color: on || idle ? inkHue(hue) : "rgba(var(--c-ink-rgb),0.30)",
              background: on ? tabFill(hue) : "transparent",
              border: `1px solid ${on ? tabEdge(hue) : idle ? `${hue}3D` : "rgba(var(--c-ink-rgb),0.07)"}`,
            }}>{tab}</button>
        );
      })}
    </div>
  );
}

function CareerTimeline() {
  const [openIdx, setOpenIdx] = useState(null); // eventStats idx of the open node
  const [reelIdx, setReelIdx] = useState(0);    // active reel within the open node
  const [role, setRole] = useState(null);       // active role filter, null = all lit
  const railRef = useRef(null);
  const fillRef = useRef(null);

  // The rail "lights up green" behind you as you scroll — rAF-throttled, reduced-motion-gated.
  useEffect(() => {
    const rail = railRef.current, fill = fillRef.current;
    if (!rail || !fill) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { fill.style.height = "0%"; return; }
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = rail.getBoundingClientRect();
        const prog = Math.max(0, Math.min(1, (window.innerHeight * 0.5 - r.top) / (r.height || 1)));
        fill.style.height = `${prog * 100}%`;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  const toggle = (idx) => { setOpenIdx(o => (o === idx ? null : idx)); setReelIdx(0); };

  // ===== FILTER MODEL (Aug 10 2026) =====
  // One predicate, read in four places (the nodes, the year headers, the year
  // stat lines, the spine hue) so they can never disagree about what is showing.
  const nodeLit = (ev) => role === null || (role === TL_SHOT ? tlShotLit(ev) : !!(TL_NODE_ROLES[ev.idx] || [])[ROLE_TABS.indexOf(role)]);
  const shown = timelineNodes.filter(nodeLit);
  // A year header survives only if that year still has a node under it. Which
  // node OWNS the header is recomputed over the surviving list, so the header
  // always sits on the first VISIBLE node of its year rather than on a collapsed
  // one further up.
  const headerOwner = new Set();
  { let last = null; shown.forEach(ev => { const y = yearOf(ev); if (y !== last) { headerOwner.add(ev.idx); last = y; } }); }
  // Year stat lines recomputed over the filtered set. Miles's brief said these
  // could stay as the unfiltered year totals; I recomputed them instead, because
  // "8 projects · 24 reels · 5.4M plays" printed above three visible cards is the
  // page contradicting itself, and this site's whole rule is that a number on
  // screen describes what is on screen. It is the SAME derivation (metaOf), just
  // run over the filtered nodes — nothing hand-typed, and reverting is one word:
  // swap `filteredYearMeta[yr]` back to `yearMeta[yr]` below.
  const filteredYearMeta = {};
  shown.forEach(ev => { const y = yearOf(ev); (filteredYearMeta[y] = filteredYearMeta[y] || []).push(ev); });
  Object.keys(filteredYearMeta).forEach(y => { filteredYearMeta[y] = metaOf(filteredYearMeta[y]); });
  // The spine takes the active role's hue — his words: "i want the line to
  // change to the color of the label for example 'Hosted'". Mint is the default
  // (no filter), and mint keeps meaning "playing / press this" everywhere else,
  // so it only ever appears here when nothing is filtered.
  const spineHue = role === null ? C.mint : role === TL_SHOT ? TL_SHOT_HUE : (ROLE_TAB_COLORS[role] || C.mint);

  // A node that is open when the filter changes under it would collapse with a
  // playing <video> sealed inside. Close it instead.
  useEffect(() => {
    if (openIdx === null) return;
    const ev = timelineNodes.find(x => x.idx === openIdx);
    if (ev && !nodeLit(ev)) setOpenIdx(null);
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-collapse the open node once it has scrolled fully out of view — "moved
  // on = closed" (also unmounts its <video>). Guarded so it only fires AFTER the
  // card has been seen once, so tapping a card low on the screen (its expanded
  // body rendering below the fold) doesn't snap shut immediately.
  useEffect(() => {
    if (openIdx === null) return;
    const el = document.querySelector("[data-tl-open]");
    if (!el) return;
    let seen = false;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) seen = true;
      else if (seen) setOpenIdx(null);
    }, { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [openIdx]);

  let lastYear = null;
  return (
    <section id="timeline" style={{ padding: "calc(104px + env(safe-area-inset-top)) clamp(24px, 5vw, 80px) 64px" }}>
      <FadeIn>
        {/* 44px tap target, the BucketPage back-link pattern: the back link is
            the only way out of a page route. Goes to the top of the homepage
            (the homepage Timeline block was removed Sep 22 2026). */}
        <a href="#" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: F, fontSize: 13, color: C.gray, textDecoration: "none", minHeight: 44, padding: "10px 12px 10px 0", marginBottom: 2 }}
          onMouseEnter={e => e.currentTarget.style.color = C.mint} onMouseLeave={e => e.currentTarget.style.color = C.gray}>← Back</a>
        <span style={{ fontFamily: F, fontSize: 12, fontWeight: 600, color: C.mint, textTransform: "uppercase", letterSpacing: 3, marginBottom: 12, display: "block" }}>Timeline</span>
        <h1 style={{ fontFamily: F, fontSize: "clamp(28px, 4vw, 48px)", fontWeight: 800, color: C.white, margin: "0 0 8px 0", letterSpacing: -0.5 }}>The Work, In Order</h1>
        <p style={{ fontFamily: F, fontSize: 16, color: C.gray, margin: "0 0 20px 0", maxWidth: 520 }}>Tap a milestone to play it. Newest first.</p>
      </FadeIn>

      {/* ===== Role filter — BUILT Aug 10 (was the deferred mount point) =====
          The five role tabs as tappable chips. Booleans come from TL_NODE_ROLES,
          which is `roleTabsFor` run over the spine, so the header matrix and the
          timeline can never disagree. */}
      <FadeIn><TLRoleFilter value={role} onPick={setRole} /></FadeIn>

      <div className="tl-wrap" style={{ position: "relative", paddingLeft: "var(--gap)" }}>
        {/* The spine takes the filter's colour. The TRACK gets the hue at low
            alpha and the scroll FILL gets it at full strength, so the whole line
            reads as that role rather than only the part you have scrolled past.
            The fill's `height` is written imperatively by the scroll effect
            above; React's style diff only rewrites properties that changed
            between renders, and height is "0%" in the JSX on every render, so
            re-colouring the fill never resets the scroll progress. */}
        <div ref={railRef} aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: "var(--rail)", width: 2, background: role === null ? C.border : `${spineHue}38`, transition: _reduceMotion ? "none" : "background 0.3s ease" }}>
          <div ref={fillRef} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "0%", background: spineHue, boxShadow: `0 0 12px ${spineHue}`, transition: _reduceMotion ? "height 0.12s linear" : "height 0.12s linear, background 0.3s ease, box-shadow 0.3s ease" }} />
        </div>

        {timelineNodes.map((ev) => {
          const yr = yearOf(ev);
          const cat = TL_CAT[ev.chapter] || { accent: C.mint, chip: "" };
          const open = openIdx === ev.idx;
          // A year header renders only where the FILTERED list says it should:
          // on the first surviving node of a year that still has one. A year
          // filtered down to nothing loses its header with it. (`lastYear` is
          // kept for the unfiltered pass so `All` behaves exactly as before.)
          const showYear = role === null ? (yr !== lastYear) : headerOwner.has(ev.idx); lastYear = yr;
          const meta = (role === null ? yearMeta[yr] : filteredYearMeta[yr]) || { count: 0, reels: 0, plays: 0 };
          // Chronological within a project — newest reel first — so the carousel
          // reads in order (e.g. Brand Partnerships: Eyes of Wakanda → NWSL → GSW).
          const reels = [...ev.reels].sort((x, y) => (Number(!!y.landscape) - Number(!!x.landscape)) || (reelDate(y) - reelDate(x)));
          const active = reels[Math.min(reelIdx, reels.length - 1)] || reels[0];
          const desc = active ? (REEL_DESCS[active.title] || "") : "";
          // Filter = COLLAPSE (Aug 10, his call). A node whose booleans don't
          // carry the picked role animates its height to zero and leaves the
          // flow, so what remains is only that kind of work. It stays mounted
          // for the transition, which is why it also goes aria-hidden and
          // untabbable below — an invisible node must not be reachable by
          // keyboard or read by a screen reader. A node with no data behind it
          // has five false cells and collapses like any other miss.
          const lit = nodeLit(ev);
          // Node dots follow the spine's colour while a filter is running; with
          // no filter they keep their TYPE-bucket accent (mint / gold / pink),
          // which is separate information. The card's chip and border keep the
          // bucket accent either way, so "what kind of shoot" never gets
          // overwritten by "what was my role".
          const dotHue = role === null ? cat.accent : spineHue;
          return (
            <Fragment key={ev.idx}>
              {showYear && (
                <div className="tl-year" style={{ position: "sticky", top: 76, zIndex: 3, padding: "16px 0 8px", background: `linear-gradient(180deg, ${C.bg} 0%, ${C.bg} 94%, transparent)` }}>
                  <span style={{ fontFamily: F, fontSize: "clamp(40px, 8vw, 84px)", fontWeight: 800, color: C.red, letterSpacing: -3, lineHeight: 0.9, display: "block" }}>{yr}</span>
                  <span style={{ fontFamily: F, fontSize: 10.5, color: "rgba(var(--c-ink-rgb),0.55)", letterSpacing: 1, textTransform: "uppercase" }}>{meta.count} {meta.count === 1 ? "project" : "projects"} · {meta.reels} {meta.reels === 1 ? "video" : "videos"} · {fmtPlays(meta.plays)} plays</span>
                </div>
              )}
              {/* COLLAPSE SHELL. The 1fr→0fr grid trick is the same animated
                  height collapse the expanded-node body below already uses, so
                  there is one collapse mechanism on this page, not two.
                  The negative-margin / positive-padding pair on the clipping
                  div is load-bearing: the node's dot sits at a NEGATIVE left
                  offset (rail 18px minus gap 46px on a phone = -35px), so a
                  plain overflow:hidden box would clip the dot off every node.
                  Widening the box leftwards past the dot and padding the
                  content back puts the dot inside the clip region while leaving
                  every node's on-screen position exactly where it was. */}
              <div aria-hidden={!lit} style={{ display: "grid", gridTemplateRows: lit ? "1fr" : "0fr", opacity: lit ? 1 : 0, transition: _reduceMotion ? "none" : "grid-template-rows 0.28s ease, opacity 0.22s ease" }}>
                <div style={{ overflow: "hidden", marginLeft: "calc(-1 * (var(--gap) - var(--rail) + 24px))", paddingLeft: "calc(var(--gap) - var(--rail) + 24px)" }}>
              <div style={{ position: "relative", marginBottom: 14 }}>
                <span aria-hidden="true" style={{ position: "absolute", left: "calc(var(--rail) - var(--gap) - 7px)", top: 22, width: open ? 18 : 14, height: open ? 18 : 14, borderRadius: "50%", background: dotHue, boxShadow: `0 0 0 6px ${dotHue}1F`, transition: _reduceMotion ? "width 0.2s, height 0.2s" : "width 0.2s, height 0.2s, background 0.3s ease, box-shadow 0.3s ease" }} />
                <div role="button" tabIndex={lit ? 0 : -1} aria-expanded={open} className="tl-card"
                  onClick={() => toggle(ev.idx)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(ev.idx); } }}
                  onMouseEnter={e => { if (!open) e.currentTarget.style.transform = "translateY(-2px)"; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; }}
                  style={{ display: "grid", gridTemplateColumns: "84px 1fr", gap: 16, alignItems: "center", padding: 14, borderRadius: 14, cursor: "pointer", background: open ? "rgba(var(--c-ink-rgb),0.06)" : C.glass, border: `1px solid ${open ? cat.accent + "66" : C.border}`, transition: "border-color 0.2s, background 0.2s, transform 0.2s" }}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, alignSelf: open ? "start" : "center" }}>
                    <span style={{ position: "relative", width: "100%", aspectRatio: ev.coverLandscape ? "16 / 9" : "9 / 16", borderRadius: 10, overflow: "hidden", background: "#111", display: "block" }}>
                      <img src={ev.cover} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />
                      <span aria-hidden="true" style={{ position: "absolute", right: 6, bottom: 6, width: 22, height: 22, borderRadius: "50%", background: "rgba(0,0,0,0.62)", color: cat.accent, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10 }}>▶</span>
                    </span>
                    {open && (
                      <button onClick={e => { e.stopPropagation(); toggle(ev.idx); }} aria-label="Minimize this reel"
                        style={{ width: "100%", fontFamily: F, fontSize: 10, fontWeight: 700, color: "#0A0A0A", background: cat.accent, border: "none", borderRadius: 8, padding: "8px 2px", cursor: "pointer", letterSpacing: 0.2, whiteSpace: "nowrap" }}>
                        ▲ Minimize</button>
                    )}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span className="tl-cat" style={{ display: "block", fontFamily: F, fontSize: 10, fontWeight: 700, color: inkHue(cat.accent), letterSpacing: 2, textTransform: "uppercase", marginBottom: 4 }}>{cat.chip}</span>
                    <span style={{ display: "block", fontFamily: F, fontSize: "clamp(18px, 2.4vw, 26px)", fontWeight: 800, color: C.white, letterSpacing: -0.4, lineHeight: 1.12 }}>{SECTION_TITLES[SECTION_MERGE[ev.title] || ev.title] || ev.title}</span>
                    {ev.role && <span style={{ display: "block", fontFamily: F, fontSize: 12.5, color: "rgba(var(--c-ink-rgb),0.72)", marginTop: 4, lineHeight: 1.4 }}>{ev.role}</span>}
                    {EVENT_BRANDS[ev.title] && <span className="tl-brands" style={{ display: "block", fontFamily: F, fontSize: 11.5, color: C.gray, marginTop: 5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{EVENT_BRANDS[ev.title]}</span>}
                    <span style={{ display: "block", fontFamily: F, fontSize: 12, color: C.gray, marginTop: 6 }}>{reels.length} {reels.length === 1 ? "video" : "videos"}</span>
                    {ev.totalPlays > 0 && <span style={{ display: "inline-block", fontFamily: F, fontSize: 22, fontWeight: 800, color: C.red, fontVariantNumeric: "tabular-nums", marginTop: 6 }}>{fmtPlays(ev.totalPlays)} plays</span>}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateRows: open ? "1fr" : "0fr", gridTemplateColumns: "minmax(0, 1fr)", transition: "grid-template-rows 0.4s ease" }}>
                  <div style={{ overflow: "hidden", minWidth: 0 }}>
                    {open && active && (
                      <TLExpand reels={reels} cat={cat} onMinimize={() => toggle(ev.idx)} />
                    )}
                  </div>
                </div>
              </div>
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

// ===== THE FEED (Oct 6 2026): #/feed, a hidden page. No nav link, no home link. =====
// Miles, Sep 26 2026, 3:16 AM (verbatim): "i think there's also a possibility of
// making something where it looks like a scrolling so it's like, if you'd prefer
// to scroll, and then it has the options that I have on my home page, and it's a
// curated playlist. Where I say "choose your algorithm, and they can choose
// hosting , creative direction and edited, aand then it can just start scrolling
// through videos and the description is the mini brief wiht the people on the
// project". At 3:47 AM he set the five doors. Oct 6: build it now, hidden, so he
// can try it on his phone at #/feed; what it replaces is his call later.
// Spec: research/SPEC-2026-10-06-feed-build.md. Look and mechanics: the Feed Cut
// v2 mock (research/mock-2026-09-26-feed-cut-LITE-code-only.html) and the measured
// platform numbers in research/FEED-REFERENCE-2026-09-26-shorts-reels-tiktok.md.
// Nothing on this page is typed. Every door, count, title and credit is read off
// the same rows the home page, the timeline and the playlist read:
//   the door    Hosting = reelRoleTabs[3] · Creative Direction = [2] (Directed; the
//               site has no separate CD tag) · Edited = [4] · Produced = [1] ·
//               Off the Clock = BUCKET_OF. Pinned playlists are skipped, so N per
//               door is the home page's count for the same tag.
//   the eight   one per playlist, highest plays first. A door with fewer than eight
//               playlists (Off the Clock has four) takes a second round, each
//               playlist's next best, before any playlist gives a third.
//   the opener  dealt in door order: a door whose top pick already opens another
//               door opens on its next pick instead (the video stays in its set).
// One <video> for the whole route, made once and moved into the active card's
// slot, so a phone that allowed sound on it keeps allowing it card to card.
const FEED_SIZE = 8;
const FEED_WATCH_MS = 8000; // Auto holds a watch-only row (no mp4, nothing to end) for 8 s
let _feedDoors = null;
// Built on first use, not at module load (it reads BUCKET_OF and the picks, and it
// stays lazy so the door list is computed once, when the feed is first opened).
const feedDoors = () => {
  if (_feedDoors) return _feedDoors;
  const rows = portfolio
    .flatMap(ev => ev.reels.map(reel => ({ reel, ev: ev.event, roles: reelRoleTabs(reel) })));
  const byPlays = (a, b) => playsNum(b.reel.plays) - playsNum(a.reel.plays);
  const sum = (xs) => xs.reduce((s, x) => s + playsNum(x.reel.plays), 0);
  const defs = [
    { id: "hosting", label: "Hosting", hue: ROLE_TAB_COLORS.Hosted, test: x => x.roles[3] },
    { id: "creative-direction", label: "Creative Direction", hue: ROLE_TAB_COLORS.Directed, test: x => x.roles[2] },
    { id: "edited", label: "Edited", hue: ROLE_TAB_COLORS.Edited, test: x => x.roles[4] },
    { id: "produced", label: "Produced", hue: ROLE_TAB_COLORS.Produced, test: x => x.roles[1] },
    // Oct 11 2026: its own hue in the feed. The What I Do purple (#9B7BFF) is also the
    // Edited role color, so two doors read as one on the chooser; green sits apart from the five.
    { id: "off-the-clock", label: "Off the Clock", hue: "#3DDC97", test: x => BUCKET_OF[x.ev] === "Off the Clock" },
  ];
  // His Set List picks go in first, one per playlist, highest plays first
  // among themselves; the round-robin fills the rest.
  const picks = new Set(Object.keys(SET_LIST_DESCS));
  const openers = new Set(), built = {};
  _feedDoors = defs.map(({ test, ...door }) => {
    const all = rows.filter(test).sort(byPlays);
    // Produced skips what Creative Direction already holds (the two tags overlap most).
    const taken = door.id === "produced" && built["creative-direction"] ? new Set(built["creative-direction"].items.map(x => x.reel)) : null;
    const pool = taken ? all.filter(x => !taken.has(x.reel)) : all;
    const items = [], per = new Map(); // per = videos taken from each playlist so far
    for (const x of pool) {
      if (items.length === FEED_SIZE) break;
      if (!picks.has(x.reel.title) || per.has(x.ev)) continue;
      items.push(x); per.set(x.ev, 1);
    }
    const lead = items.length;
    for (let round = 0; items.length < Math.min(FEED_SIZE, pool.length); round++) {
      const before = items.length;
      for (const x of pool) {
        if (items.length === FEED_SIZE) break;
        if ((per.get(x.ev) || 0) !== round || items.includes(x)) continue;
        items.push(x); per.set(x.ev, round + 1);
      }
      if (items.length === before) break;
    }
    items.splice(lead, items.length - lead, ...items.slice(lead).sort(byPlays));
    const first = items.findIndex(x => !openers.has(x.reel));
    if (first > 0) items.unshift(...items.splice(first, 1));
    if (items[0]) openers.add(items[0].reel);
    // Spacing pass (Oct 10 2026): past his picks (and a pulled-forward opener),
    // no two cards in a row from the same playlist. A card that repeats the one
    // before it trades places with the next card from a different playlist, which
    // moves up and keeps everyone else in order. Same eight, same opener; when no
    // other playlist is left, the run stays as it is.
    for (let i = Math.max(1, first >= lead ? lead + 1 : lead); i < items.length; i++) {
      if (items[i].ev !== items[i - 1].ev) continue;
      const j = items.findIndex((x, k) => k > i && x.ev !== items[i - 1].ev);
      if (j > i) items.splice(i, 0, ...items.splice(j, 1));
    }
    return (built[door.id] = { ...door, items, count: all.length, plays: sum(all), setPlays: sum(items) });
  });
  return _feedDoors;
};

// Oct 11 2026 day/night toggle. <html data-theme> is set before first paint by
// the inline script in index.html; the Nav button flips it. The feed player
// (.fd-run) re-declares the dark values so it stays a dark room in both themes.
const THEME_CSS = `
:root {
  --c-bg: #0A0A0A; --c-white: #FFFFFF; --c-mint: #FFFFFF; --c-gray: #888888; --c-darkGray: #1A1A1A;
  --c-glass: rgba(255,255,255,0.05); --c-border: rgba(255,255,255,0.08); --c-goldInk: #F5C518;
  --c-ink-rgb: 255,255,255; --c-surface-rgb: 0,0,0; --c-bg-rgb: 10,10,10; --c-hue-ink: 100%; --c-tint: 100%;
  --c-pop: #141414; --c-shell: #0D0D0D; --c-card: #111; --c-line: #262626; --c-lineHi: #3a3a3a;
  --c-chipLine: #2c2c2c; --c-chipInk: #cfcfcf; --c-meta: #9a9a9a; --c-meta2: #8a8a8a; --c-sub: #b8b8b8;
  color-scheme: dark;
}
:root[data-theme="light"] {
  --c-bg: #FFFFFF; --c-white: #0A0A0A; --c-mint: #0A0A0A; --c-gray: #6B6B6B; --c-darkGray: #ECECEA;
  --c-glass: rgba(0,0,0,0.04); --c-border: rgba(0,0,0,0.10); --c-goldInk: #8A6600;
  --c-ink-rgb: 10,10,10; --c-surface-rgb: 255,255,255; --c-bg-rgb: 255,255,255; --c-hue-ink: 60%; --c-tint: 35%;
  --c-pop: #FFFFFF; --c-shell: #FFFFFF; --c-card: #FFFFFF; --c-line: #DCDCD8; --c-lineHi: #B5B5B0;
  --c-chipLine: #D6D6D2; --c-chipInk: #3A3A3A; --c-meta: #6B6B6B; --c-meta2: #6B6B6B; --c-sub: #4A4A4A;
  color-scheme: light;
}
.fd-run {
  --c-bg: #0A0A0A; --c-white: #FFFFFF; --c-mint: #FFFFFF; --c-gray: #888888; --c-darkGray: #1A1A1A;
  --c-glass: rgba(255,255,255,0.05); --c-border: rgba(255,255,255,0.08); --c-goldInk: #F5C518;
  --c-ink-rgb: 255,255,255; --c-surface-rgb: 0,0,0; --c-bg-rgb: 10,10,10; --c-hue-ink: 100%; --c-tint: 100%;
  --c-pop: #141414; --c-shell: #0D0D0D; --c-card: #111; --c-line: #262626; --c-lineHi: #3a3a3a;
  --c-chipLine: #2c2c2c; --c-chipInk: #cfcfcf; --c-meta: #9a9a9a; --c-meta2: #8a8a8a; --c-sub: #b8b8b8;
  color-scheme: dark;
}
body { transition: background-color .2s, color .2s; }
.theme-tog { width: 36px; height: 36px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid var(--c-border); background: var(--c-glass); color: var(--c-white); cursor: pointer; padding: 0; position: relative; }
.theme-tog:hover { background: rgba(var(--c-ink-rgb),0.10); }
@media (max-width: 640px) { .theme-tog::before { content: ""; position: absolute; inset: -4px; } }
`;

const FEED_CSS = `
.fd-choose { font-family: ${F}; color: ${C.white}; padding: calc(104px + env(safe-area-inset-top)) clamp(24px, 5vw, 80px) 64px; }
.fd-choose h1 { font-size: clamp(38px, 6vw, 72px); font-weight: 800; letter-spacing: -1.5px; line-height: 1; margin: 0 0 10px; }
.fd-sub { font-size: 15px; color: ${C.gray}; margin: 0 0 32px; }
.fd-doors { list-style: none; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px; }
.fd-doors > li { min-width: 0; }
.fd-door { display: flex; flex-direction: column; color: ${C.white}; text-decoration: none; border-radius: 14px; outline: none; }
.fd-fr { position: relative; display: block; width: 100%; aspect-ratio: 9 / 16; border-radius: 14px; overflow: hidden; background: ${C.darkGray}; }
.fd-door .fd-fr { max-height: 44vh; }
.fd-fr img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.35s; }
.fd-door .fd-fr::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,0.55), rgba(0,0,0,0) 45%); }
.fd-k { position: absolute; z-index: 1; top: 10px; left: 10px; width: 26px; height: 26px; border-radius: 50%; background: rgba(0,0,0,0.55); font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.fd-tx { display: block; min-width: 0; }
.fd-hue { display: block; height: 3px; border-radius: 2px; margin: 12px 0 8px; }
.fd-l { display: block; font-size: 20px; font-weight: 800; letter-spacing: -0.3px; line-height: 1.1; }
.fd-m { display: block; font-size: 14px; color: ${C.gray}; margin-top: 4px; font-variant-numeric: tabular-nums; }
.fd-m b { color: ${C.gray}; font-weight: inherit; }
.fd-door:hover .fd-fr img, .fd-door:focus-visible .fd-fr img { transform: scale(1.03); }
.fd-door:focus-visible .fd-fr { box-shadow: 0 0 0 2px ${C.white}; }

.fd-run { position: fixed; z-index: 900; top: calc(64px + env(safe-area-inset-top)); left: 0; right: 0; bottom: 0; display: grid; grid-template-rows: 44px minmax(0, 1fr); background: ${C.bg}; color: ${C.white}; font-family: ${F}; }
.fd-run button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
.fd-bar { display: flex; align-items: center; gap: 12px; padding: 0 clamp(24px, 5vw, 80px); min-width: 0; }
.fd-back { display: inline-flex; align-items: center; min-height: 44px; font-size: 13px; color: ${C.gray}; text-decoration: none; white-space: nowrap; flex: none; }
.fd-back:hover, .fd-back:focus-visible { color: ${C.white}; }
.fd-name { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.fd-name i { align-self: center; flex: none; width: 10px; height: 10px; border-radius: 50%; }
.fd-name b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.fd-name small { font-size: 12px; color: ${C.gray}; white-space: nowrap; font-variant-numeric: tabular-nums; }
.fd-ctl { margin-left: auto; display: flex; gap: 4px; flex: none; }
.fd-run .fd-tog { display: flex; align-items: center; min-height: 44px; padding: 0 2px; }
.fd-tog > span { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 15px; border: 1px solid rgba(255,255,255,0.35); background: rgba(0,0,0,0.35); font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; white-space: nowrap; }
.fd-tog[aria-pressed="false"] > span { color: ${C.gray}; border-color: ${C.border}; }
.fd-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.fd-tog[aria-pressed="false"] .fd-dot { background: transparent; box-shadow: inset 0 0 0 1px ${C.gray}; }
.fd-run .fd-tog:disabled { cursor: default; opacity: 0.5; }
.fd-sc { overflow-y: scroll; overflow-x: hidden; scroll-snap-type: y mandatory; overscroll-behavior: contain; scrollbar-width: none; outline: none; }
.fd-sc::-webkit-scrollbar { display: none; }
.fd-card { position: relative; height: 100%; scroll-snap-align: start; scroll-snap-stop: always; display: flex; justify-content: center; padding: 8px 24px 16px; }
.fd-stage { position: relative; height: 100%; aspect-ratio: 9 / 16; max-width: 100%; flex: none; }
.fd-media { position: absolute; inset: 0; border-radius: 14px; overflow: hidden; background: #000; cursor: pointer; isolation: isolate; display: flex; align-items: center; }
.fd-media > img, .fd-vslot, .fd-video { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.fd-vslot { z-index: 1; }
.fd-media > a { z-index: 2; }
.fd-segs { position: absolute; z-index: 4; top: 8px; left: 8px; right: 8px; display: flex; gap: 4px; pointer-events: none; }
.fd-segs i { flex: 1; height: 3px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,0.3); }
.fd-segs b { display: block; height: 100%; width: 0; background: ${C.white}; }
.fd-segs b[data-cur] { background: var(--hue); }
.fd-pz { position: absolute; z-index: 5; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; pointer-events: none; padding-left: 4px; }
.fd-brief { position: absolute; right: calc(100% + 16px); bottom: 0; width: min(300px, calc((100vw - 100%) / 2 - 40px)); max-height: 100%; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; font-size: 14.5px; line-height: 1.45; }
.fd-brief::-webkit-scrollbar { display: none; }
.fd-tdesk { font-size: 22px; font-weight: 800; line-height: 1.18; letter-spacing: -0.2px; margin: 12px 0 6px; text-wrap: pretty; }
.fd-run .fd-ttl { display: none; }
.fd-ctx { font-size: 13px; color: ${C.gray}; margin: 0 0 8px; }
.fd-plays { font-size: 15px; font-weight: 600; color: ${C.red}; margin: 0 0 14px; font-variant-numeric: tabular-nums; }
.fd-desc { margin: 0 0 14px; }
.fd-ppl { margin: 0 0 10px; }
.fd-ppl h3 { font-size: 10.5px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: ${C.gray}; margin: 0 0 4px; }
.fd-ppl p { font-size: 14px; line-height: 1.4; color: rgba(255,255,255,0.82); }
.fd-watch { display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; font-weight: 700; color: ${C.white}; text-decoration: none; white-space: nowrap; }
.fd-watch:hover, .fd-watch:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
.fd-rail { position: absolute; left: calc(100% + 4px); bottom: 0; width: 72px; display: flex; flex-direction: column; align-items: center; }
.fd-rb { height: 78px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; font-size: 11px; line-height: 1.1; color: rgba(255,255,255,0.8); text-decoration: none; text-align: center; }
.fd-rb i { width: 48px; height: 48px; border-radius: 50%; background: rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; }
.fd-rb:hover i, .fd-rb:focus-visible i { background: rgba(255,255,255,0.18); }
.fd-rb em { font-style: normal; height: 26px; line-height: 13px; display: block; }
@media (min-width: 900px) { .fd-brief .fd-watch { display: none; } }
.fd-edge { position: absolute; z-index: 7; right: 24px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 16px; }
.fd-run .fd-edge button { width: 56px; height: 56px; border-radius: 50%; background: rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; }
.fd-run .fd-edge button:hover { background: rgba(255,255,255,0.18); }
.fd-edge button[data-off] { visibility: hidden; }
.fd-end { flex-direction: column; overflow-y: auto; text-align: center; padding: 16px 24px 32px; }
.fd-endin { margin: auto; display: flex; flex-direction: column; align-items: center; }
.fd-rc { font-size: clamp(20px, 2.4vw, 28px); font-weight: 600; line-height: 1.3; font-variant-numeric: tabular-nums; }
.fd-rc b { color: ${C.red}; font-weight: 600; white-space: nowrap; }
.fd-od { list-style: none; display: flex; gap: 16px; justify-content: center; margin: 28px 0 32px; }
.fd-od li { width: 120px; min-width: 0; }
.fd-od a { display: block; color: ${C.white}; text-decoration: none; text-align: left; }
.fd-od .fd-fr { border-radius: 10px; }
.fd-od a:hover .fd-fr img, .fd-od a:focus-visible .fd-fr img { transform: scale(1.03); }
.fd-od .fd-hue { margin: 8px 0 6px; }
.fd-od .fd-l { font-size: 14px; line-height: 1.2; }
.fd-od .fd-m { font-size: 12px; margin-top: 2px; }
.fd-cta { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.fd-cta a { display: inline-flex; align-items: center; min-height: 48px; padding: 0 32px; border-radius: 100px; font-size: 15px; font-weight: 700; color: ${C.white}; text-decoration: none; border: 1px solid ${C.border}; }
.fd-cta a:first-child { background: ${C.white}; color: ${C.bg}; border-color: ${C.white}; }

@media (max-width: 899px) {
  .fd-bar { gap: 10px; padding: 0 8px 0 16px; }
  .fd-name { flex-direction: column; align-items: flex-start; gap: 0; }
  .fd-name i { display: none; }
  .fd-name b { font-size: 14px; max-width: 100%; line-height: 1.2; }
  .fd-name small { font-size: 11px; line-height: 1.2; }
  .fd-tog > span { padding: 0 9px; letter-spacing: 1px; gap: 5px; }
  .fd-card { padding: 0 4px 4px; }
  .fd-media { border-radius: 10px; }
  .fd-rail { display: none; }
  .fd-brief { z-index: 6; left: 0; right: 0; bottom: 0; width: auto; padding: 40px 16px 8px; border-radius: 0 0 10px 10px; background: linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0.5) 55%, rgba(0,0,0,0)); pointer-events: none; text-shadow: 0 1px 6px rgba(0,0,0,0.6); }
  .fd-brief a, .fd-brief button { pointer-events: auto; }
  .fd-tdesk { display: none; }
  .fd-run .fd-ttl { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 4px 0; text-align: left; font-size: 17px; font-weight: 800; line-height: 1.25; }
  .fd-ttl span { flex: 1; min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .fd-ttl svg { flex: none; transition: transform 0.2s; }
  .fd-card.fd-open .fd-ttl svg { transform: rotate(180deg); }
  .fd-card:not(.fd-open) .fd-more { display: none; }
  .fd-card.fd-open .fd-brief { pointer-events: auto; max-height: 80%; padding-top: 12px; background: rgba(10,10,10,0.92); text-shadow: none; }
  .fd-plays { margin-bottom: 0; font-size: 14px; }
  .fd-card.fd-open .fd-plays { margin-bottom: 12px; }
  .fd-end { padding: 20px 16px 24px; }
  .fd-od { gap: 8px; width: 100%; margin: 20px 0 24px; }
  .fd-od li { flex: 1; width: auto; }
  .fd-od .fd-l { font-size: 12.5px; }
  .fd-od .fd-m { font-size: 11px; }
  .fd-cta a { padding: 0 24px; }
}
@media (max-width: 767px) {
  .fd-choose { padding: calc(88px + env(safe-area-inset-top)) 16px 40px; }
  .fd-choose h1 { font-size: 38px; margin-bottom: 8px; }
  .fd-sub { margin-bottom: 16px; }
  .fd-doors { grid-template-columns: 1fr; gap: 6px; }
  .fd-door { flex-direction: row; align-items: center; gap: 14px; padding: 6px 0 10px; border-bottom: 1px solid ${C.border}; border-radius: 0; }
  .fd-door .fd-fr { width: 60px; flex: none; max-height: none; border-radius: 8px; }
  .fd-door .fd-k { width: 20px; height: 20px; font-size: 10px; top: 5px; left: 5px; }
  .fd-door .fd-tx { flex: 1; }
  .fd-door .fd-hue { margin: 0 0 6px; max-width: 80px; }
  .fd-door .fd-l { font-size: 19px; }
  .fd-door .fd-m { font-size: 13px; }
}
@media (max-width: 640px) {
  .fd-run { z-index: 1100; top: 0; padding-top: env(safe-area-inset-top); bottom: calc(56px + env(safe-area-inset-bottom)); }
  .fd-edge { display: none; }
  .fd-bar { touch-action: none; }
  .fd-card { align-items: center; }
  .fd-stage { height: min(100%, calc((100vw - 8px) * 16 / 9)); }
}
@media (hover: none) { .fd-k { display: none; } }
.fd-choose .work-switch { margin: 0 0 24px; }
`;

function FeedPage({ door, view = "project" }) {
  const doors = view === "role" ? feedRoleDoors() : feedDoors();
  const d = doors.find(x => x.id === door);
  return (
    <>
      <style>{FEED_CSS}</style>
      {d ? <FeedRun key={`${view}:${d.id}`} door={d} doors={doors} /> : <FeedChooser key={view} doors={doors} view={view} />}
    </>
  );
}

// Tyler build (Nov 20 2026): #/work/<chapter>/watch/<case> = that chapter's
// videos as a swipe feed, in chapter-page order, starting on the tapped video
// (the run wraps, so every video in the chapter is still in it). Back returns to
// the chapter page. Same FeedRun as the Feed, so the one-video law, autoplay and
// the swipe words are the Feed's own.
const chapterDoor = (bucket, slug) => {
  const g = shelfStats().find(x => x.name === bucket);
  if (!g) return null;
  const rows = g.playlists.flatMap(ev => ev.reels.map(reel => ({ reel, ev: (REEL_HOME.get(reel) || ev).event, roles: reelRoleTabs(reel) })));
  const seen = new Set();
  const uniq = rows.filter(x => !seen.has(reelKey(x.reel)) && seen.add(reelKey(x.reel)));
  const at = Math.max(0, uniq.findIndex(x => slugify(x.reel.title) === slug));
  const items = [...uniq.slice(at), ...uniq.slice(0, at)];
  const hue = ROLE_TAB_COLORS.Hosted;
  const plays = items.reduce((s, x) => s + playsNum(x.reel.plays), 0);
  return { id: `ch-${g.slug}`, label: g.name, hue, items, count: items.length, plays, setPlays: plays, back: `#/work/${g.slug}` };
};
// Nov 30 2026, Miles: "organizes my work for the feed section the same way where I can push
// the little dial and it will switch from By Project / By Role". By project = the five doors
// above, untouched. By role (#/feed/by-role) = the Work page's four role chapters
// (ROLE_CHAPTERS), each a door holding every video in that chapter, in chapter order.
const ROLE_DOOR_HUES = { "Creative Direction": ROLE_TAB_COLORS.Directed, "Production": ROLE_TAB_COLORS.Produced, "Shot / Videography": ROLE_TAB_COLORS["Concept/Script"], [SHELF_EDITS]: ROLE_TAB_COLORS.Edited };
// Openers dealt like the five doors: a door whose first video already opens an earlier
// door starts on its next one (the run wraps, so every video stays in it).
let _feedRoleDoors = null;
const feedRoleDoors = () => {
  if (_feedRoleDoors) return _feedRoleDoors;
  const openers = new Set();
  return (_feedRoleDoors = ROLE_CHAPTER_NAMES
    .map(name => {
      const d = chapterDoor(name, "");
      if (!d || !d.items.length) return null;
      const at = Math.max(0, d.items.findIndex(x => !openers.has(reelKey(x.reel))));
      const items = [...d.items.slice(at), ...d.items.slice(0, at)];
      openers.add(reelKey(items[0].reel));
      const id = d.id.replace(/^ch-/, "");
      return { ...d, items, id, hue: ROLE_DOOR_HUES[name] || d.hue, href: `#/feed/by-role/${id}`, back: "#/feed/by-role" };
    })
    .filter(Boolean));
};
const doorHref = (d) => d.href || `#/feed/${d.id}`;
function ChapterFeedPage({ bucket, slug }) {
  const door = chapterDoor(bucket, slug);
  if (!door || !door.items.length) return <WorkGridPage />;
  return (
    <>
      <style>{FEED_CSS}</style>
      <FeedRun key={`${door.id}:${slug}`} door={door} doors={feedDoors()} />
    </>
  );
}

// Tyler build (Nov 20 2026): #/case/<slug> = one video's own page. The video
// (autoplay, muted), title, credit, plays, his description when one is on file
// (nothing when blank, never invented), and the link to the post.
function CasePage({ slug }) {
  const hit = CASE_INDEX[slug];
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);
  if (!hit) return <WorkGridPage />;
  const reel = portfolio[hit.e].reels[hit.r];
  const tabs = reelRoleTabs(reel);
  const on = ROLE_TABS.filter((_, n) => tabs[n]);
  const paras = SET_LIST_DESCS[reel.title] || (REEL_DESCS[reel.title] ? [REEL_DESCS[reel.title]] : []);
  const ch = chapterOfReel(reel);
  const chSlug = ch ? bucketSlug(ch) : null;
  const wide = !!reel.landscape;
  return (
    <section id="work" style={{ padding: "calc(104px + env(safe-area-inset-top)) clamp(24px, 5vw, 80px) 64px", maxWidth: 1180 + 160, margin: "0 auto" }}>
      <a href={chSlug && shelfBySlug(chSlug) ? `#/work/${chSlug}` : "#/work"} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: F, fontSize: 13, color: C.gray, textDecoration: "none", minHeight: 44, padding: "10px 12px 10px 0", marginBottom: 8 }}>← {chSlug && shelfBySlug(chSlug) ? ch : "All work"}</a>
      <div className={wide ? "case-wrap wide" : "case-wrap"}>
        <div className="case-media">
          {watchOnly(reel) ? (
            <WatchFrame reel={reel} radius={0} />
          ) : (
            <video key={reel.postUrl || reel.title} src={srcOf(reel)} poster={thumbOf(reel)} autoPlay muted playsInline controls loop preload="metadata"
              style={{ width: "100%", aspectRatio: wide ? "16 / 9" : "9 / 16", objectFit: wide ? "contain" : "cover", background: "#000", display: "block" }}
              onError={e => { e.currentTarget.style.display = "none"; }} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <h1 className="serif-h" style={{ fontSize: "clamp(40px, 5vw, 68px)", lineHeight: 0.9, margin: "0 0 18px" }}>{reel.title}</h1>
          {on.length > 0 && (
            <p style={{ fontFamily: F, fontSize: 16, fontWeight: 500, margin: "0 0 6px", lineHeight: 1.4 }}>
              {on.map((t, n) => (
                <span key={t}>{n > 0 && <span style={{ color: C.gray }}> · </span>}<span style={{ color: inkHue(ROLE_TAB_COLORS[t]) }}>{t}</span></span>
              ))}
            </p>
          )}
          <p style={{ fontFamily: F, fontSize: 15, color: C.gray, margin: "0 0 22px", fontVariantNumeric: "tabular-nums" }}>{reel.plays ? `${reel.plays} plays` : "N/A"}</p>
          {paras.map((p, n) => (
            <p key={n} style={{ fontFamily: F, fontSize: 16, color: "var(--c-sub)", lineHeight: 1.6, margin: "0 0 14px", maxWidth: "60ch", textWrap: "pretty" }}>{p}</p>
          ))}
          {reel.postUrl && (
            <a href={reel.postUrl} target="_blank" rel="noopener noreferrer"
              style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontFamily: F, fontSize: 15, fontWeight: 600, color: C.white, textDecoration: "underline", textUnderlineOffset: 3, marginTop: 8 }}>
              Open on {platformOf(reel)} ↗</a>
          )}
        </div>
      </div>
    </section>
  );
}

// A door opened from the chooser goes Back with history.back(); one opened any
// other way (a shared link, the end card) goes Back to #/feed.
const markFromChooser = () => { try { sessionStorage.fdFromChooser = "1"; } catch (e) { /* storage off: Back uses #/feed */ } };

// #/feed: the five doors, each on its real opener frame. Keys 1 to 5 open them.
function FeedChooser({ doors, view = "project" }) {
  useEffect(() => {
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || "")) return;
      const k = Number(e.key);
      if (k >= 1 && k <= doors.length) { markFromChooser(); window.location.hash = doorHref(doors[k - 1]); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [doors]);
  return (
    <section className="fd-choose">
      <h1>Choose your algorithm</h1>
      <p className="fd-sub">Social Producer @Adobe | San Francisco</p>
      <WorkViewSwitch view={view} base="#/feed" label="Sort the feed" />
      <ul className="fd-doors">
        {doors.map((d, i) => (
          <li key={d.id}>
            <a className="fd-door" href={doorHref(d)} aria-keyshortcuts={String(i + 1)} onClick={markFromChooser}>
              <span className="fd-fr">
                {d.items[0] && <img src={thumbOf(d.items[0].reel)} alt="" decoding="async" />}
                <span className="fd-k" aria-hidden="true">{i + 1}</span>
              </span>
              <span className="fd-tx">
                <span className="fd-hue" style={{ background: d.hue }} />
                <span className="fd-l">{d.label}</span>
                <span className="fd-m">{d.items.length} videos · <b>{fmtPlays(d.setPlays)} plays</b></span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// #/feed/<door>: vertical snap scroll, one card per screen, the brief beside the
// stage on a desktop and over it on a phone, the receipt card last.
function FeedRun({ door, doors }) {
  const n = door.items.length;
  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(!_reduceMotion);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(-1); // phone: the card whose brief is pulled up
  // Read without clearing here (StrictMode runs this twice); cleared in the effect below.
  const [fromChooser] = useState(() => { try { return sessionStorage.fdFromChooser === "1"; } catch (e) { return false; } });
  useEffect(() => { try { sessionStorage.removeItem("fdFromChooser"); } catch (e) { /* nothing to clear */ } }, []);
  const rootRef = useRef(null), scRef = useRef(null);
  const live = useRef({ idx: 0, auto: !_reduceMotion, muted: true });
  live.current = { idx, auto, muted };
  const [video] = useState(() => {
    const v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = "auto";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.className = "fd-video";
    return v;
  });
  const go = (i) => {
    const sc = scRef.current; if (!sc) return;
    sc.scrollTo({ top: Math.max(0, Math.min(n, i)) * sc.clientHeight, behavior: _reduceMotion ? "auto" : "smooth" });
  };

  // The feed owns the screen: the page under it does not scroll while it is up.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; video.pause(); video.removeAttribute("src"); video.load(); video.remove(); };
  }, [video]);

  // Which card is up: read once the scroll settles.
  useEffect(() => {
    const sc = scRef.current; if (!sc) return;
    let t = 0;
    const settle = () => { clearTimeout(t); setIdx(Math.max(0, Math.min(n, Math.round(sc.scrollTop / Math.max(1, sc.clientHeight))))); };
    const onScroll = () => { clearTimeout(t); t = setTimeout(settle, 120); };
    const onResize = () => { sc.scrollTop = live.current.idx * sc.clientHeight; };
    sc.addEventListener("scroll", onScroll, { passive: true });
    sc.addEventListener("scrollend", settle);
    window.addEventListener("resize", onResize);
    return () => { clearTimeout(t); sc.removeEventListener("scroll", onScroll); sc.removeEventListener("scrollend", settle); window.removeEventListener("resize", onResize); };
  }, [n]);

  // The one <video> follows the active card. Watch-only rows and the receipt card get none.
  useEffect(() => {
    setPaused(false); setOpen(-1);
    if (idx >= n && live.current.auto) setAuto(false); // the last card never rolls into another door
    const x = door.items[idx];
    if (!x || watchOnly(x.reel)) { video.pause(); video.remove(); return; }
    const slot = scRef.current && scRef.current.querySelector(`[data-vslot="${idx}"]`);
    const src = srcOf(x.reel);
    if (video.getAttribute("src") !== src) video.src = src;
    video.poster = thumbOf(x.reel);
    video.style.objectFit = x.reel.landscape ? "contain" : "cover";
    if (slot && video.parentNode !== slot) slot.appendChild(video);
    try { video.currentTime = 0; } catch (e) { /* not seekable yet; it starts at 0 anyway */ }
    video.muted = live.current.muted;
    const me = idx;
    const p = video.play();
    if (p && p.catch) p.catch((err) => {
      if ((err && err.name === "AbortError") || live.current.idx !== me) return;
      // Sound was on and the browser would not start a new clip with it: start muted rather than sit still.
      if (err && err.name === "NotAllowedError" && !video.muted) { video.muted = true; setMuted(true); video.play().catch(() => setPaused(true)); }
      else setPaused(true);
    });
  }, [idx, n, door, video]);

  // Auto off = loop the clip; Auto on = let it end and move on.
  useEffect(() => { video.loop = !auto; }, [auto, video]);
  useEffect(() => {
    const end = () => { if (live.current.auto) go(live.current.idx + 1); };
    video.addEventListener("ended", end);
    return () => video.removeEventListener("ended", end);
  }, [video]);

  // Progress (the active segment) and the watch-only hold, ten times a second.
  useEffect(() => {
    let last = performance.now(), held = 0, at = -1;
    const t = setInterval(() => {
      const now = performance.now(), dt = now - last; last = now;
      const { idx: i, auto: a } = live.current;
      if (i !== at) { held = 0; at = i; }
      const x = door.items[i];
      if (!x) return;
      let p;
      if (watchOnly(x.reel)) {
        if (a) held += dt;
        p = a ? Math.min(held / FEED_WATCH_MS, 1) : 1;
        if (a && held >= FEED_WATCH_MS) { held = 0; go(i + 1); }
      } else p = video.duration ? video.currentTime / video.duration : 0;
      const seg = scRef.current && scRef.current.querySelector(`[data-cur="${i}"]`);
      if (seg) seg.style.width = `${(p * 100).toFixed(1)}%`;
    }, 100);
    return () => clearInterval(t);
  }, [door, video]);

  // Any touch, wheel, key or tap hands control to the viewer: Auto goes off.
  useEffect(() => {
    const root = rootRef.current; if (!root) return;
    const off = (e) => { if (e.target && e.target.closest && e.target.closest("[data-fd-auto]")) return; if (live.current.auto) setAuto(false); };
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) || "";
      if (e.key === "Escape") { window.location.hash = door.back || "#/feed"; return; }
      if ((e.key === "Enter" || e.key === " ") && (tag === "BUTTON" || tag === "A")) return;
      // Only the keys that move the feed take Auto off (Tab, 1 to 5 and the rest leave it alone).
      if (!["ArrowUp", "ArrowDown", "j", "k", "PageUp", "PageDown", " ", "Home", "End"].includes(e.key)) return;
      if (live.current.auto) setAuto(false);
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === "j") { e.preventDefault(); go(live.current.idx + 1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp" || e.key === "k") { e.preventDefault(); go(live.current.idx - 1); }
    };
    root.addEventListener("wheel", off, { passive: true });
    root.addEventListener("touchstart", off, { passive: true });
    root.addEventListener("pointerdown", off);
    window.addEventListener("keydown", key);
    return () => { root.removeEventListener("wheel", off); root.removeEventListener("touchstart", off); root.removeEventListener("pointerdown", off); window.removeEventListener("keydown", key); };
  }, []);

  const toggleSound = () => {
    const m = !muted; setMuted(m); video.muted = m;
    if (!m && video.parentNode && video.paused) video.play().then(() => setPaused(false)).catch(() => {});
  };
  const togglePlay = (i) => {
    const x = door.items[i];
    if (i !== idx || !x || watchOnly(x.reel)) return;
    if (video.paused) video.play().then(() => setPaused(false)).catch(() => {});
    else { video.pause(); setPaused(true); }
  };
  const chev = (d) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
  return (
    <>
      {/* Holds the page's height so the footer stays below the fold, under the feed. */}
      <div aria-hidden="true" style={{ height: "100svh" }} />
      <div ref={rootRef} className="fd-run" style={{ "--hue": door.hue }}>
        <div className="fd-bar">
          <a className="fd-back" href={door.back || "#/feed"} onClick={e => { if (fromChooser && !door.back) { e.preventDefault(); window.history.back(); } }}>← Back</a>
          <span className="fd-name"><i style={{ background: door.hue }} /><b>{door.label}</b>{idx < n && <small>{idx + 1} of {n}</small>}</span>
          <span className="fd-ctl">
            <button type="button" className="fd-tog" data-fd-auto="" aria-pressed={auto} disabled={_reduceMotion} onClick={() => setAuto(a => !a && !_reduceMotion)}><span><i className="fd-dot" />Auto</span></button>
            <button type="button" className="fd-tog" data-fd-auto="" aria-pressed={!muted} onClick={toggleSound}><span><IcVol s={14} c="currentColor" muted={muted} />Sound</span></button>
          </span>
        </div>
        <div ref={scRef} className="fd-sc">
          {door.items.map((x, i) => (
            <FeedCard key={x.reel.postUrl || x.reel.title} x={x} i={i} n={n} near={Math.abs(i - idx) <= 1}
              paused={paused && i === idx} open={open === i}
              onOpen={() => setOpen(o => (o === i ? -1 : i))} onTap={() => togglePlay(i)} />
          ))}
          <FeedEnd door={door} doors={doors} />
        </div>
        <div className="fd-edge">
          <button type="button" aria-label="Previous video" aria-keyshortcuts="ArrowUp" {...(idx <= 0 ? { "data-off": "", tabIndex: -1, "aria-hidden": "true" } : {})} onClick={() => go(idx - 1)}>{chev("M6 15l6-6 6 6")}</button>
          <button type="button" aria-label="Next video" aria-keyshortcuts="ArrowDown" {...(idx >= n ? { "data-off": "", tabIndex: -1, "aria-hidden": "true" } : {})} onClick={() => go(idx + 1)}>{chev("M6 9l6 6 6-6")}</button>
        </div>
      </div>
    </>
  );
}

// One card: the stage (poster, the video slot or a WatchFrame, the eight-segment
// progress bar) and the mini brief. The brief's words all come from the data:
// chips, title, type · playlist · date, plays, his description, the credits.
function FeedCard({ x, i, n, near, paused, open, onOpen, onTap }) {
  const { reel, ev } = x;
  const land = !!reel.landscape;
  const desc = SET_LIST_DESCS[reel.title] || REEL_DESCS[reel.title];
  const people = reelCreditsOf(reel).length ? reelCreditsOf(reel) : (EVENT_CREDITS[ev] || []);
  const type = chapterOfReel(reel) || typeLabel(BUCKET_OF[ev]); // Tyler build: the campaign chapter
  const ctx = [type, ev !== type ? ev : null, reelDateStr(reel) || null].filter(Boolean);
  const more = !!desc || people.length > 0; // nothing to pull up: the title is just a title
  const watchLabel = `Watch ${reel.title} on ${platformOf(reel)}`;
  return (
    <section className={`fd-card${open ? " fd-open" : ""}`} data-i={i} aria-label={reel.title}>
      <div className="fd-stage">
        <div className="fd-media" onClick={open ? onOpen : onTap}>
          {watchOnly(reel) ? <WatchFrame reel={reel} radius={0} /> : (<>
            {thumbOf(reel) && <img src={thumbOf(reel)} alt="" loading={near ? "eager" : "lazy"} decoding="async" style={{ objectFit: land ? "contain" : "cover" }} />}
            <div className="fd-vslot" data-vslot={i} />
          </>)}
          <div className="fd-segs" aria-hidden="true">
            {Array.from({ length: n }, (_, j) => <i key={j}><b {...(j === i ? { "data-cur": i } : { style: { width: j < i ? "100%" : "0%" } })} /></i>)}
          </div>
          {paused && <span className="fd-pz" aria-hidden="true"><IcPlay s={24} c={C.white} /></span>}
        </div>
        <div className="fd-brief">
          <CreditChip reel={reel} md />
          <h2 className="fd-tdesk">{reel.title}</h2>
          {more ? (
            <button type="button" className="fd-ttl" aria-expanded={open} onClick={onOpen}>
              <span>{reel.title}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
            </button>
          ) : <div className="fd-ttl"><span>{reel.title}</span></div>}
          <p className="fd-ctx fd-more">{ctx.map((c, k) => <Fragment key={k}>{k ? " · " : ""}<span style={{ whiteSpace: "nowrap" }}>{c}</span></Fragment>)}</p>
          <p className="fd-plays">{playsLabel(reel)} plays</p>
          <div className="fd-more">
            {desc && <div className="fd-desc"><Prose text={desc} size={14} gap="0.75em" measure="none" lh={1.5} color="rgba(255,255,255,0.82)" /></div>}
            {people.length > 0 && (
              <div className="fd-ppl">
                <h3>People on the project</h3>
                {people.map(p => <p key={p}>{p}</p>)}
              </div>
            )}
          </div>
          {reel.postUrl && <a className="fd-watch" href={reel.postUrl} target="_blank" rel="noopener noreferrer" aria-label={watchLabel}>Watch on {platformOf(reel)} ↗</a>}
        </div>
        {reel.postUrl && (
          <div className="fd-rail">
            <a className="fd-rb" href={reel.postUrl} target="_blank" rel="noopener noreferrer" aria-label={watchLabel}>
              <i><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg></i>
              <em>Watch on<br />{platformOf(reel)}</em>
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

// The last card: what this door held, the other four doors, the two CTAs. It never
// rolls into another door; the viewer picks one.
function FeedEnd({ door, doors }) {
  const n = door.items.length;
  return (
    <section className="fd-card fd-end" data-i={n}>
      <div className="fd-endin">
        <p className="fd-rc">{n} of {door.count} videos · <b>{fmtPlays(door.setPlays)} plays</b></p>
        <ul className="fd-od">
          {doors.filter(o => o.id !== door.id).map(o => (
            <li key={o.id}>
              <a href={doorHref(o)}>
                <span className="fd-fr">{o.items[0] && <img src={thumbOf(o.items[0].reel)} alt="" loading="lazy" decoding="async" />}</span>
                <span className="fd-hue" style={{ background: o.hue }} />
                <span className="fd-l">{o.label}</span>
                <span className="fd-m">{o.items.length} videos · {fmtPlays(o.setPlays)} plays</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="fd-cta">
          <CopyEmailLink>Email Me</CopyEmailLink>
          <a href="https://www.linkedin.com/in/milesspearman/" target="_blank" rel="noopener noreferrer" aria-label="Connect on LinkedIn">Connect on<LinkedInLogo /></a>
        </div>
      </div>
    </section>
  );
}

// Nov 30 2026: one line under each chapter card, Miles's own drafts verbatim
// ("this is a terrible draft" — his to edit). Set List style: card, then words.
const CHAPTER_BLURBS = {
  [CH_EC]: { hook: "On the ground for Adobe", line: "I've been hosting videos since 2021, most recently as an on-the-ground correspondent for Adobe's Social Creative Studio, covering new features. Expect interviews, a few hot takes, and maybe fonts set on fire." },
  [CH_CAMPAIGNS]: { hook: "Formats that keep running", line: "Adobe franchise videos where I either created the formula or carried a winning format forward, whether I'm on camera or not." },
  "Edits": { hook: "Footage in, story out", line: "Sometimes I'm in front of the camera, sometimes I'm handed raw footage. Either way I cut it into a story." },
  "In-House Productions": { hook: "The office becomes a studio", line: "Shoots that turned our office into a production house, for one-off videos that had to land the first time." },
  "Brand Collabs": { hook: "Creator work for brands", line: "As a part-time content creator, I've worked with brands like Upworthy, Taco Bell, and The College Tour." },
  "Off the Clock": { hook: "Jazz, live and explained", line: "If you want me playing at your venue or teaching some jazz history, here's my work." },
};
function RoleCardGrid({ view = "project" }) {
  const gridRef = useRef(null);
  usePlayWhenVisible(gridRef);          // offscreen cards stop decoding
  const onScreen = useOnScreen(gridRef); // ...and stop cycling
  return (
    <div className="work-grid" ref={gridRef}>
      {workGroups(view).map((b, i) => (
        <div key={b.slug} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <BucketCard b={b} i={i} onScreen={onScreen} />
          {CHAPTER_BLURBS[b.name] && (
            <div style={{ borderLeft: "2px solid " + C.red, paddingLeft: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontFamily: F, fontSize: 16, fontWeight: 700, color: C.white, letterSpacing: "-0.01em", lineHeight: 1.25 }}>{CHAPTER_BLURBS[b.name].hook}</div>
              <p style={{ fontFamily: F, fontSize: 13.5, color: C.gray, lineHeight: 1.55, margin: 0 }}>{CHAPTER_BLURBS[b.name].line}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ===== ROUTES (hash only, no router lib) =====
// `#/work` = Featured Work + the campaign chapters, `#/work/<chapter-slug>` = that
// chapter's page, `#/work/<chapter-slug>/watch/<case-slug>` = that chapter's swipe
// feed starting on that video, `#/case/<slug>` = one video's own page,
// `#/timeline` = the career timeline, `#/feed(/door)` = the Feed.
// Tyler build (Nov 20 2026): the Work Playlist player and the What I Do kind
// pages are gone, so `#/playlist` and `#/kind`, and anything under either, are
// rewritten to `#/work` (replaceState, so the back button never lands on a dead
// address). An unknown case slug still falls through to the homepage, never a 404.
const legacyHash = (h) => /^#\/(?:playlist|kind)(?:[\/?#].*)?$/.test(h);
// Work regroup (Nov 26 2026): the old chapter slugs land on the chapter that
// holds their videos now, through the same replaceState path, with any
// /watch/<reel> tail kept. brand-collabs kept its slug, so it isn't here.
const OLD_CHAPTER_SLUGS = {
  max: "event-coverage-hosting", summit: "event-coverage-hosting", nab: "event-coverage-hosting", ibc: "event-coverage-hosting",
  "talent-spotlights": "campaigns-franchises", "you-asked-we-answered": "campaigns-franchises",
  // Renamed Nov 27 2026 (the names took a slash, so the slugs moved).
  "event-coverage": "event-coverage-hosting", "marketing-campaigns": "campaigns-franchises",
  // Nov 27 2026, Miles: "hosting own chapter its goign to merge just because the manorith of my hosting is events".
  hosting: "event-coverage-hosting",
};
{
  const live = [...CHAPTER_NAMES, ...ROLE_CHAPTER_NAMES].map(bucketSlug);
  for (const [from, to] of Object.entries(OLD_CHAPTER_SLUGS)) {
    if (live.includes(from)) throw new Error(`OLD_CHAPTER_SLUGS: "${from}" is a live chapter slug again.`);
    if (!live.includes(to)) throw new Error(`OLD_CHAPTER_SLUGS: "${to}" is not a chapter slug.`);
  }
}
const movedHash = (h) => {
  const m = h.match(/^#\/work\/([^\/?#]+)(.*)$/);
  const to = m && OLD_CHAPTER_SLUGS[m[1].toLowerCase()];
  return to ? `#/work/${to}${m[2]}` : null;
};
const routeFromHash = () => {
  const raw = window.location.hash || "";
  const h = movedHash(raw) || raw;
  if (legacyHash(h)) return { kind: "work", bucket: null };
  if (/^#\/timeline\/?$/.test(h)) return { kind: "timeline", bucket: null };
  // #/feed is the chooser, #/feed/<door-id> opens that door (an unknown id shows the chooser).
  // #/feed/by-role(/<role-slug>) = the By role chooser and its doors (Nov 30 2026).
  const fd = h.match(/^#\/feed(\/by-role)?(?:\/([^\/?#]+))?\/?$/);
  if (fd) return { kind: "feed", bucket: null, view: fd[1] ? "role" : "project", door: fd[2] ? fd[2].toLowerCase() : null };
  const c = h.match(/^#\/case\/(.+?)\/?$/);
  if (c && CASE_INDEX[c[1].toLowerCase()]) return { kind: "case", bucket: null, slug: c[1].toLowerCase() };
  const at = h.match(/^#\/work\/([^\/?#]+)\/at\/([^\/?#]+)\/?$/);
  if (at) {
    const bucket = shelfBySlug(at[1].toLowerCase());
    if (bucket) return { kind: "bucket", bucket, focus: CASE_INDEX[at[2].toLowerCase()] ? at[2].toLowerCase() : null };
    return { kind: "work", bucket: null };
  }
  const w = h.match(/^#\/work\/([^\/?#]+)\/watch\/([^\/?#]+)\/?$/);
  if (w) {
    const bucket = shelfBySlug(w[1].toLowerCase());
    if (bucket && CASE_INDEX[w[2].toLowerCase()]) return { kind: "chapterfeed", bucket, slug: w[2].toLowerCase() };
    return bucket ? { kind: "bucket", bucket } : { kind: "work", bucket: null };
  }
  const m = h.match(/^#\/work(?:\/([^\/?#]+))?\/?$/);
  if (!m) return { kind: "home", bucket: null };
  if (m[1] && m[1].toLowerCase() === "by-role") return { kind: "work", bucket: null, view: "role" };
  const bucket = m[1] ? shelfBySlug(m[1].toLowerCase()) : null;
  return bucket ? { kind: "bucket", bucket } : { kind: "work", bucket: null };
};
// ===== goPlay — "play this exact reel" from anywhere =====
// Since the Tyler build (Nov 20 2026) it opens that video's own page.
const goPlay = (e, r) => {
  const reel = portfolio[e] && portfolio[e].reels[r];
  if (reel) window.location.hash = reelHref(reel);
};

function useHashRoute() {
  const fix = () => {
    const h = window.location.hash || "";
    if (legacyHash(h)) history.replaceState(null, "", "#/work");
    else if (movedHash(h)) history.replaceState(null, "", movedHash(h));
  };
  const [route, setRoute] = useState(() => { fix(); return routeFromHash(); });
  useEffect(() => {
    const h = () => { fix(); setRoute(routeFromHash()); };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  return route;
}

// ===== #/work — category grid, variant D (Miles's approved swipe collage,
// research/card-mock-2026-08-09.html: "yeah keep D"). One 9:16 card per type
// bucket, edge to edge, swiping through the bucket's fun moments IG-stories
// style with progress dashes. Every number is derived, never hand-typed. =====
const CARD_HOLD = 2600;   // ms a moment holds (mock's HOLD)
const CARD_SWIPE = 450;   // ms slide (mock's .45s)
const CARD_EASE = "cubic-bezier(0.22,1,0.36,1)";

// Is the container on screen? Offscreen cards stop cycling (and
// usePlayWhenVisible stops their video decode) instead of burning battery.
function useOnScreen(ref, threshold = 0.05) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold]);
  return on;
}

// ONE media node per moment. Fine pointers get the muted video, seeked to its
// fun beat before it shows; touch devices get the still at the same beat, so a
// phone decodes zero video on this page.
function CardMoment({ reel, live }) {
  const box = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" };
  const still = <img src={thumbOf(reel)} alt="" loading="eager" decoding="async" style={box} onError={e => { e.currentTarget.style.display = "none"; }} />;
  if (!live) return still;
  // The still is a LAYER, not just the video's poster attribute (panel review
  // Aug 10: the cards read as "bare color gradients for 8+ seconds" on desktop).
  // A poster attribute stops covering the moment the element seeks — and this
  // one seeks to its fun beat on loadedmetadata — so the frame can blank out
  // while the media pipeline works. An <img> underneath is painted by the image
  // decoder on its own schedule and never goes away, so the first thing anyone
  // sees on the main proof surface is the work. The gradient stays behind both,
  // as the last-resort fallback it was always meant to be.
  return (
    <>
      {still}
      {watchOnly(reel) ? null : (
      <video src={srcOf(reel)} poster={thumbOf(reel)} muted playsInline preload="metadata" style={box}
        onLoadedMetadata={e => {
          const v = e.currentTarget;
          try { v.currentTime = funAtOf(reel); } catch { /* seek before buffer: the still below covers it */ }
          const p = v.play(); if (p && p.catch) p.catch(() => {});
        }} />
      )}
    </>
  );
}

function BucketCard({ b, i, onScreen }) {
  const roster = roleRosters()[b.slug] || [];
  const live = _finePointer;
  const [h, setH] = useState(false);
  // Two layers max, ever: the moment on screen and the one sliding in behind
  // it (the mock's double-buffer). `id` is monotonic so React keeps the
  // outgoing node mounted through the slide instead of remounting the video.
  const [cur, setCur] = useState({ id: 0, i: 0 });
  const [out, setOut] = useState(null);
  const [armed, setArmed] = useState(false); // one frame with the incoming still offstage
  const curRef = useRef(cur);
  curRef.current = cur;
  // Cycling stops on hover (the moment someone inspects, it holds still),
  // offscreen, under prefers-reduced-motion, and when there is nothing to cycle.
  const cycling = onScreen && !h && !_reduceMotion && roster.length > 1;
  useEffect(() => {
    if (!cycling) return;
    let raf1 = 0, raf2 = 0, drop = 0;
    const tick = () => {
      const from = curRef.current;
      setOut(from);
      setCur({ id: from.id + 1, i: (from.i + 1) % roster.length });
      setArmed(true);
      raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setArmed(false)); });
      drop = setTimeout(() => setOut(null), CARD_SWIPE + 160);
    };
    const t = setInterval(tick, CARD_HOLD);
    return () => { clearInterval(t); clearTimeout(drop); cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
  }, [cycling, roster.length]);

  const layerStyle = (isCur) => ({
    position: "absolute", inset: 0,
    transform: armed ? (isCur ? "translateX(100%)" : "translateX(0)") : (isCur ? "translateX(0)" : "translateX(-100%)"),
    transition: armed ? "none" : `transform ${CARD_SWIPE}ms ${CARD_EASE}`,
  });
  // Reduced motion: no auto-cycling, no video, first moment only.
  const layers = _reduceMotion ? [cur] : [out, cur].filter(Boolean);

  return (
    <a href={`#/work/${b.slug}`} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      aria-label={`Open ${b.name}`}
      style={{
        // Edge to edge, 9:16, no mat and no tilt (Miles, Aug 9): the frame is
        // the card. Nothing sits between the work and the eye.
        // Card bed is opaque: the 12%-white border would otherwise sit over the
        // gradient fallback and read as a coloured ring around every card.
        position: "relative", display: "block", textDecoration: "none", aspectRatio: "9 / 16",
        borderRadius: 14, overflow: "hidden", background: "#111",
        border: `1px solid ${h ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.12)"}` /* on media */,
        WebkitTapHighlightColor: "transparent",
        transform: h ? "translateY(-6px)" : "none",
        transition: `transform 0.25s ${CARD_EASE}, border-color 0.25s, box-shadow 0.25s`,
        boxShadow: h ? "0 24px 64px rgba(0,0,0,0.55)" : "0 16px 48px rgba(0,0,0,0.45)",
      }}>
      {/* Gradient sits INSIDE the border, as the media load fallback */}
      <span style={{ position: "absolute", inset: 0, overflow: "hidden", display: "block", background: gradFor(i) }}>
        {layers.map(L => (
          <span key={L.id} style={layerStyle(L.id === cur.id)}>
            <CardMoment reel={roster[L.i]} live={live && !_reduceMotion} />
          </span>
        ))}
      </span>
      {/* IG-story progress dashes: how many moments, which one you are on */}
      <span aria-hidden="true" style={{ position: "absolute", top: 10, left: 12, right: 12, display: "flex", gap: 5, zIndex: 3 }}>
        {roster.map((r, n) => (
          <span key={r.postUrl} style={{ flex: 1, height: 2.5, borderRadius: 2, background: n === cur.i ? "#FFFFFF" /* on media */ : "rgba(255,255,255,0.35)", transition: "background 0.25s" }} />
        ))}
      </span>
      <span style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 50%, rgba(10,10,10,0.92))", pointerEvents: "none" }} />
      {/* Play circle sits ABOVE the caption rather than beside it. The role
          names are long ("Creative Directed, Hosted & Produced" wraps to three
          lines on a 158px phone card), and a circle floated over the title
          would land on top of the words. Stacked, it cannot collide at any
          width and still reads as the mock's affordance. */}
      <span style={{ position: "absolute", left: 14, right: 14, bottom: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        <span className="shelf-card-play" style={{ alignSelf: "flex-end", width: 40, height: 40, borderRadius: "50%", background: C.mint, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: `0 6px 24px ${alpha(C.mint, 31)}` }}><IcPlay s={15} /></span>
        <span style={{ display: "block" }}>
          <span style={{ display: "block", fontFamily: F, fontSize: "clamp(15px, 1.1vw + 11px, 19px)", fontWeight: 800, color: "#FFFFFF" /* on media */, letterSpacing: -0.3, lineHeight: 1.1 }}>{b.name}</span>
          <span style={{ display: "block", fontFamily: F, fontSize: 12, color: "#b8b8b8", marginTop: 5, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>{groupCount(b)}</span>
        </span>
      </span>
    </a>
  );
}

// Tyler build (Nov 20 2026): each chapter on #/work shows its top 4 videos by
// plays, and no video appears twice on the page. The Set List picks are claimed
// first (they sit at the bottom but are the page's headline work), then the
// other chapters in page order, then the Edits mirror (whose rows all live in
// some other chapter too, so it only gets what those did not show). The hosting
// rows merged into Event Coverage / Hosting (ev.mirror) never make its tiles.
// "Additional (N)" = the chapter's videos not shown as tiles; links to its page.
const reelKey = (r) => r.postUrl || r.title;
// By role (C-58): the same rules per view, so each view dedupes on its own.
// By project also carries Shot / Videography at the end (Nov 30 2026, see SHELF_SHOT).
const workGroups = (view = "project") => shelfStats().filter(g => view === "role" ? !!g.role : (!g.role || g.name === SHELF_SHOT));
const _workChapters = {};
const workChapters = (view = "project") => {
  if (_workChapters[view]) return _workChapters[view];
  const seen = new Set(SET_LIST_FEATURED.map(x => reelKey(x.reel)));
  const pick = (g) => {
    const tiles = [];
    const all = g.playlists.filter(ev => g.mirror || !ev.mirror).flatMap(ev => ev.reels);
    // Dec 11 2026: the chapter's first lead section (SECTION_LEAD) puts its first two videos on the first two tiles.
    const leadEv = g.playlists.find(ev => ev.event === (SECTION_LEAD[g.name] || [])[0]);
    const lead = new Set(leadEv ? leadEv.reels.slice(0, 2) : []);
    for (const r of [...all].sort((a, b) => (lead.has(b) - lead.has(a)) || pinFirst(a, b) || playsNum(b.plays) - playsNum(a.plays))) {
      if (tiles.length >= 4) break;
      // Pinned reels always lead the Shot / Videography row, even when a project row shows them too.
      if (seen.has(reelKey(r)) && !(g.name === SHELF_SHOT && isPinned(r))) continue;
      seen.add(reelKey(r)); tiles.push(r);
    }
    return tiles;
  };
  const groups = workGroups(view);
  const tilesOf = new Map();
  groups.filter(g => !g.mirror).forEach(g => tilesOf.set(g.slug, pick(g)));
  groups.filter(g => g.mirror).forEach(g => tilesOf.set(g.slug, pick(g)));
  return (_workChapters[view] = groups.map(g => {
    const tiles = tilesOf.get(g.slug);
    return { name: g.name, slug: g.slug, tiles, more: g.reelCount - tiles.length };
  }));
};

// One chapter tile: picture, title, one credit line (the role words in their
// own hues, the same words and colors the rest of the site uses), plays.
function ChapterTile({ reel }) {
  const tabs = reelRoleTabs(reel);
  const on = ROLE_TABS.filter((_, n) => tabs[n]);
  return (
    <a href={reelHref(reel)} className="ch-tile" aria-label={reel.title} style={{ display: "block", minWidth: 0, textDecoration: "none", color: "inherit" }}>
      <span style={{ position: "relative", display: "block", aspectRatio: "9 / 16", overflow: "hidden", background: "#111" }}>
        <img src={thumbOf(reel)} alt="" loading="lazy" decoding="async"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.currentTarget.style.display = "none"; }} />
      </span>
      <span style={{ display: "block", fontFamily: F, fontSize: 15.5, fontWeight: 500, lineHeight: 1.22, color: C.white, marginTop: 11 }}>{reel.title}</span>
      {on.length > 0 && (
        <span style={{ display: "block", fontFamily: F, fontSize: 14, fontWeight: 500, lineHeight: 1.3, marginTop: 3 }}>
          {on.map((t, n) => (
            <span key={t}>{n > 0 && <span style={{ color: C.gray }}> · </span>}<span style={{ color: inkHue(ROLE_TAB_COLORS[t]) }}>{t}</span></span>
          ))}
        </span>
      )}
      <span style={{ display: "block", fontFamily: F, fontSize: 14, color: C.gray, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{reel.plays ? `${reel.plays} plays` : "N/A"}</span>
    </a>
  );
}

// Phone (Nov 27 2026, Miles: "for the phone view, we should only have one card
// as we swipe through", then "card perk"): under 640px a chapter's tiles are one
// swipe row, one card per swipe, with the next card peeking in at the screen's
// edge ("card perk" read as peek; it replaced the full-width card), and the
// strip's dots under it (decorative, not buttons, same as SwipeStrip's). Wider
// screens keep the grid and hide the dots; the scroll handler only fires where
// the row scrolls.
function ChapterRow({ tiles }) {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  return (
    <>
      <div ref={ref} className="ch-grid" onScroll={() => ref.current && setAt(nearestChildIdx(ref.current))}>
        {tiles.map(r => <ChapterTile key={reelKey(r)} reel={r} />)}
      </div>
      {tiles.length > 1 && (
        <div className="ch-dots" aria-hidden="true">
          {tiles.map((r, i) => (
            <span key={reelKey(r)} style={{ width: i === at ? 18 : 6, background: i === at ? C.white : "rgba(var(--c-ink-rgb),0.25)" }} />
          ))}
        </div>
      )}
    </>
  );
}

// The By project · By role switch (Nov 29 2026, C-58). By project stays the
// default; By role lives at #/work/by-role so Back and shared links keep it.
// Nov 30 2026: the Feed uses it too (base "#/feed").
function WorkViewSwitch({ view, base = "#/work", label = "Sort work" }) {
  return (
    <div className="work-switch" role="tablist" aria-label={label}>
      {[["project", "By project", base], ["role", "By role", `${base}/by-role`]].map(([id, label, href]) => (
        <a key={id} href={href} role="tab" aria-selected={view === id} className={view === id ? "on" : ""}>{label}</a>
      ))}
    </div>
  );
}

function WorkGridPage({ view = "project" }) {
  const chapters = workChapters(view);
  return (
    <section id="work" className="m-workgrid" style={{ padding: "calc(104px + env(safe-area-inset-top)) clamp(24px, 5vw, 80px) 64px" }}>
      <div style={{ maxWidth: 1400, margin: "0 auto" }}>
        <FadeIn>
          {/* eyebrow dropped Sep 22 2026: the Set List below already says Portfolio (tyler-lens) */}
          <h1 className="serif-h" style={{ fontSize: "clamp(56px, 8vw, 104px)", margin: "0 0 12px 0" }}>Work</h1>
          <p style={{ fontFamily: F, fontSize: 16, color: C.gray, margin: "0 0 24px 0", maxWidth: 560 }}>{TOTAL_REELS} videos · {fmtPlays(TOTAL_PLAYS)} plays.</p>
          <WorkViewSwitch view={view} />
        </FadeIn>
        {/* Nov 29 2026: Miles's five picks with write-ups (the Set List) moved from
            the bottom of #/work to the top (fix list #3, recruiter call). */}
        <FadeIn delay={0.08}>
          <h2 className="serif-h chap-h" style={{ margin: "0 0 32px" }}>Featured Work</h2>
          <RoleCardGrid key={view} view={view} />
        </FadeIn>
        {chapters.map(ch => (ch.tiles.length > 0 || ch.more > 0) && (
          <section className="chap" key={ch.slug}>
            <div className="chap-head">
              <h2 className="serif-h chap-h" style={{ margin: 0 }}>{ch.name}</h2>
              {ch.more > 0 && <a className="chap-more" href={`#/work/${ch.slug}`}>Additional ({ch.more})</a>}
            </div>
            {ch.tiles.length > 0 && <ChapterRow tiles={ch.tiles} />}
          </section>
        ))}
      </div>
    </section>
  );
}

// ===== #/work/<bucket> — the Navin page =====
// One section per playlist; numbered rows; a row TAP expands playback in place.
// Exactly ONE <video> is ever mounted on this page (the open row's), because the
// open row is held at PAGE level: opening a row in one playlist closes the row
// in another. No scoped player, no second Now Playing pane, no transport bar.

// The gated category intro. Renders nothing until Miles's picks land in
// BUCKET_INTROS — the layout is already here, so the copy is a one-line drop.
function BucketIntro({ bucket }) {
  const copy = BUCKET_INTROS[bucket];
  if (!copy) return null;
  return (
    // All four intros are exactly 3 clean sentences with no setup or result
    // pair among them (checked individually), so the derived split gives one
    // idea per paragraph. They were the worst wall on the site: 3 sentences in
    // one solid block behind a mint rule.
    <Prose text={copy} lh={1.6} style={{ margin: "0 0 34px", borderLeft: `3px solid ${C.mint}`, paddingLeft: 16 }} />
  );
}

// ===== TYLER PROJECT PAGES (Nov 26 2026) =====
// Miles, Nov 26: "we still have not organized my portfolio in a conducive way".
// Miles, Nov 20 9:34 PM, verbatim: "so the organization should be different /
// ww still see playlist when we go in / like wjen we tap on Events or a Adobe
// MAX / it should be organized like this / where you cna go in see the videos
// and it is easily categorized".
// The reference he pointed at is tylerliebentritt.com, in this order:
//   1. big serif caps title
//   2. 2-3 paragraph description
//   3. big videos stacked
//   4. a CREDITS block of labeled lines
// So the numbered track list is gone: no 1-2-3 column, no 44px thumbs, no
// five-tab role matrix in the header. A chapter is a page of projects; each
// project is a title, a description, its videos under small category headers,
// and its credits.

// One big video. Closed = full-bleed poster with a play circle. Open = the
// real player in the same frame, so the page does not jump. Only one is ever
// open on the page (openKey lives on BucketPage), so only one <video> mounts.
// Under a video whose plays read N/A (VideoBlock and the Event Coverage strip).
const NA_NOTE = "LinkedIn and Instagram carousel posts don't publish view counts, so those show N/A.";
// Nov 29 2026, Miles: "the trvoe and alysa will have to be N/A as they are not public". N/A stays; the carousel note above is not their reason, so it hides on Frame.io links.
const showNaNote = (r) => !r.plays && platformOf(r) !== "Frame.io";

function VideoBlock({ reel, open, onToggle, roleLine, watchHref }) {
  const [h, setH] = useState(false);
  const desc = REEL_DESCS[reel.title] || "";
  const why = REEL_WHY[reel.title] || null;
  const land = !!reel.landscape;
  const frame = {
    position: "relative", aspectRatio: land ? "16 / 9" : "9 / 16",
    borderRadius: 14, overflow: "hidden", background: "#000",
    boxShadow: open ? "0 18px 50px rgba(0,0,0,0.45)" : "0 10px 30px rgba(0,0,0,0.28)",
  };
  return (
    <figure className={land ? "vid-land" : "vid-port"} style={{ margin: 0, minWidth: 0 }}>
      {/* A full-episode row is a link out, not a player. WatchFrame already
          draws its own poster + "Watch on YouTube" button, so it stands alone:
          one tap, not tap-to-open-then-tap-to-leave. */}
      {watchOnly(reel) ? (
        <WatchFrame reel={reel} radius={14} />
      ) : open ? (
        <div className="vf" style={frame}>
          <video src={srcOf(reel)} poster={thumbOf(reel)} controls autoPlay muted playsInline preload="metadata"
            style={{ width: "100%", height: "100%", objectFit: land ? "contain" : "cover", display: "block", background: "#000" }}
            onError={e => { e.currentTarget.style.display = "none"; }} />
        </div>
      ) : (
        <div role="button" tabIndex={0} aria-label={`Play ${reel.title}`}
          onClick={onToggle}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
          onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
          className="vf" style={{ ...frame, cursor: "pointer" }}>
          <img src={thumbOf(reel)} alt="" loading="lazy" decoding="async"
            style={{ width: "100%", height: "100%", objectFit: land ? "contain" : "cover", display: "block", transition: "transform 0.4s", transform: h ? "scale(1.02)" : "none" }}
            onError={e => { e.currentTarget.style.display = "none"; }} />
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", background: h ? "rgba(0,0,0,0.18)" : "transparent", transition: "background 0.2s" }}>
            <span style={{ width: 68, height: 68, borderRadius: "50%", background: "rgba(0,0,0,0.58)", border: "1px solid rgba(255,255,255,0.25)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><IcPlay s={26} c="#FFFFFF" /></span>
          </span>
        </div>
      )}
      <figcaption style={{ padding: "12px 2px 0" }}>
        {/* Title at reading weight, not list weight: this is a piece of work,
            not row 7 of a queue. It wraps; nothing is ellipsised away. */}
        <h4 style={{ fontFamily: F, fontSize: 17, fontWeight: 700, color: C.white, lineHeight: 1.3, margin: 0, letterSpacing: -0.2 }}>{reel.title}</h4>
        {/* Role and plays stay, small, under the video (his pick e). */}
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, margin: "6px 0 0" }}>
          <CreditChip reel={reel} md />
          {roleLine && <span className={roleChipsOf(reel).length && !reel.role ? "role-dup" : undefined} style={{ fontFamily: F, fontSize: 13, fontWeight: 600, color: C.mint, lineHeight: 1.4 }}>{roleLine}</span>}
          <span style={{ fontFamily: F, fontSize: 13, color: C.gray, fontVariantNumeric: "tabular-nums" }}>{playsLabel(reel)}</span>
        </span>
        <span style={{ display: "block", fontFamily: F, fontSize: 13, color: C.gray, margin: "4px 0 0" }}>{subTag(reel)}</span>
        {desc && <p style={{ fontFamily: F, fontSize: 14, color: "rgba(var(--c-ink-rgb),0.84)", lineHeight: 1.6, margin: "9px 0 0", maxWidth: "56ch" }}>{desc}</p>}
        {why && (
          <>
            <p style={{ fontFamily: F, fontSize: 14, color: "rgba(var(--c-ink-rgb),0.84)", lineHeight: 1.6, margin: "8px 0 0", maxWidth: "56ch" }}>{why[0]}</p>
            <p style={{ fontFamily: F, fontSize: 12, color: C.gray, lineHeight: 1.5, margin: "3px 0 0", maxWidth: "56ch" }}>{why[1]}</p>
          </>
        )}
        {showNaNote(reel) && (
          <p style={{ fontFamily: F, fontSize: 13, color: C.gray, lineHeight: 1.5, margin: "8px 0 0", maxWidth: "56ch" }}>{NA_NOTE}</p>
        )}
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
          <a href={reel.postUrl} target="_blank" rel="noopener noreferrer"
            style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontFamily: F, fontSize: 13, fontWeight: 600, color: C.mint, textDecoration: "none" }}>
            Open on {platformOf(reel)} ↗</a>
          {watchHref && (
            <a href={watchHref}
              style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontFamily: F, fontSize: 13, fontWeight: 600, color: C.gray, textDecoration: "none" }}>
              In the feed ↗</a>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

// A section's credit lines. Locked facts only (his pick b): his own role, the
// agency lines already on file, the per-video crew, then the accounts the work
// was posted on, deduped so a name who cut four videos in this project is named
// once. A merged section (London inside '25 MAX) also carries the merged
// playlist's agency line, but only while that playlist's rows are in it, so
// the Workhouse credit that sat on the live London section is not lost.
const creditLinesOf = (ev) => {
  const lines = [];
  const push = (l) => { if (!lines.includes(l)) lines.push(l); };
  if (ev.role) push(`${ev.role}: Miles Spearman`);
  (EVENT_CREDITS[ev.event] || []).forEach(push);
  Object.entries(SECTION_MERGE)
    .filter(([from, into]) => into === ev.event && ev.reels.some(r => (REEL_HOME.get(r) || {}).event === from))
    .forEach(([from]) => (EVENT_CREDITS[from] || []).forEach(push));
  ev.reels.flatMap(r => reelCreditsOf(r)).forEach(push);
  const handles = EVENT_POSTED[ev.event] || handlesOf(ev);
  if (handles) push(`Posted on: ${handles}`);
  return lines;
};

// The CREDITS block, Tyler's shape: the word, then the labeled lines above.
function CreditsBlock({ ev }) {
  const lines = creditLinesOf(ev);
  if (!lines.length) return null;
  return (
    <div style={{ margin: "40px 0 0", paddingTop: 22, borderTop: `1px solid ${C.border}` }}>
      <h3 className="serif-h" style={{ fontSize: "clamp(26px, 3vw, 38px)", textTransform: "uppercase", margin: "0 0 14px" }}>Credits</h3>
      {lines.map(line => (
        <p key={line} style={{ fontFamily: F, fontSize: 14, color: "rgba(var(--c-ink-rgb),0.78)", margin: "0 0 4px", lineHeight: 1.5 }}>{line}</p>
      ))}
    </div>
  );
}

// One project: serif caps title, the description, the videos under their
// category headers, then credits. `mirror` still suppresses the case text on a
// subset page, because those paragraphs describe the whole run.
function ProjectSection({ ev, openKey, onToggle, si, mirror = false, chSlug, tight = false }) {
  return (
    <section style={{ margin: tight ? "22px 0 0" : "76px 0 0" }}>
      <h2 className="serif-h" style={{ fontSize: "clamp(30px, 4.4vw, 56px)", textTransform: "uppercase", lineHeight: 1.04, margin: "0 0 10px" }}>{ev.title || ev.event}</h2>
      {SECTION_NOTES[ev.event] && <p style={{ fontFamily: F, fontSize: 14, color: C.gray, margin: "0 0 4px", lineHeight: 1.45 }}>{SECTION_NOTES[ev.event]}</p>}
      {EVENT_GOALS[ev.event] && <p style={{ fontFamily: F, fontSize: 14, color: C.gray, margin: "0 0 4px", lineHeight: 1.45 }}>{EVENT_GOALS[ev.event]}</p>}
      <p style={{ fontFamily: F, fontSize: 13, color: C.gray, margin: "0 0 20px", fontVariantNumeric: "tabular-nums" }}>
        {ev.reels.length} {ev.reels.length === 1 ? "video" : "videos"}{ev.totalPlays > 0 ? ` · ${fmtPlays(ev.totalPlays)} plays` : ""}{ev.window ? ` · ${ev.window}` : ""}
      </p>
      {/* 2-3 paragraph description, the second thing on a Tyler page. */}
      {mirror ? null : CASE_TEXTS[ev.event] ? (
        <Prose text={CASE_TEXTS[ev.event]} size={16} measure="62ch" style={{ margin: "0 0 10px" }} />
      ) : MAX_SPLIT_PLAYLISTS.includes(ev.event) && (
        <Prose text={MAX_CASE_PARAS} size={16} measure="62ch" style={{ margin: "0 0 10px" }} />
      )}
      {/* The videos. One per row on a phone, two across from 900px, each one
          big. Category headers come from ev.heads, so "easily categorized"
          survives: Coolest Job Series, Creator Assignments, Acrobat Booth. */}
      {(() => {
        const groups = [];
        ev.reels.forEach((r, n) => {
          const head = ev.heads && ev.heads[n];
          if (head || !groups.length) groups.push({ head: head || null, rows: [] });
          groups[groups.length - 1].rows.push({ r, n });
        });
        return groups.map((g, gi) => (
          <Fragment key={g.head || `g${gi}`}>
            {g.head && <h3 style={{ fontFamily: F, fontSize: 12, fontWeight: 700, color: C.gray, textTransform: "uppercase", letterSpacing: "0.14em", margin: "40px 0 14px" }}>{g.head}</h3>}
            <div className="vid-grid" style={{ gap: "44px 34px", margin: g.head ? 0 : "26px 0 0" }}>
              {g.rows.map(({ r, n }) => {
                const key = `${si}:${n}`;
                // A merged row (London inside '25 MAX) keeps its own role.
                const home = SECTION_MERGE[(REEL_HOME.get(r) || {}).event] ? REEL_HOME.get(r) : null;
                return (
                  <VideoBlock key={r.postUrl} reel={r}
                    open={openKey === key}
                    onToggle={() => onToggle(key)}
                    watchHref={chSlug ? `#/work/${chSlug}/watch/${slugify(r.title)}` : null}
                    roleLine={r.role || (home && home.role) || ev.role || (REEL_HOME.get(r) || {}).role || ""} />
                );
              })}
            </div>
          </Fragment>
        ));
      })()}
      <CreditsBlock ev={ev} />
    </section>
  );
}

// One Event Coverage event (spec 2026-11-26 §6.3, his layout): the header,
// the credit lines under it the way the live playlist header carries them,
// then one swipe strip of the event's videos. The group a video sits in
// (Coolest Job Series, Creator Assignments...) rides along as the strip's
// eyebrow, so the categories survive without a grid. Case text, where one is
// on file, follows the strip. `swipe` belongs to the page: one strip open at a
// time is one <video> on the route.
function EventStripSection({ ev, swipe, onSwipe, chSlug, tight = false, mirror = false, start = 0, focused = false }) {
  // Thumbnail landing (Nov 30 2026): the focused campaign's title lands just
  // under the nav once its layout settles, its carousel on the clicked video.
  const secRef = useRef(null);
  useEffect(() => {
    if (!focused || !secRef.current) return;
    // Nov 30 2026, Miles's screenshot ("it should be this"): the year label,
    // title, carousel and the Expand / Instagram / feed buttons all in view.
    // On a short screen the buttons stay in view and the top crops first.
    const go = () => {
      const sec = secRef.current; if (!sec) return;
      const y0 = window.scrollY, top = sec.getBoundingClientRect().top + y0 - 84 - 44;
      const btn = [...sec.querySelectorAll("button, a")].find(x => /^Expand$/.test(x.textContent.trim()));
      const end = btn ? btn.getBoundingClientRect().bottom + y0 + 20 : top;
      const y = end - top > window.innerHeight - 84 ? Math.max(top, end - window.innerHeight) : top;
      window.scrollTo({ top: y, behavior: "instant" });
    };
    go(); const t = setTimeout(go, 350); return () => clearTimeout(t);
  }, [focused]);
  const headOf = new Map();
  let cur = null;
  ev.reels.forEach((r, n) => { if (ev.heads && ev.heads[n]) cur = ev.heads[n]; headOf.set(r, cur); });
  // Same role rule as the grid: a merged row (London inside '25 MAX) keeps its own.
  const roleOf = (r) => {
    const home = SECTION_MERGE[(REEL_HOME.get(r) || {}).event] ? REEL_HOME.get(r) : null;
    return r.role || (home && home.role) || ev.role || (REEL_HOME.get(r) || {}).role || "";
  };
  return (
    <section ref={secRef} style={{ margin: tight ? "22px 0 0" : "64px 0 0" }}>
      <h2 className="serif-h" style={{ fontSize: "clamp(30px, 4.4vw, 56px)", textTransform: "uppercase", lineHeight: 1.04, margin: "0 0 10px" }}>{ev.title || ev.event}</h2>
      {SECTION_NOTES[ev.event] && <p style={{ fontFamily: F, fontSize: 14, color: C.gray, margin: "0 0 4px", lineHeight: 1.45 }}>{SECTION_NOTES[ev.event]}</p>}
      {EVENT_GOALS[ev.event] && <p style={{ fontFamily: F, fontSize: 14, color: C.gray, margin: "0 0 4px", lineHeight: 1.45 }}>{EVENT_GOALS[ev.event]}</p>}
      <p style={{ fontFamily: F, fontSize: 13, color: C.gray, margin: 0, fontVariantNumeric: "tabular-nums" }}>
        {ev.reels.length} {ev.reels.length === 1 ? "video" : "videos"}{ev.totalPlays > 0 ? ` · ${fmtPlays(ev.totalPlays)} plays` : ""}{ev.window ? ` · ${ev.window}` : ""}
      </p>
      {/* Nov 29 2026, Miles: "pleasd fix the chapter pages". The credit lines sat between
          the header and the first video; they now close the project, Tyler's shape. */}
      <div style={{ marginTop: 8 }}>
        <SwipeStrip reels={ev.reels} accent={(TL_CAT[CHAPTER_OF[ev.homeEvent || ev.event]] || TL_CAT[CH_EC]).accent} swipe={swipe} onSwipe={onSwipe} centered start={start}
          eyebrowOf={r => headOf.get(r)}
          bylineOf={r => {
            const role = roleOf(r);
            if (!role && !roleChipsOf(r).length) return null;
            return (
              <>
                <CreditChip reel={r} md />
                {role && <span className={roleChipsOf(r).length && !r.role ? "role-dup" : undefined} style={{ fontFamily: F, fontSize: 13, fontWeight: 600, color: C.mint, lineHeight: 1.4 }}>{role}</span>}
              </>
            );
          }}
          feedHref={chSlug ? (r => `#/work/${chSlug}/watch/${slugify(r.title)}`) : undefined}
          extraOf={r => {
            const why = REEL_WHY[r.title] || null;
            if (!why && !showNaNote(r)) return null;
            return (
              <>
                {why && <p style={{ fontFamily: F, fontSize: 13, color: "rgba(var(--c-ink-rgb),0.84)", lineHeight: 1.6, margin: "8px 0 0" }}>{why[0]}</p>}
                {why && <p style={{ fontFamily: F, fontSize: 12, color: C.gray, lineHeight: 1.5, margin: "3px 0 0" }}>{why[1]}</p>}
                {showNaNote(r) && <p style={{ fontFamily: F, fontSize: 12, color: C.gray, lineHeight: 1.5, margin: "8px 0 0" }}>{NA_NOTE}</p>}
              </>
            );
          }} />
      </div>
      {mirror ? null : CASE_TEXTS[ev.event] ? (
        <Prose text={CASE_TEXTS[ev.event]} size={16} measure="62ch" style={{ margin: "22px 0 0" }} />
      ) : MAX_SPLIT_PLAYLISTS.includes(ev.event) && (
        <Prose text={MAX_CASE_PARAS} size={16} measure="62ch" style={{ margin: "22px 0 0" }} />
      )}
      <CreditsBlock ev={ev} />
    </section>
  );
}

function BucketPage({ bucket, focus = null }) {
  const b = shelfStats().find(x => x.name === bucket);
  // #/work/<chapter>/at/<case>: first non-mirror campaign holding that video.
  let focusSi = -1, focusIdx = 0;
  if (b && focus) b.playlists.some((ev, si) => {
    if (b.mirror || ev.mirror) return false;
    const n = ev.reels.findIndex(r => slugify(r.title) === focus);
    if (n < 0) return false;
    focusSi = si; focusIdx = n; return true;
  });
  // One open video for the WHOLE page = one <video> mounted, ever.
  const [openKey, setOpenKey] = useState(null);
  useEffect(() => { setOpenKey(null); }, [bucket]);
  if (!b) return <WorkGridPage />;
  return (
    <section id="work" style={{ padding: "calc(104px + env(safe-area-inset-top)) clamp(24px, 5vw, 80px) 64px", maxWidth: 1180, margin: "0 auto" }}>
      <FadeIn>
        {/* 44px tap target: the back link is the only way out of a chapter. */}
        <a href={b.role && b.name !== SHELF_SHOT ? "#/work/by-role" : "#/work"} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: F, fontSize: 13, color: C.gray, textDecoration: "none", minHeight: 44, padding: "10px 12px 10px 0", marginBottom: 2 }}
          onMouseEnter={e => e.currentTarget.style.color = C.mint} onMouseLeave={e => e.currentTarget.style.color = C.gray}>← All work</a>
        <span style={{ display: "block", fontFamily: F, fontSize: 12, fontWeight: 700, color: C.mint, textTransform: "uppercase", letterSpacing: "0.16em" }}>Work</span>
        <h1 className="serif-h" style={{ fontSize: "clamp(44px, 7vw, 92px)", textTransform: "uppercase", lineHeight: 1.02, margin: "10px 0 14px" }}>{b.name}</h1>
        <p style={{ fontFamily: F, fontSize: 13, color: C.gray, margin: "0 0 26px", fontVariantNumeric: "tabular-nums" }}>{groupCount(b)}</p>
        <BucketIntro bucket={b.name} />
      </FadeIn>
      {b.playlists.map((ev, si) => {
        // Sub-header tier (Nov 26 2026): the year on Event Coverage, the
        // campaign family on Campaigns / Franchises, and after the years on
        // Event Coverage / Hosting his two other hosting groups (with his intro
        // lines; merged Nov 27 2026). Printed where the label changes. The
        // section under a sub-header sits tight to it so the label reads as
        // its heading, not as the tail of the section above. A label that would
        // only repeat the title under it (Photoshop Archives) keeps the divider
        // and drops the words.
        const prev = b.playlists[si - 1];
        const head = ev.subgroup && (!prev || prev.subgroup !== ev.subgroup) ? ev.subgroup : null;
        return (
          <Fragment key={`${ev.subgroup || ""}|${ev.event}`}>
            {head && (
              <div style={si === 0 ? { margin: "28px 0 0" } : { margin: "72px 0 0", paddingTop: 28, borderTop: `1px solid ${C.border}` }}>
                {head !== (ev.title || ev.event) && <h2 style={{ fontFamily: F, fontSize: 12, fontWeight: 700, color: C.gray, textTransform: "uppercase", letterSpacing: "0.16em", margin: 0 }}>{head}</h2>}
                {ev.subgroupIntro && <Prose text={ev.subgroupIntro} size={16} measure="62ch" style={{ margin: "12px 0 0" }} />}
              </div>
            )}
            {/* Nov 29 2026, his ask: every chapter's projects swipe left and
                right (the Event Coverage strip), so a franchise like YAWA no
                longer stacks down the page. */}
            <EventStripSection key={si === focusSi ? `at:${focus}` : "strip"} ev={ev} chSlug={b.slug} tight={!!head} mirror={b.mirror || !!ev.mirror}
              start={si === focusSi ? focusIdx : 0} focused={si === focusSi}
              swipe={openKey === `strip:${si}`}
              onSwipe={(v) => setOpenKey(cur => (v ? `strip:${si}` : (cur === `strip:${si}` ? null : cur)))} />
          </Fragment>
        );
      })}
    </section>
  );
}
// ===== NAV =====
// Day/night: the pick lives on <html data-theme> (set before paint in
// index.html) and in localStorage.theme once he taps. No "system" third state.
function useTheme() {
  const [theme, setTheme] = useState(() => (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark") ? "dark" : "light");
  const flip = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", next === "light" ? "#FFFFFF" : "#0A0A0A");
    try { localStorage.setItem("theme", next); } catch (e) { /* private mode: the flip still works for this visit */ }
    setTheme(next);
  };
  return [theme, flip];
}
function ThemeToggle() {
  const [theme, flip] = useTheme();
  const label = theme === "light" ? "Switch to dark mode" : "Switch to light mode";
  return (
    <button type="button" className="theme-tog" onClick={flip} aria-label={label} title={label}>
      {theme === "light"
        ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
        : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>}
    </button>
  );
}

function Nav({ route }) {
  const [scrolled, setScrolled] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const btnRef = useRef(null); // Escape hands focus back to the Connect button
  useEffect(() => {
    if (!connectOpen) return;
    const close = () => setConnectOpen(false);
    const esc = (e) => { if (e.key === "Escape") { setConnectOpen(false); btnRef.current?.focus(); } };
    const t = setTimeout(() => window.addEventListener("click", close), 0);
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(t); window.removeEventListener("click", close); window.removeEventListener("keydown", esc); };
  }, [connectOpen]);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", h);
    return () => window.removeEventListener("scroll", h);
  }, []);
  return (
    <nav style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 1000, boxSizing: "border-box",
      padding: "env(safe-area-inset-top) clamp(24px, 5vw, 80px) 0", height: "calc(64px + env(safe-area-inset-top))",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      background: scrolled ? "rgba(var(--c-bg-rgb),0.92)" : "transparent",
      backdropFilter: scrolled ? "blur(20px)" : "none",
      WebkitBackdropFilter: scrolled ? "blur(20px)" : "none",
      borderBottom: scrolled ? `1px solid ${C.border}` : "1px solid transparent",
      transition: "all 0.35s ease",
    }}>
      <a href="#" style={{ fontFamily: F, fontSize: 16, fontWeight: 700, color: C.white, letterSpacing: -0.5, textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 8px", marginLeft: -8 }}>Miles Spearman</a>
      <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
        <span className="nav-links" style={{ display: "flex", gap: 28, alignItems: "center" }}>
          {/* Resume tag removed Aug 9 2026 (Miles: show the body of work cleaner
              than a basic resume). Timeline keeps its slot. The resume PDF is
              unlinked sitewide since Aug 10 (see the About card's button note). */}
          {/* Oct 11 2026: "Feed" (#/feed, the chooser) took the Playlist's seat in the nav at his ask; #/playlist stays alive behind every tile and #/case link.
              "Work" and "Playlist" are two different destinations: the role grid
              vs the player, each at its own address. The label matches the
              mobile tab bar's word for the same page (panel review Aug 10).
              Oct 11 2026: "What I Do" left the menu at his yes; four links now
              (Work, About, Timeline, Feed). The #what-i-do section left in the Tyler build (Nov 20 2026). */}
          {[["Home", "#", false], ["Work", "#/work", false], ["Timeline", "#/timeline", false], ["Feed", "#/feed", false]].map(([label, href, ext]) => (
            <a key={label} href={href} {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...(route && TAB_FOR_ROUTE[route.kind] === href ? { "aria-current": "page" } : {})} style={{ fontFamily: F, fontSize: 13, fontWeight: 500, color: route && TAB_FOR_ROUTE[route.kind] === href ? C.white : C.gray, textDecoration: "none", transition: "color 0.2s" }}
              onMouseEnter={e => e.target.style.color = C.white}
              onMouseLeave={e => e.target.style.color = e.target.getAttribute("aria-current") ? C.white : C.gray}
            >{label}</a>
          ))}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <ThemeToggle />
        <div style={{ position: "relative" }}>
          <button ref={btnRef} onClick={() => setConnectOpen(o => !o)} aria-expanded={connectOpen} aria-haspopup="true" className="nav-connect"
            style={{ fontFamily: F, fontSize: 13, fontWeight: 600, color: C.bg, background: C.mint, padding: "8px 20px", borderRadius: 100, border: "none", cursor: "pointer", transition: "opacity 0.2s" }}
            onMouseEnter={e => e.target.style.opacity = "0.85"}
            onMouseLeave={e => e.target.style.opacity = "1"}
          >Connect {connectOpen ? "▴" : "▾"}</button>
          {connectOpen && (
            /* clicks inside the menu don't reach the window close-listener, so "Copied!" can show */
            <div onClick={e => e.stopPropagation()} style={{ position: "absolute", right: 0, top: "calc(100% + 10px)", background: "var(--c-pop)", border: `1px solid ${C.border}`, borderRadius: 12, padding: 6, minWidth: 220, boxShadow: "0 18px 50px rgba(0,0,0,0.6)", zIndex: 1100 }}>
              {(() => {
                const itemStyle = { display: "block", padding: "10px 14px", borderRadius: 8, textDecoration: "none", transition: "background 0.15s" };
                const hoverOn = e => e.currentTarget.style.background = "rgba(var(--c-ink-rgb),0.08)";
                const hoverOff = e => e.currentTarget.style.background = "transparent";
                const labelStyle = { display: "block", fontFamily: F, fontSize: 13.5, fontWeight: 600, color: C.white };
                const subStyle = { display: "block", fontFamily: F, fontSize: 11, color: C.gray, marginTop: 2 };
                return (<>
                  {/* Email: copies, shows "Copied!", then the menu closes. */}
                  <CopyEmailLink onCopied={() => setConnectOpen(false)} style={itemStyle}
                    copiedChildren={<><span style={labelStyle}>Copied!</span><span style={subStyle}>stays right here</span></>} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
                    <span style={labelStyle}>Email me</span>
                    <span style={subStyle}>stays right here</span>
                  </CopyEmailLink>
                  <a href="https://www.linkedin.com/in/milesspearman/" target="_blank" rel="noopener noreferrer" aria-label="Connect on LinkedIn"
                    onClick={() => setConnectOpen(false)} style={itemStyle} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
                    <span style={labelStyle}>Connect on<LinkedInLogo /></span>
                    <span style={subStyle}>opens LinkedIn in a new tab</span>
                  </a>
                </>);
              })()}
            </div>
          )}
        </div>
        </span>
      </div>
    </nav>
  );
}

// ===== MOBILE TAB BAR =====
// Spotify-style bottom nav so phones can jump between sections at a glance
// (friend feedback: "need a menu bar to find everything at once"). Only renders
// <=640px, where the top-bar links are hidden. Kept easy: 4 always-visible
// destinations, no dropdown, no hamburger. Contact stays the top-bar pill.
// Which tab owns which route. The Work tab owns the grid AND every bucket page
// under it; Timeline and Playlist own their own pages, so the bar says where you
// are instead of looking identical on all four destinations. Oct 11 2026: What
// I Do left the menu (his yes); the section and its #/kind/* pages stay, and a
// kind page lights Work. Home lights none.
// The feed is hidden (no tab of its own), so it lights none.
// Nov 27 2026 (Miles): "remove the About from my header the home button goes
// to the same one". About left the top bar and this tab bar; the footer keeps
// its About link, and the #about section on Home stays.
const TAB_FOR_ROUTE = { home: "#", work: "#/work", bucket: "#/work", case: "#/work", chapterfeed: "#/work", timeline: "#/timeline", feed: "#/feed" };
function MobileTabBar({ route }) {
  const tabs = [
    // "Work" = the #/work category grid (the top-bar links are hidden on phones,
    // so the new page needs a tab of its own to be reachable).
    ["Home", "#", "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z"],
    ["Work", "#/work", "M4 7.5h16v12H4zM9 7.5V5.5a2 2 0 012-2h2a2 2 0 012 2v2"],
    ["Timeline", "#/timeline", "M12 3v18M6 7h10M6 12h8M6 17h6"],
    ["Feed", "#/feed", "M7 3h10a1 1 0 011 1v16a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zM10 17.5h4"],
  ];
  const activeTab = route ? TAB_FOR_ROUTE[route.kind] : null;
  return (
    <nav className="mobile-tabbar" aria-label="Sections">
      {tabs.map(([label, href, d]) => (
        <a key={label} href={href} {...(activeTab === href ? { "aria-current": "page" } : {})}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

// ===== MAIN =====
export default function Portfolio() {
  const route = useHashRoute();
  // Route changes are page changes: the work pages start at the top. On the way
  // back to the single page, a plain #anchor has to be re-applied by hand — the
  // browser already tried to scroll before the sections mounted.
  useEffect(() => {
    if (route.kind !== "home") { if (!route.focus) window.scrollTo({ top: 0, left: 0, behavior: "instant" }); return; }
    const h = window.location.hash;
    if (!h || h.length < 2 || h.startsWith("#/")) return;
    const el = document.getElementById(h.slice(1));
    if (el) requestAnimationFrame(() => el.scrollIntoView());
  }, [route.kind, route.bucket, route.slug, route.focus]);
  // One tab title per page route (web checks Aug 22 + Sep 4, review Sep 23 §4).
  // Oct 11 2026: a #/case/<slug> tab carries that video's own title (verbatim
  // from the data) and a feed door names its door; everything else unchanged.
  // Keyed on the route object, which is rebuilt on every hashchange, so a
  // case-to-case or door-to-door hop re-titles the tab.
  useEffect(() => {
    let name = (route.kind === "bucket" || route.kind === "chapterfeed") ? route.bucket : ({ work: "Work", timeline: "Timeline", feed: "Feed" })[route.kind];
    if (route.kind === "case") { const hit = CASE_INDEX[route.slug]; if (hit) name = portfolio[hit.e].reels[hit.r].title; }
    if (route.kind === "feed" && route.door) { const d = (route.view === "role" ? feedRoleDoors() : feedDoors()).find(x => x.id === route.door); if (d) name = `${d.label} Feed`; }
    if (!name) return;
    const old = document.title; document.title = `${name} | Miles Spearman`;
    return () => { document.title = old; };
  }, [route]);
  return (
    <>
      <style>{THEME_CSS}</style>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&family=Instrument+Serif&family=Outfit:wght@300;400;500;600;700;800&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html { scroll-behavior: smooth; }
        body { background: ${C.bg}; overflow-x: hidden; }
        .skip-link { position: absolute; left: 12px; top: -64px; z-index: 10000; font-family: ${F}; font-size: 14px; font-weight: 600; color: ${C.white}; background: ${C.darkGray}; border: 1px solid rgba(var(--c-ink-rgb),0.3); border-radius: 8px; padding: 12px 16px; text-decoration: none; transition: top 0.15s ease; }
        .skip-link:focus { top: 12px; outline: 2px solid ${C.white}; outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: 0.001ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.001ms !important;
            scroll-behavior: auto !important;
          }
        }
        @keyframes eqbar { 0%, 100% { height: 4px; } 50% { height: 13px; } }
        @keyframes cuebounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(8px); } }
        @keyframes swipeOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(-110%); opacity: 0; } }
        @keyframes swipeIn { from { transform: translateX(110%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        .marquee-scroll::-webkit-scrollbar { display: none; }
        .tl-pager::-webkit-scrollbar { display: none; }
        /* SwipeStrip arrows: only where there's a mouse. A finger swipes. */
        .ss-arrow { display: none; }
        @media (hover: hover) and (pointer: fine) { .ss-arrow { display: inline-flex; } }
        /* ===== THE SET LIST (Aug 11 2026), grids from research/mock-2026-08-11-d.html.
           1px gutters on purpose: the tiles are meant to read as one IG-native
           block, not as five cards. Below the step the top two go half-width and
           the bottom three go thirds; 640 stacks them, which is the phone
           reading order (watch, then read, then the next one).
           THE STEP IS 1400, MEASURED, not the mock's 1100: five columns inside
           the 1400 wrap are 264px of prose, and on a 1280 laptop (the common
           one) the same five are 212px, which in Outfit is about 30 characters
           a line. Thirty characters is a word a line, and five columns of it
           read as broken rather than as five write-ups. So the five-across only
           runs where the wrap is actually at full width. */
        .set-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 1px; }
        /* ===== TYLER BUILD (Nov 20 2026), from research/mock-2026-09-26-tyler-cut.html:
           serif caps headings, chapter head with the Additional link on the
           baseline right, four tiles across, one column on a phone. */
        .serif-h { font-family: ${SERIF}; font-weight: 400; text-transform: uppercase; line-height: 0.82; letter-spacing: 0; color: ${C.white}; }
        .chap-h { font-size: clamp(44px, 5.4vw, 68px); }
        .chap { margin-top: 96px; }
        .work-switch { display: inline-flex; gap: 4px; padding: 4px; border: 1px solid ${C.border}; border-radius: 999px; margin: 0 0 48px; }
        .work-switch a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 999px; font-family: ${F}; font-size: 15px; font-weight: 500; color: ${C.gray}; text-decoration: none; }
        .work-switch a.on { background: ${C.white}; color: ${C.bg}; }
        .chap-head { display: flex; align-items: baseline; justify-content: space-between; gap: 30px; margin-bottom: 40px; }
        .chap-more { font-family: ${SERIF}; font-size: 25px; color: ${C.white}; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
        .ch-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; }
        .ch-dots { display: none; }
        /* Nov 26: project-page videos. One per row on a phone (the Tyler
           reference), two across from 900px — a 50-video chapter in one
           column runs about 29,000px. */
        .vid-grid { display: grid; grid-template-columns: 1fr; align-items: start; }
        @media (min-width: 900px) { .vid-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        /* The frame fills the row on a phone. On desktop a 9:16 video in a
           509px cell would stand 905px tall, so vertical ones are sized by
           HEIGHT and centred; the caption still spans the cell. */
        .vid-grid .vf { width: 100%; }
        @media (min-width: 900px) {
          .vid-grid > .vid-port .vf { width: auto; height: 600px; margin-left: auto; margin-right: auto; }
        }
        .ch-tile img { transition: transform .35s ease; }
        .case-wrap { display: grid; grid-template-columns: minmax(0, 380px) minmax(0, 1fr); gap: clamp(28px, 4vw, 64px); align-items: start; }
        .case-wrap.wide { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); }
        @media (max-width: 760px) { .case-wrap, .case-wrap.wide { grid-template-columns: 1fr; } .case-media { max-width: 420px; } .case-wrap.wide .case-media { max-width: none; } }
        .ch-tile:hover img { transform: scale(1.03); }
        @media (max-width: 900px) { .ch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; } }
        @media (max-width: 640px) {
          /* Nov 27: one card per swipe, the next one peeking in at the screen's
             edge (Miles: "card perk"; ChapterRow). The row runs edge to edge: the
             margin undoes the page's side padding and the padding puts it back,
             so the peek reaches the glass and scroll-padding parks each snapped
             card on the page's left edge, under the chapter heading. */
          .ch-grid { display: flex; gap: 12px; position: relative; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; margin: 0 calc(-1 * clamp(24px, 5vw, 80px)); padding: 0 clamp(24px, 5vw, 80px); scroll-padding-inline: clamp(24px, 5vw, 80px); }
          .ch-grid::-webkit-scrollbar { display: none; }
          .ch-grid > .ch-tile { flex: 0 0 min(84%, 340px); scroll-snap-align: start; scroll-snap-stop: always; }
          .ch-dots { display: flex; justify-content: center; gap: 6px; margin-top: 16px; }
          .ch-dots span { height: 6px; border-radius: 3px; transition: width .2s, background .2s; }
          .chap { margin-top: 56px; }
          .chap-head { display: block; margin-bottom: 24px; }
          .chap-more { display: inline-flex; align-items: center; min-height: 44px; font-size: 22px; margin-top: 6px; }
        }
        /* Role-grouped Set List (Sep 22 2026): three per group, and it mirrors
           the same responsive ladder .set-grid already steps down. */
        .set-grid.by-role { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .cat-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 1px; margin-top: 34px; }
        @media (max-width: 1400px) {
          .set-grid { grid-template-columns: repeat(6, 1fr); }
          .set-grid > *:nth-child(1), .set-grid > *:nth-child(2) { grid-column: span 3; }
          .set-grid > *:nth-child(3), .set-grid > *:nth-child(4), .set-grid > *:nth-child(5) { grid-column: span 2; }
          .set-grid.by-role { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .set-grid.by-role > * { grid-column: span 1 !important; }
        }
        /* Tier-2 title bar: hover reveals it on a desktop. On touch there is no
           hover, so it is simply always up: a tile you cannot name is not a
           link, it is a picture. */
        .cat-bar { opacity: 0; transition: opacity 0.18s ease; }
        .cat-tile:hover .cat-bar, .cat-tile:focus-visible .cat-bar { opacity: 1; }
        /* Mobile section nav — Spotify-style bottom tab bar (friend: "menu bar to
           find everything at once"). Only on phones, where the top links are hidden. */
        .mobile-tabbar { display: none; }
        /* section jumps land below the fixed top nav, not tucked under it */
        #about, #work, #timeline { scroll-margin-top: calc(64px + env(safe-area-inset-top)); }
        .sp-shell { scroll-margin-top: 84px; }
        .shelf-row { scrollbar-width: none; }
        .shelf-row::-webkit-scrollbar { display: none; }
        .sp-body { display: flex; align-items: stretch; height: 640px; }
        .sp-side { width: 280px; min-width: 280px; border-right: 1px solid ${C.border}; display: flex; flex-direction: column; }
        .sp-side-list { flex: 1; overflow-y: auto; padding: 4px 8px 12px; display: flex; flex-direction: column; gap: 2px; }
        .sp-main { flex: 1; min-width: 0; overflow-y: auto; }
        .sp-now { width: 300px; min-width: 300px; border-left: 1px solid ${C.border}; padding: 16px; overflow-y: auto; }
        @media (max-width: 1080px) { .sp-now { width: 250px; min-width: 250px; } }
        /* #/work category grid, variant D: four 9:16 swipe cards across on a
           desktop, two up on a phone. */
        .work-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 20px; max-width: 1180px; }
        .tl-wrap { --rail: clamp(20px, 6vw, 60px); --gap: clamp(52px, 12vw, 108px); }
        /* R3 B5: 44px tap targets on touch devices */
        @media (hover: none) {
          .cat-bar { opacity: 1; }
          .work-grid a:active { transform: scale(0.985); }
          [role="dialog"] [aria-label="Close"], .shelf-arrow { width: 44px !important; height: 44px !important; }
          .sp-bar button { min-width: 44px; min-height: 44px; }
          .tracklist-ig { opacity: 1 !important; padding: 12px 10px !important; min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
          .shelf-card-play { opacity: 1 !important; transform: translateY(0) !important; }
          .wall-card .wall-play { opacity: 1 !important; transform: translate(-50%,-50%) scale(0.85) !important; }
          .nav-connect { min-height: 44px !important; }
          .tl-card { position: relative; }
          .tl-card::after { content: "TAP \\25B6"; position: absolute; bottom: 12px; right: 14px; font: 700 9px/1 'Outfit', sans-serif; letter-spacing: 1px; color: ${C.gray}; pointer-events: none; }
          .tl-card[aria-expanded="true"]::after { content: "PLAYING"; color: ${C.white}; }
        }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: ${C.bg}; }
        ::-webkit-scrollbar-thumb { background: ${C.darkGray}; border-radius: 3px; }
        a:focus-visible, button:focus-visible { outline: 2px solid ${C.mint}; outline-offset: 2px; }
        /* ===== THE TYPE CUT (Sep 4 2026) ===== */
        .tc-sticky::before { content: ""; position: absolute; top: -9px; left: 50%; transform: translateX(-50%) rotate(1deg); width: 74px; height: 18px; background: rgba(255,255,255,0.28); border-left: 1px dashed rgba(0,0,0,0.08); border-right: 1px dashed rgba(0,0,0,0.08); }
        .tc-tab:hover { border-color: var(--c-lineHi); }
        .tc-card { transition: opacity 0.22s ease; }
        @media (max-width: 900px) {
          .cat-grid { grid-template-columns: repeat(3, 1fr); }
          /* Mobile-gate fix 2: the 641-900 band (iPhone landscape, iPad mini
             portrait) kept the 3+2 span layout, whose ~200px prose columns are
             the same broken measure the 1400 step exists to prevent. */
          .set-grid { grid-template-columns: repeat(2, 1fr); }
          .set-grid.by-role { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .set-grid > * { grid-column: span 1 !important; }
          .tl-brands { white-space: normal !important; overflow: visible !important; }
          .sp-body { flex-direction: column; height: auto; }
          .sp-side { width: 100%; min-width: 0; border-right: none; border-bottom: 1px solid ${C.border}; }
          .sp-side-list { flex-direction: row; overflow-x: auto; overflow-y: hidden; gap: 6px; padding: 4px 12px 12px; }
          .sp-side-row { min-width: 210px; }
          .sp-main { max-height: 460px; }
          .sp-now { width: 100%; min-width: 0; border-left: none; border-bottom: 1px solid ${C.border}; order: -1; display: flex; flex-direction: column; align-items: center; }
          .sp-now > div { width: min(62vw, 300px); }
          .sp-now p { align-self: center; text-align: center; }
          .sp-cover { width: 84px !important; height: 84px !important; font-size: 36px !important; }
          /* R3 B4: transport bar sticky so play/seek stay under the thumb; keep IG CTA (glyph only) */
          .sp-bar { grid-template-columns: minmax(0,1fr) auto !important; position: sticky; bottom: 0; z-index: 5; background: ${C.bg}; padding-bottom: max(10px, env(safe-area-inset-bottom)); }
          .sp-progress { width: 100% !important; }
          .sp-ig-link { padding: 11px !important; }
          .sp-ig-link .sp-ig-label { display: none; }
          .tl-wrap { --rail: 18px; --gap: 46px; }
          .tl-year { top: calc(64px + env(safe-area-inset-top)) !important; }
          .tl-card { grid-template-columns: 68px 1fr !important; gap: 16px !important; padding: 16px !important; }
          /* Landscape reels in the mobile Now Playing pane need the wide escape */
          .sp-now > div.sp-now-ls { width: 100%; max-width: 400px; }
          .sp-side-divider { padding: 0 4px !important; align-items: center; }
          .sp-side-divider > span:last-child { display: none; }
          /* Horizontal strip: a bare word floats. The rule anchors it to the
             group of chips that follows it. */
          .sp-side-divider > span:first-child { border-left: 2px solid rgba(var(--c-ink-rgb),0.55); padding-left: 8px; font-size: 11px !important; }
          /* Oct 6 2026 (mobile check): the category names are longer now; let the label wrap so the first row still shows. */
          .sp-side-divider > span:first-child { white-space: normal !important; max-width: 150px; line-height: 1.25; letter-spacing: 1.5px !important; }
          .spec-row-expand { padding: 10px 8px 18px 26px !important; }
          .tc-chips { margin-left: 0 !important; }
          .tc-chips button { min-height: 44px !important; padding: 8px 12px !important; font-size: 12px !important; }
          /* Phones: the five tabs ride one scrollable line, so the first row of work
             sits right under them in the first screen and a pressed tab's row is
             already in view (mobile + web checks, Sep 4 2026). */
          .tc-tabs { flex-wrap: nowrap !important; overflow-x: auto; scrollbar-width: none; -ms-overflow-style: none; margin: 0 calc(-1 * clamp(24px, 5vw, 80px)) 18px; padding: 0 clamp(24px, 5vw, 80px) 6px; }
          .tc-tabs::-webkit-scrollbar { display: none; }
          .tc-tab { flex: 0 0 auto; }
          .tc-title { font-size: 11px !important; }
          .tc-plays { font-size: 10px !important; }
        }
        /* Sep 22 2026, Miles: "the bottom section needs to be cleaned up on mobile".
           Phone only: role chips ride ONE swipeable line (they wrapped into a
           two-line pill cloud), and the dead gaps around the fun row, the
           client strip, the CTA and the footer come down. Desktop untouched. */
        /* Oct 6 2026 (mobile check): at 375 "IN-HOUSE PRODUCTIONS" fits one line on timeline cards with 1.5px tracking. */
        @media (max-width: 400px) { .tl-cat { letter-spacing: 1.5px !important; } }
        @media (max-width: 640px) {
          .bt-title { white-space: normal !important; display: -webkit-box !important; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.25; }
          .case-wrap:not(.wide) .case-media { max-width: min(100%, calc(58svh * 9 / 16)); margin: 0 auto; }
          .set-grid { grid-template-columns: 1fr; row-gap: 28px; }
          .set-grid.by-role { grid-template-columns: 1fr; }
          .set-grid > * { grid-column: span 1 !important; }
          .cat-bar { font-size: 11px !important; padding: 16px 8px 28px !important; }
          .nav-links { display: none !important; }
          /* Nov 27 2026, his pick (12b): on a phone the role chips carry the role;
             the role line under them repeats it, so it hides where chips exist. */
          .role-dup { display: none !important; }
          /* Phones: the row-level IG link costs the title cell ~44px it can't
             spare, and the transport bar already carries the IG CTA. */
          .tracklist-ig { display: none !important; }
          .track-plays { min-width: 40px !important; }
          .mobile-tabbar {
            display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
            position: fixed; left: 0; right: 0; bottom: 0; z-index: 1300;
            background: rgba(var(--c-bg-rgb),0.94); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
            border-top: 1px solid ${C.border}; padding-bottom: env(safe-area-inset-bottom);
          }
          .mobile-tabbar a {
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            gap: 4px; min-height: 54px; text-decoration: none; color: ${C.gray};
            font: 600 10px/1 'Outfit', sans-serif; letter-spacing: 0.2px; -webkit-tap-highlight-color: transparent;
            transition: color 0.15s;
          }
          .mobile-tabbar a:active { color: ${C.mint}; }
          .mobile-tabbar a[aria-current="page"] { color: ${C.mint}; }
          /* keep page content clear of the fixed tab bar */
          .app-root { padding-bottom: calc(56px + env(safe-area-inset-bottom)); }
          /* the player's sticky transport stacks ABOVE the tab bar (Spotify pattern) */
          .sp-bar { bottom: calc(56px + env(safe-area-inset-bottom)) !important; }
          .work-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
          .tc-sticky { font-size: 18px !important; padding: 10px 14px 12px !important; }
          .tc-chips { flex-wrap: nowrap !important; overflow-x: auto; width: 100%; scrollbar-width: none; -webkit-mask-image: linear-gradient(90deg, #000 88%, transparent); mask-image: linear-gradient(90deg, #000 88%, transparent); padding-right: 24px; }
          .tc-chips::-webkit-scrollbar { display: none; }
          .tc-chips button { flex: 0 0 auto; white-space: nowrap; }
          .m-about { padding-bottom: 40px !important; }
          .about-card { padding: 32px 24px !important; }
          .m-herorow { padding-bottom: 8px !important; }
          .m-whatido { padding-top: 40px !important; padding-bottom: 0 !important; }
          .m-whatido h2 { margin-bottom: 24px !important; }
          .m-funrow { padding-top: 0 !important; padding-bottom: 0 !important; }
          .m-clients { padding-top: 64px !important; }
          .m-cta { padding-top: 32px !important; padding-bottom: 40px !important; }
          section[id="work"], #set-list, #timeline, #library { padding-bottom: 40px !important; }
          section.m-workgrid { padding-bottom: 8px !important; }
          section.m-playtop { padding-bottom: 32px !important; }
          .m-links { margin-top: 16px !important; }
          .m-links a { min-height: 44px !important; padding: 4px 8px !important; }
          .m-foot { padding-top: 20px !important; padding-bottom: calc(20px + env(safe-area-inset-bottom)) !important; }
          .cta-row { flex-direction: column; align-items: center; }
          .cta-row a { width: 100%; max-width: 320px; padding-left: 24px !important; padding-right: 24px !important; text-align: center; box-sizing: border-box; }
        }
      `}</style>

      <div className="app-root" style={{ background: C.bg, minHeight: "100svh", color: C.white }}>
        {/* Skip link (Oct 10 2026 health pass): first stop for keyboard users. The
            site routes on the hash, so the jump is done by hand (focus + scroll)
            instead of changing the hash to #main, which would read as a route. */}
        <a href="#main" className="skip-link" onClick={e => {
          e.preventDefault();
          const m = document.getElementById("main");
          if (m) { m.focus({ preventScroll: true }); m.scrollIntoView(); }
        }}>Skip to content</a>
        {/* Film grain */}
        <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 9999, opacity: 0.035,
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        }} />

        <Nav route={route} />

        <div id="main" tabIndex={-1} style={{ outline: "none" }}>
        {/* ===== #/work — category grid ===== */}
        {/* Work page (design + phone checks, Sep 22 2026): the four category doors first, the Set List under them. */}
        {route.kind === "work" && <WorkGridPage key={route.view || "project"} view={route.view} />}{/* Set List removed Nov 30 2026 (Miles: "i think we should take out the setlist") */}
        {/* ===== #/work/<bucket> — the bucket's own page ===== */}
        {route.kind === "bucket" && <BucketPage bucket={route.bucket} focus={route.focus} />}
        {/* ===== #/case/<slug> — one video's own page (Tyler build, Nov 20 2026) ===== */}
        {route.kind === "case" && <CasePage slug={route.slug} />}
        {/* ===== #/work/<chapter>/watch/<slug> — that chapter's swipe feed ===== */}
        {route.kind === "chapterfeed" && <ChapterFeedPage bucket={route.bucket} slug={route.slug} />}
        {/* ===== #/timeline — the career timeline as its own page ===== */}
        {route.kind === "timeline" && <CareerTimeline />}
        {route.kind === "feed" && <FeedPage door={route.door} view={route.view} />}

        {/* ===== Default route: the single-page site, unchanged ===== */}
        {route.kind === "home" && (<>
        {/* ===== OPENING WALL ===== */}
        <IntroFlipWall />
        <OpeningWall />

        {/* ===== ABOUT ===== */}
        <section id="about" className="m-about" style={{ padding: "60px clamp(24px, 5vw, 80px) 80px" }}>
          <FadeIn>
            <div className="about-card" style={{
              position: "relative", maxWidth: 720, background: C.glass, backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
              border: `1px solid ${C.border}`, borderRadius: 24, padding: "48px 40px",
            }}>
              <h2 className="about-heading" style={{ fontFamily: F, fontWeight: 800, fontSize: "clamp(30px, 4vw, 54px)", lineHeight: 1.05, letterSpacing: -1, color: C.white, margin: "0 0 20px" }}>
                About the <SwipeWord /><span style={{ color: C.mint }}>.</span>
              </h2>
              {/* The "Creative. Organized. Easy to work with." line that sat
                  here is REMOVED (Aug 10 2026). His ruling on seeing it on the
                  About card: "i don't love this, i think it's supposed to be
                  unconscious it shouldn't be shared like that." The three words
                  survive as DESIGN_NORTH_STAR above — they steer the work, they
                  are not a claim the work makes out loud. The About heading now
                  runs straight into the numbers, which are the proof anyway. */}
              <PlaysCounter />
              {/* Sep 22 2026, Miles: "why isnt the sentences separated by a paragraph" — one sentence per paragraph, every word as it was. */}
              <div style={{ fontFamily: F, fontSize: 16, color: "rgba(var(--c-ink-rgb),0.85)", lineHeight: 1.75, margin: "0 0 32px 0", display: "grid", gap: 12 }}>
                <p style={{ margin: 0 }}>I'm a social producer and content creator on Adobe's Social Creative Studio team in San Francisco.</p>
                <p style={{ margin: 0 }}>I direct on-location video at events like Adobe MAX and Summit, coach executives on camera, and produce talent interviews end-to-end (James Gunn, Ken Jeong, Mark Rober).</p>
                <p style={{ margin: 0 }}>I also host, present, and work in front of the camera.</p>
                <p style={{ margin: 0 }}>I studied Marketing and Music at UC.</p>
                <p style={{ margin: 0 }}>The music background shows up in how I think about rhythm, pacing, and storytelling.</p>
                <p style={{ margin: 0 }}>And yeah, I'm also a <a href={(() => { const e = portfolio.findIndex(x => x.event === "Miles Music Media"); return e !== -1 && portfolio[e].reels[0] ? reelHref(portfolio[e].reels[0]) : "#/work"; })()}
                  style={{ color: C.mint, textDecoration: "none", borderBottom: `1px solid ${alpha(C.mint, 33)}`, cursor: "pointer" }}
                  onMouseEnter={ev => ev.target.style.borderBottomColor = C.mint}
                  onMouseLeave={ev => ev.target.style.borderBottomColor = alpha(C.mint, 33)}
                >professional trumpet player</a> in San Francisco.</p>
                <p style={{ margin: 0 }}>Reach me anytime at <CopyEmailLink
                  style={{ color: C.mint, textDecoration: "none", borderBottom: `1px solid ${alpha(C.mint, 33)}` }}
                >milespspearman@gmail.com</CopyEmailLink>.</p>
              </div>
              {/* Recognition (Oct 11 2026, his go): his line from the Sep 26 Tyler cut,
                  verbatim, 3:46 AM that night: "we can just say 'Global Marketing
                  Organization: Be Genuine Award.'" It replaced five play-count lines
                  there ("the things you have in here are not really awards"). */}
              <div style={{ fontFamily: F, margin: "0 0 4px" }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", color: C.gray, marginBottom: 8 }}>Recognition</div>
                <div style={{ fontSize: 16, color: "rgba(var(--c-ink-rgb),0.85)", lineHeight: 1.6 }}>Global Marketing Organization: Be Genuine Award.</div>
              </div>
              {/* ===== THE ONE BUTTON (Aug 10 2026) =====
                  "View Resume →" is GONE from this slot, Miles's call tonight:
                  "remove 'view resume'". It was the last resume affordance on
                  the site (the nav tag went Aug 9), so the PDF at
                  public/Miles-Spearman-Resume.pdf is now UNLINKED — the file
                  stays in the repo, nothing points at it. Flagged for him.
                  What sits here instead is the work door. He saw this slot on
                  his phone and said "link it to the what i do, section", so the
                  About region's three old buttons (View Resume here, plus
                  "Email me" and "View My LinkedIn" under the Now box) collapse
                  into exactly ONE, here, in the position he was looking at.
                  Label is his final wording, third revision tonight and the one
                  that stands: "Watch the Work". Mint primary, matching the
                  buttons it replaces, with the → the rest of the site uses.
                  Contact is NOT gone: the paragraph directly above still ends
                  on his email as an inline link, and the nav Connect dropdown
                  and the closing "Let's make something." section both keep
                  email + LinkedIn. */}
              <a href="#/work"
                style={{
                  fontFamily: F, fontSize: 15, fontWeight: 600, color: C.bg, background: C.mint, textDecoration: "none",
                  display: "inline-flex", alignItems: "center", gap: 8, marginTop: 28,
                  padding: "14px 36px", borderRadius: 100, minHeight: 44,
                  transition: "transform 0.2s, box-shadow 0.2s", boxShadow: `0 0 40px ${alpha(C.mint, 13)}`,
                }}
                onMouseEnter={e => e.currentTarget.style.transform = "translateY(-2px)"}
                onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
              >Watch the Work →</a>
              {/* Static headshot at the bottom of the About card (R4: no longer part of the swipe clip) */}
              <div style={{ marginTop: 40, display: "flex", justifyContent: "flex-start" }}>
                <img src="/headshot.jpg" alt="Miles Spearman"
                  style={{ width: "clamp(120px, 30vw, 168px)", aspectRatio: "1 / 1", objectFit: "cover", objectPosition: "50% 20%", borderRadius: 18, border: `1px solid ${C.border}`, boxShadow: "0 16px 44px rgba(0,0,0,0.4)" }} />
              </div>
            </div>
          </FadeIn>
        </section>

        {/* Hero row removed Nov 29 2026 (fix list #6, Miles: "yes i think we are deleting thay"):
            it repeated the opening wall's most-played reels. The fun row stays. */}

        {/* "What I'm Working On Now" removed Sep 22 2026 (Miles). */}

        {/* ===== FUN ROW — emotion picks above the client strip ===== */}
        <section className="m-funrow" style={{ padding: "12px clamp(24px, 5vw, 80px) 40px" }}>
          <FadeIn>
            <HeroRow reels={funReels} duration={90} />
          </FadeIn>
        </section>

        {/* "The Work, In Order" card removed from the home (Miles, Sep 22 2026: "even the work in order i can remove and if they tap timeline then let them"). #/timeline stays in the nav. */}

        {/* The Set List moved to #/work (Miles, Sep 22 2026: "i would take out setlist, id have to put it somewhere else"). */}

        <section style={{ padding: "0 clamp(24px, 5vw, 80px)" }}>
          <div className="m-clients" style={{ maxWidth: 1400, margin: "0 auto", paddingTop: 64 }}><Marquee /></div>
        </section>


        {/* ===== CTA ===== */}
        {/* overflowX clip: the pink glow below is a fixed 500px square centred
            with translate(-50%), so on a 375 phone it spans -62.5 to 437.5 and
            drags the whole page into a horizontal scroll (documentElement
            scrollWidth 437 against a 375 viewport). Clipping it here contains
            the bleed at the section edge. `clip` rather than `hidden` on
            purpose: hidden would make this section a scroll container and force
            overflow-y to auto, and the glow would lose its vertical bleed. */}
        <section className="m-cta" style={{ padding: "64px clamp(24px, 5vw, 80px) 80px", textAlign: "center", position: "relative", overflowX: "clip", overflowY: "visible" }}>
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 500, height: 500, background: `radial-gradient(circle, ${C.pink}08, transparent 70%)`, pointerEvents: "none" }} />
          <FadeIn>
            <h2 style={{ fontFamily: F, fontSize: "clamp(32px, 5vw, 56px)", fontWeight: 800, color: C.white, margin: "0 0 16px 0", letterSpacing: -0.5 }}>Let's make something.</h2>
          </FadeIn>
          <FadeIn delay={0.1}>
            <p style={{ fontFamily: F, fontSize: 16, color: C.gray, margin: "0 auto 40px", maxWidth: 500 }}>
              Currently open to new opportunities in social production, content creation, and executive communications.
            </p>
          </FadeIn>
          <FadeIn delay={0.2}>
            <div className="cta-row" style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
            <CopyEmailLink
              style={{ fontFamily: F, fontSize: 16, fontWeight: 700, color: C.bg, background: C.mint, padding: "16px 48px", borderRadius: 100, textDecoration: "none", display: "inline-block", transition: "transform 0.2s, box-shadow 0.2s", boxShadow: `0 0 50px ${C.mint}30` }}
              onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; }}
            >Email Me</CopyEmailLink>
            <a href="https://www.linkedin.com/in/milesspearman/" target="_blank" rel="noopener noreferrer" aria-label="Connect on LinkedIn"
              style={{ fontFamily: F, fontSize: 16, fontWeight: 700, color: C.white, background: "transparent", border: `1px solid ${C.border}`, padding: "15px 48px", borderRadius: 100, textDecoration: "none", display: "inline-block", transition: "transform 0.2s, box-shadow 0.2s, background 0.2s, color 0.2s" }}
              onMouseEnter={e => { const t = e.currentTarget; t.style.transform = "translateY(-2px)"; t.style.background = "#0A66C2"; t.style.color = "#fff"; t.style.boxShadow = "0 0 70px rgba(10,102,194,0.5)"; }}
              onMouseLeave={e => { const t = e.currentTarget; t.style.transform = "translateY(0)"; t.style.background = "transparent"; t.style.color = C.white; t.style.boxShadow = "none"; }}
            >Connect on<LinkedInLogo /></a>
            </div>
          </FadeIn>
          <FadeIn delay={0.3}>
            {/* Sep 22 2026, Miles: "remove these arrows and clean up the bottom" — one stacked list, no glyphs. */}
            <p className="m-links" style={{ fontFamily: F, fontSize: 13, margin: "24px 0 0", display: "grid", gap: 0, justifyItems: "center" }}>
              {[["Off the clock: @milesmusicmedia. My jazz content.", "https://www.instagram.com/milesmusicmedia"],
                ["Instagram · @miles.spearman", "https://www.instagram.com/miles.spearman/"],
                ["YouTube · @MilesSpearman", "https://www.youtube.com/@MilesSpearman"]].map(([label, href]) => (
                <a key={href} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ color: C.gray, textDecoration: "none", transition: "color 0.2s", display: "inline-flex", alignItems: "center", minHeight: 44, padding: "6px 8px" }}
                  onMouseEnter={e => e.target.style.color = C.mint}
                  onMouseLeave={e => e.target.style.color = C.gray}
                >{label}</a>
              ))}
            </p>
          </FadeIn>
        </section>
        </>)}
        </div>

        {/* ===== FOOTER ===== */}
        <footer className="m-foot" style={{ padding: "32px clamp(24px, 5vw, 80px)", borderTop: `1px solid ${C.border}`, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          {/* Nov 27 2026, his words: "add work about contact". */}
          <span className="foot-links" style={{ display: "flex", gap: 8 }}>
            {[["Work", "#/work"], ["About", "#about"], ["Contact", null]].map(([label, href]) => {
              const st = { fontFamily: F, fontSize: 13, fontWeight: 500, color: C.gray, textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 12px" };
              return href ? <a key={label} href={href} style={st}>{label}</a>
                : <CopyEmailLink key={label} style={st}>{label}</CopyEmailLink>;
            })}
          </span>
          <span style={{ fontFamily: F, fontSize: 12, color: C.gray }}>© 2026 Miles Spearman</span>
        </footer>
        <MobileTabBar route={route} />
      </div>
    </>
  );
}
