# SwarmingLilMen hosting reference

Reference-only preparation, 2026-09-10. `manifest.json` is inert agent-intake metadata. No engine, runtime, dataset, display name, domain, account or deployment trigger changes here. Existing workflows may still run after a future merge; inspect them first.

The repository already has standalone browser demonstrations under `js-demos/`, alongside its native .NET/Raylib and headless simulation paths. SL1 permits a later reviewed static demonstration surface using that distinction. Do not describe the browser demos as a port of the native engine, or propose an engine rewrite merely to host a website.

SL2 defines a public-artifact allowlist. Exclude raw private runs, local paths, credentials, unreviewed profiler output and test profiles. SL3 preserves the existing legacy/canonical engine boundaries and deterministic evidence. A green unit test does not establish renderer performance, measured frame rate or benchmark throughput. Do not publish the unmet 50,000-at-60-FPS target as an achievement.

Follow `AGENTS.md`, `CLAUDE.md` and the current project state. Preserve the fresh-clone fallback rules and existing inline-work convention; no hooks, harness or automatic merge authority is added. Syntax: `python -m json.tool .hosting/manifest.json`.

Future native changes require a fresh `dotnet build SwarmingLilMen.sln -c Release` before any `--no-build` test invocation. Use the existing test commands with `TreatNoTestsAsError=true`; browser demo changes need their own browser acceptance. JSON validation is not either test path. Keep the last reviewed build and stable demo/download links as rollback.

Publication, paid hosting and any product rename remain separate approvals. Private operational receipts and unregistered candidate names stay outside this public repository.

## Static publication (LIVE since 2026-10-11)

Status: the static demo publication is LIVE at https://chris0jeky.github.io/SwarmingLilMen/ since 2026-10-11. The owner approved go-live in chat ("Go live after review"), after previewing the built site. GitHub Pages is enabled with source GitHub Actions, and `pages-demos.yml` was deployed by manual `workflow_dispatch` from `main` (run 38128281974). `activation_authorized` is `true` and `public_origin` is set in `manifest.json`.

Origin of the decision (agent-hq hosting-public-demos, option b): agents prepared a static publication of the existing `js-demos/` behind an artifact allowlist and sent it to the owner before go-live.

- `publish-allowlist.txt` lists the 17 files the next dispatch publishes beside the landing page: each demo's single `index.html` (ant-colony-optimization, avalanche-lab, bait-ball, boids-basic, crossing-crowds, fireflies, firefly-synchrony, living-skin, night-roads, particle-swarm-optimization, phantom-jam, rose-window, self-propelled-particles, snowflake, turing-morphogenesis) and the two typefaces in `js-demos/type/`. Every demo has inline CSS and JS. A demo may also use those typefaces and link back to the generated landing page; no other runtime asset exists.
- Not published: demo READMEs, `VERIFICATION.md`, `docs/`, `tests/`, `source-provenance.json`, `requirements-test.txt`, `REPO_AGENT_PROMPT.md`, `IMPLEMENTATION_COMPARISON.md`, and everything outside `js-demos/` (the native .NET engine, benchmarks, configs, project docs). No demo was excluded for needing a build step or network.
- `build_site.py` (stdlib Python) copies the allowlisted files to `_site/` (gitignored) with a generated index page. It fails, writing nothing, if a listed file is missing or not a plain runtime asset, or if a listed page references a local file that is not listed, a remote URL, or a root-absolute path. Run `py -3 .hosting/build_site.py`; test with `py -3 -m unittest discover -s .hosting -p "test_*.py"`.
- Attributes are read with `html.parser`, including quoted/unquoted and entity-decoded values, `srcset`/`imagesrcset` candidates and meta refresh URLs. URL attributes include `object data`, `embed src`, form actions, background/citation/manifest/plugin URLs, and URL lists (`ping`, `archive`, `attributionsrc`); each reference must pass the same allowlist check. `srcdoc` is rejected outright, so nested HTML cannot hide unquoted or entity-encoded `src` attributes. Script sources and iframe/object/embed document sources reject inline or opaque schemes, including `data:` and `blob:`, instead of treating unscanned executable content as inert. Opaque image data URLs are also rejected because their decoded resource dependencies are not scanned.
- `fetch`, imports and `serviceWorker.register` require a single unescaped literal URL; computed arguments, template substitutions and multi-line imports fail closed before output is written. `new Worker`/`SharedWorker`, `importScripts` (one URL) and any `.register(` follow the same rule; a bare `serviceWorker` that is not `serviceWorker.register(<literal>)`, and any use of `WebSocket`, `WebTransport`, `EventSource`, `sendBeacon` or `XMLHttpRequest` in code, are rejected. `eval` and `Function` identifiers in code are forbidden, including aliases and constructor calls. `setTimeout`/`setInterval` require a literal arrow or function callback with simple parameters; string, computed and aliased callbacks are rejected. Function callback bodies are scanned and cannot be followed by coercion or another computation. Computed access and aliases of `window`, `globalThis`, `self`, `navigator`, `document` and `defaultView` are rejected; use direct dot properties. Computed lookups on `this`, `top`, `parent` and `frames` are also rejected; ordinary instance comparisons and coordinate properties remain supported.
- The JavaScript scan is a small lexer: comments, strings, regular-expression literals and template text are inert, `${...}` template parts are code, and an unterminated string, comment, regex or template, or an escaped identifier, is rejected. Line comments end at CR, LF, U+2028 or U+2029. `<script>` blocks are scanned unless their `type` is clearly not JavaScript (shaders, JSON); `importmap` and `speculationrules` blocks are rejected. HTML comment markers (`<!--`, `-->`) in script bodies are rejected even in JS strings or non-JS blocks: Python's HTMLParser closes at the first `</script>` in the browser's double-escaped script state and can omit executable text. External JS also rejects these markers in code; ordinary comments outside script tags remain supported. `export * from` and `export {..} from` are checked like `import`; a `/` after `)` or `}` is read as division and rejected when a regular-expression reading would swallow a quote or a checked name. This conservative scan is not a full JavaScript parser or a proof against arbitrary runtime indirection. The allowlist remains the publication boundary; do not relax the checks to admit a new demo.
- Landing page (2026-12-11): `build_site.py` renders `_site/index.html` from `site/index.template.html` and the card text in `site/demos.json`, and ships the files in `SITE_ASSETS`: the favicon, `field.css`, `field.js`, `flake.js` (the snowflake card's drawing), `site/kit/` and the pictures in `site/doors/`. The pictures in `site/share/` (1200 by 630, taken from the running pages) are what a messenger shows for a link: the build adds the `og:` tags to the published copy of each page after the scan, from the page's own title and description, and changes nothing else in it. A page without a description or a picture gets no tags, and a test asks for both. These files sit beside the script and are not on the allowlist because they are not demo artifacts. Only allowlisted demos get a card; a published demo without one still appears under "More demos", and a test requires a card for every allowlisted demo. The rendered page and every text asset pass the same reference scan as a demo, before any output is written; fonts, their licence texts and the pictures are shipped unscanned, so review them by hand when they change. They get no remote exemption. The template writes each repository link as `href="#source-repository"`, which is inert while scanned. That marker must be the whole double-quoted `href` of an `<a>` (checked on entity-decoded attributes and raw text), and only those raw attributes are swapped for `https://github.com/Chris0Jeky/SwarmingLilMen` after the scan passes. The three picture links on the first screen are `doors` in `demos.json`; each names a published demo and a picture in `SITE_ASSETS`, taken from the running page (760 by 658, WebP). The other worlds follow below as a wall of the same kind of pictures (`wall`), loaded when they are near; the three labs have cards only. Allowlisting `js-demos/index.html` or `js-demos/favicon.svg` is refused because the build generates them. Since 2026-12-19 the page is drawn as one night outdoors, from dusk to sunrise, with a live flock in the opening and one small live drawing on each card. Each chapter opens on a wide particle drawing for its `look` (`back` in `field.js`), and a large crowd stands between the last chapter and sunrise; these are decoration, not demos. Every drawing moves by itself and also answers a pointer. `sim` in `demos.json` names the card's drawing, `look` its section's light and `ridge` the line of hills below it. Where the browser offers idle time (`requestIdleCallback`), first frames are drawn then, to keep that work out of scrolling where possible; a drawing reached before its turn, or in a browser without it, makes its first frame on arrival. Every drawing pauses off screen, rests on one finished frame under `prefers-reduced-motion`, and stops with the page's pause button; without scripts the words and links remain. The drawings are sketches, separate from both the demos and the native engine. `site/kit/` is copied from the maintainer's own design toolkit, so change a piece there first. National Park and Sofia Sans are under the SIL Open Font License 1.1, with the licences beside them. Card text must stay true of each demo's `index.html`. `screenshots/` keeps the before and after captures for the 2026-12-11 redesign and is not published.
- `.github/workflows/pages-demos.yml` builds `_site/` and deploys it with `actions/deploy-pages`. It is `workflow_dispatch` only; redeploys are manual dispatches from `main`. Pages source is GitHub Actions. Do not add push, pull_request or schedule triggers without a new owner decision.

The index page labels the demos as separate from the native engine and makes no performance claim. Rollback: disable GitHub Pages for the repository. Any further publication change (new artifacts, new origin, paid hosting) remains a separate owner approval.

## Scanner grammar limits (2026-11-02)

Numeric JavaScript tokens stop before member access, including `0..constructor`; the lexer can
therefore apply its existing constructor guard. CSS imports are checked with or without whitespace
and across comment separators, after escape decoding. CSS `image()`, `image-set()`/`-webkit-image-set()`,
`cross-fade()`/`-webkit-cross-fade()` and `src()` are rejected as unsupported because they can load
string URLs outside the supported `url(...)` grammar. No allowlisted demo needs those functions.

The JavaScript lexer also supplies code tokens to a bounded name-analysis pass. It rejects
constructor acquisition through ordinary, quoted or computed object binding keys, including
nested patterns and function parameters. Computed object keys must be a single unescaped safe
string or numeric literal; escaped property names are not evaluated. This deliberately also
rejects some harmless object-property definitions using the same unsupported syntax. Normal
class constructors, ordinary data destructuring and inert strings/comments remain supported.

Within one scanned artifact, visible function/class declarations and function/arrow assignments
make nonliteral property access on those bare bindings unsupported. Straightforward bare-name
aliases and `.bind(...)` aliases inherit that restriction. Plain `=` and logical `||=`, `??=`,
`&&=` assignments contribute these restrictions even when their execution is conditional.
Visible dangerous string-key bindings
are rejected when used in a computed lookup, including simple literal concatenation, reassignment,
`+=`, a one-string array's key coercion, and aliases. Escaped, interpolated or parenthesized
string-key bindings are conservatively unresolved, even when a person can see a safe value.
Line terminators, including those in comments, preserve semicolon-free alias boundaries;
newlines before calls, indexing, member access, tagged templates or binary operators continue
the expression. Each script block, inline event handler and `javascript:` URL is lexed separately,
then shares these name restrictions with the other executable units in the same HTML/SVG artifact.
Explicit unit boundaries end aliases and prevent a call, bracket, comment or other token sequence
from continuing into the next unit. The analysis uses all visible assignments regardless of their
order or scope, including module and handler scopes, so shadowing or a later safe assignment does
not clear a restriction. It does not confuse a bare local name such as `value` with a property name
in `ui.value`. Separate allowlisted files do not share binding analysis.

Visible reflection and prototype access are outside the admitted language. `Reflect` and `Proxy`
identifiers are reserved in executable code, including aliases and locally shadowed bindings.
Dot access to `prototype`, `__proto__`, `getPrototypeOf`, `setPrototypeOf`,
`getOwnPropertyDescriptor`, `getOwnPropertyDescriptors`, `getOwnPropertyNames`,
`getOwnPropertySymbols`, `defineProperty`, `defineProperties`, `__defineGetter__`,
`__defineSetter__`, `__lookupGetter__`, `__lookupSetter__` and `toPrimitive` is also rejected.
These names, plus `Reflect` and `Proxy`, cannot be acquired through a literal computed key, a visible
string-key alias or an object binding key. The rule reserves these property names on any receiver,
even a harmless data object: this bounded pass does not prove receiver types. Bare local names such
as `prototype`, inert strings/comments/regexes, ordinary data indices, function dictionaries,
`Object.assign`, `Object.entries` and numeric `.toString(...)` remain supported. None of the seven
published demos needs the rejected reflection APIs.

These checks do not prove that arbitrary JavaScript is offline. The existing demos need unresolved
numeric/data indices and function dictionaries, so those uses remain admitted. The pass does not
infer arbitrary member/returned values, interprocedural arguments, prototype access hidden through
unresolved keys, general coercions or bindings shared across separate files. Those can still hide
dynamic-code acquisition; the residual indirection scope is tracked in
[issue #164](https://github.com/Chris0Jeky/SwarmingLilMen/issues/164). Retain explicit artifact review
and the publication allowlist. This is neither
a JavaScript execution engine nor a security sandbox.
Opaque `data:`/`blob:` resource URLs, including images, are rejected; their decoded dependencies
are not scanned. Scanner tests build temporary copies and never deploy Pages.
