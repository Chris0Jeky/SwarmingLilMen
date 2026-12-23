"""Tests for build_site.py. Run: py -3 -m unittest discover -s .hosting -p "test_*.py"
Each fixture is a throwaway repo in a temp dir; the last test runs the real allowlist."""
import json
import re
import shutil
import tempfile
import unittest
from pathlib import Path

import build_site

REPO = Path(__file__).resolve().parents[1]
PAGE = "<!doctype html><title>{t}</title><canvas></canvas><script>{js}</script>"


def make_repo(allow, files):
    tmp = tempfile.TemporaryDirectory()
    root = Path(tmp.name)
    (root / ".hosting").mkdir()
    (root / ".hosting" / "publish-allowlist.txt").write_text("# c\n" + "\n".join(allow) + "\n", encoding="utf-8")
    for rel, text in files.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")
    return tmp, root


class BuildSiteTests(unittest.TestCase):
    def build(self, allow, files):
        tmp, root = make_repo(allow, files)
        self.addCleanup(tmp.cleanup)
        return root, build_site.build(root, root / "_site")

    def test_happy_path_copies_only_allowlisted_and_writes_index(self):
        root, errors = self.build(
            ["js-demos/a/index.html"],
            {"js-demos/a/index.html": PAGE.format(t="Demo A", js="1"),
             "js-demos/a/README.md": "x", "js-demos/a/tests/t.js": "x"})
        self.assertEqual(errors, [])
        self.assertTrue((root / "_site/a/index.html").is_file())
        self.assertFalse((root / "_site/a/README.md").exists())
        self.assertFalse((root / "_site/a/tests").exists())
        index = (root / "_site/index.html").read_text(encoding="utf-8")
        self.assertIn('href="a/index.html"', index)
        self.assertIn("Demo A", index)

    def test_a_demo_may_link_back_to_the_landing_page_only(self):
        for target, ok in (("../index.html", True), ("../other.html", False), ("../../index.html", False), ("../../js-demos/index.html", False), ("../../js-demos/a/index.html", False), ("../a/index.html", True), ("../index.html/", False)):
            with self.subTest(target=target):
                _, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": f'<a href="{target}">All demos</a>'})
                self.assertEqual(errors == [], ok, errors)

    def test_symlinked_entry_fails(self):
        tmp, root = make_repo(["js-demos/a/index.html"], {"excluded.txt": "secret"})
        self.addCleanup(tmp.cleanup)
        (root / "js-demos/a").mkdir(parents=True)
        try:
            (root / "js-demos/a/index.html").symlink_to(root / "excluded.txt")
        except OSError:
            self.skipTest("cannot create symlinks on this host")
        errors = build_site.build(root, root / "_site")
        self.assertTrue(any("symlink" in e for e in errors), errors)
        self.assertFalse((root / "_site").exists())

    def test_missing_allowlisted_file_fails(self):
        _, errors = self.build(["js-demos/a/index.html"], {})
        self.assertTrue(any("missing" in e for e in errors), errors)

    def test_local_reference_not_on_allowlist_fails(self):
        html = '<script src="app.js"></script>' + PAGE.format(t="A", js="1")
        root, errors = self.build(["js-demos/a/index.html"],
                                  {"js-demos/a/index.html": html, "js-demos/a/app.js": "1"})
        self.assertTrue(any("app.js" in e and "not on the allowlist" in e for e in errors), errors)
        self.assertFalse((root / "_site").exists())

    def test_local_reference_on_allowlist_passes(self):
        html = '<link rel="stylesheet" href="s.css"><script src="./app.js"></script>' + PAGE.format(t="A", js="1")
        _, errors = self.build(["js-demos/a/index.html", "js-demos/a/s.css", "js-demos/a/app.js"],
                               {"js-demos/a/index.html": html, "js-demos/a/s.css": "a{}", "js-demos/a/app.js": "1"})
        self.assertEqual(errors, [])

    def test_unquoted_local_attributes_fail(self):
        for tag in ("<script src=missing.js></script>", "<a href=missing.html>x</a>",
                    "<video poster=missing.png></video>"):
            with self.subTest(tag=tag):
                root, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": tag})
                self.assertTrue(any("missing." in e and "not on the allowlist" in e for e in errors), errors)
                self.assertFalse((root / "_site").exists())

    def test_unquoted_remote_attributes_fail(self):
        for url in ("https://cdn.example/x.js", "//cdn.example/x.js"):
            with self.subTest(url=url):
                _, errors = self.build(["js-demos/a/index.html"],
                                       {"js-demos/a/index.html": f"<script SRC={url}></script>"})
                self.assertTrue(any(url in e and "remote" in e for e in errors), errors)

    def test_literal_js_url_assignments_fail(self):
        url = "https://cdn.example/x.js"
        for rel in ("js-demos/a/index.html", "js-demos/a/app.js", "js-demos/a/app.mjs"):
            for js in (f"var s=document.createElement('script');s.src='{url}';",
                       f'img.src = "{url}";', f"a.href='{url}';", f"video.poster='{url}';",
                       f"const markup = `<img src='{url}'>`;"):
                with self.subTest(rel=rel, js=js):
                    text = PAGE.format(t="A", js=js) if rel.endswith(".html") else js
                    root, errors = self.build([rel], {rel: text})
                    self.assertTrue(any(url in e and "remote" in e for e in errors), errors)
                    self.assertFalse((root / "_site").exists())

    def test_namespaced_and_data_url_attributes_fail(self):
        for rel in ("js-demos/a/index.html", "js-demos/a/image.svg"):
            for name in ("xlink:href", "data-src", "data-href", "data-poster"):
                for url in ("missing.png", "https://cdn.example/x.png"):
                    with self.subTest(rel=rel, name=name, url=url):
                        text = f"<svg><image {name}={url}></image></svg>"
                        root, errors = self.build([rel], {rel: text})
                        self.assertTrue(any(url in e for e in errors), errors)
                        self.assertFalse((root / "_site").exists())

    def test_srcset_candidates_are_checked(self):
        for url in ("missing.png", "https://cdn.example/x.png"):
            with self.subTest(url=url):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.png"],
                    {"js-demos/a/index.html": f'<img srcset="ok.png 1x, {url} 2x">',
                     "js-demos/a/ok.png": "image"})
                self.assertTrue(any(url in e for e in errors), errors)

    def test_imagesrcset_candidates_are_checked(self):
        for value in ("missing.png", '"ok.png 1x, https://example.test/missing.png 2x"'):
            with self.subTest(value=value):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.png"],
                    {"js-demos/a/index.html": f"<link rel=preload as=image imagesrcset={value}>",
                     "js-demos/a/ok.png": "image"})
                self.assertTrue(any("missing.png" in e for e in errors), errors)

    def test_meta_refresh_url_is_checked(self):
        for content, url in (("0; URL='missing.html'", "missing.html"),
                             ("0;url=https://example.test/", "https://example.test/")):
            with self.subTest(content=content):
                _, errors = self.build(["js-demos/a/index.html"],
                    {"js-demos/a/index.html": f'<meta HTTP-EQUIV=Refresh content="{content}">'})
                self.assertTrue(any(url in e for e in errors), errors)

    def test_allowlisted_attribute_candidates_pass(self):
        _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.png"],
            {"js-demos/a/index.html": '<img src=ok.png srcset="ok.png 1x, ok.png 2x">'
                                    '<link imagesrcset="ok.png 1x, ok.png 2x">'
                                    '<meta http-equiv=refresh content="0; url=index.html">',
             "js-demos/a/ok.png": "image"})
        self.assertEqual(errors, [])

    def test_css_and_js_references_are_found(self):
        js = 'fetch("data.json"); const w = new Worker(\'w.js\');'
        html = "<style>a{background:url(bg.png)}</style>" + PAGE.format(t="A", js=js)
        _, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": html})
        for name in ("bg.png", "data.json", "w.js"):
            self.assertTrue(any(name in e for e in errors), (name, errors))

    def test_computed_fetch_fails_closed(self):
        for js in ("fetch(variable)", "fetch ('ok.js' + variable)", "fetch(`ok.js/${variable}`)",
                   r"fetch('ok\x2ejs')",
                   "const message = `${fetch(variable)}`;"):
            with self.subTest(js=js):
                root, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.js"],
                    {"js-demos/a/index.html": PAGE.format(t="A", js=js), "js-demos/a/ok.js": "1"})
                self.assertTrue(any("cannot statically resolve fetch" in e for e in errors), errors)
                self.assertFalse((root / "_site").exists())

    def test_computed_import_fails_closed(self):
        for js in ("import(variable)", "import('ok.js' + variable)", "import(`ok.js/${variable}`)"):
            with self.subTest(js=js):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.js"],
                    {"js-demos/a/index.html": '<script src=ok.js></script>', "js-demos/a/ok.js": js})
                self.assertTrue(any("cannot statically resolve import" in e for e in errors), errors)

    def test_multiline_import_fails_closed(self):
        for js in ("import {\n  thing\n} from 'ok.js';", "import thing\nfrom 'ok.js';",
                   "import(\n'ok.js'\n)"):
            with self.subTest(js=js):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.js"],
                    {"js-demos/a/index.html": PAGE.format(t="A", js=js), "js-demos/a/ok.js": "1"})
                self.assertTrue(any("import" in e and "multi-line" in e for e in errors), errors)

    def test_import_literal_references_are_checked(self):
        for js in ("import('missing.js');", "import thing from 'missing.js';",
                   "import 'https://example.test/missing.js';"):
            with self.subTest(js=js):
                _, errors = self.build(["js-demos/a/index.html"],
                                       {"js-demos/a/index.html": PAGE.format(t="A", js=js)})
                self.assertTrue(any("missing.js" in e for e in errors), errors)

    def test_inline_js_attributes_are_checked(self):
        for tag, error in (('<button onclick="fetch(variable)">load</button>', "cannot statically resolve fetch"),
                           ('<a href="javascript:fetch(variable)">load</a>', "cannot statically resolve fetch"),
                           ('<a href="javascript:fetch(\'https://example.test/\')">load</a>', "remote")):
            with self.subTest(tag=tag):
                _, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": tag})
                self.assertTrue(any(error in e for e in errors), errors)

    def test_service_worker_literal_reference_is_checked(self):
        for url in ("missing.js", "https://example.test/worker.js"):
            with self.subTest(url=url):
                js = f"navigator.serviceWorker.register('{url}');"
                _, errors = self.build(["js-demos/a/index.html"],
                                       {"js-demos/a/index.html": PAGE.format(t="A", js=js)})
                self.assertTrue(any(url in e for e in errors), errors)

    def test_computed_service_worker_fails_closed(self):
        for arg in ("variable", "'ok.js' + variable", "`ok.js/${variable}`"):
            with self.subTest(arg=arg):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.js"],
                    {"js-demos/a/index.html": PAGE.format(t="A", js=f"navigator.serviceWorker.register({arg});"),
                     "js-demos/a/ok.js": "1"})
                self.assertTrue(any("cannot statically resolve serviceWorker.register" in e for e in errors), errors)

    def test_literal_js_references_on_allowlist_pass(self):
        for js in ("fetch('ok.js', {cache: 'no-cache'});", "fetch(`ok.js`);", "import('ok.js');",
                   "import thing from 'ok.js';", "import 'ok.js';",
                   "const url = import.meta.url;",
                   "navigator.serviceWorker.register('ok.js', {scope: './'});"):
            with self.subTest(js=js):
                _, errors = self.build(["js-demos/a/index.html", "js-demos/a/ok.js"],
                    {"js-demos/a/index.html": PAGE.format(t="A", js=js), "js-demos/a/ok.js": "1"})
                self.assertEqual(errors, [])

    def test_js_comments_and_strings_are_not_requests(self):
        js = "// fetch('https://example.test/')\nconst message = \"fetch('https://example.test/')\";"
        _, errors = self.build(["js-demos/a/index.html"],
                               {"js-demos/a/index.html": PAGE.format(t="A", js=js)})
        self.assertEqual(errors, [])

    def test_remote_reference_fails(self):
        html = '<script src="https://cdn.example/x.js"></script>' + PAGE.format(t="A", js="1")
        _, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": html})
        self.assertTrue(any("remote" in e for e in errors), errors)

    def test_inert_references_are_ignored(self):
        html = ('<a href="#x">x</a><a href="mailto:demo@example.test">mail</a>'
                "<script>a.href=URL.createObjectURL(b)</script>" + PAGE.format(t="A", js="1"))
        _, errors = self.build(["js-demos/a/index.html"], {"js-demos/a/index.html": html})
        self.assertEqual(errors, [])

    def test_disallowed_entries_fail(self):
        files = {"js-demos/a/index.html": PAGE.format(t="A", js="1"), "js-demos/a/VERIFICATION.md": "x",
                 "js-demos/a/tests/t.js": "x", "secret.html": "x"}
        for bad in ("js-demos/a/VERIFICATION.md", "js-demos/a/tests/t.js", "secret.html", "js-demos/../secret.html"):
            _, errors = self.build(["js-demos/a/index.html", bad], files)
            self.assertTrue(errors, bad)

    def test_real_allowlist_builds(self):
        with tempfile.TemporaryDirectory() as out:
            self.assertEqual(build_site.build(REPO, Path(out) / "_site"), [])


class LexerTests(unittest.TestCase):
    """#152: the JavaScript scan is a fail-closed boundary, so it must see the code the browser runs."""

    def scan(self, js, files=("ok.js",), kind="inline"):
        rel = "js-demos/a/index.html"
        tmp, root = make_repo([rel, *(f"js-demos/a/{f}" for f in files)],
                              {rel: js if kind == "raw" else PAGE.format(t="A", js=js),
                               **{f"js-demos/a/{f}": "1" for f in files}})
        self.addCleanup(tmp.cleanup)
        return build_site.build(root, root / "_site")

    def assertRejected(self, js, needle, **kw):
        errors = self.scan(js, **kw)
        self.assertTrue(any(needle in e for e in errors), (js, errors))

    def test_regex_literals_cannot_hide_code(self):
        for js in (r"""s.replace(/"/g,'&quot;'); fetch(variable); x = "a";""",
                   r"""s.replace(/'/g,'&#39;'); fetch(variable); x = 'a';""",
                   r"""const r = /\//; fetch(variable);""",
                   r"""const r = /[/]/; fetch(variable);""",
                   r"""x = y ? /"/ : /'/; fetch(variable); z = "q";""",
                   r"""if (a) { return /"/.test(b); } fetch(variable); z = "q";""",
                   r"""const t = typeof /"/; fetch(variable); z = "q";"""):
            with self.subTest(js=js):
                self.assertRejected(js, "cannot statically resolve fetch")

    def test_regex_literals_and_division_are_accepted(self):
        for js in (r"""const e = s.replace(/"/g,'&quot;').replace(/'/g,'&#39;');""",
                   r"""const ok = /[/"']/.test(s) && /\//.test(s) && /a\/\//.test(s);""",
                   "const h = (a + b) / 2, k = a / b / c, m = a[0] / 2, n = 1 / 2; i++ / 2; const q = \"'\";",
                   "function f(s){ return /\"/.test(s); }\nconst q = `x`;",
                   "const t = `${a}` / 2;"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_unterminated_constructs_fail_closed(self):
        for js in ("const a = 'x;\nfetch('ok.js');", 'const a = "x', "const a = `x", "const a = `${x",
                   "/* fetch('ok.js');", "const r = /abc\nfetch('ok.js');", "const r = /[abc/;",
                   r"fetch(variable)"):
            with self.subTest(js=js):
                self.assertTrue(self.scan(js), js)

    def test_template_expressions_are_code_and_text_is_inert(self):
        for js in ("const m = `a ${ fetch(variable) } b`;",
                   "const m = `a ${ `b ${ fetch(variable) }` } c`;",
                   "const m = `${ {a: 1}.a } ${ fetch(variable) }`;",
                   "const m = `${ x }` + fetch(variable);",
                   "const m = `${ import(variable) }`;"):
            with self.subTest(js=js):
                self.assertTrue(self.scan(js), js)
        for js in ("const m = `import now`;", "const m = `typeof fetch`;", "const m = `obj.fetch(x)`;",
                   "const m = `{import: 1}`;", "const m = `fetch(variable) new WebSocket(x)`;",
                   r"const m = `a \` fetch(variable) \${ fetch(variable) }`;",
                   "const m = `a ${ {b: 'c'}.b } import now ${ x ? `y ${ z }` : 'w' } fetch(x)`;"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_template_expression_references_are_checked(self):
        self.assertRejected("const m = `${ fetch('https://example.test/') }`;", "remote")
        self.assertRejected("const m = `${ fetch('missing.js') }`;", "not on the allowlist")
        self.assertEqual(self.scan("const m = `${ fetch('ok.js') }`;"), [])

    def test_unlisted_worker_and_script_loaders_fail_closed(self):
        for js, needle in (("new Worker(variable)", "Worker"), ("new SharedWorker(variable)", "SharedWorker"),
                           ("new Worker('ok.js' + variable)", "Worker"), ("importScripts(variable)", "importScripts"),
                           ("importScripts('ok.js', variable)", "importScripts"),
                           ("const W = Worker; new W('ok.js')", "Worker"),
                           ("const sw = navigator.serviceWorker; sw.register(variable)", "serviceWorker"),
                           ("const sw = navigator.serviceWorker; sw.register('ok.js')", "serviceWorker"),
                           ("navigator['serviceWorker']; sw.register(variable)", "global access"),
                           ("navigator.serviceWorker.getRegistration()", "serviceWorker")):
            with self.subTest(js=js):
                self.assertRejected(js, needle)

    def test_literal_workers_are_resolved_against_the_allowlist(self):
        self.assertRejected("new Worker('missing.js')", "not on the allowlist")
        self.assertRejected("importScripts('https://example.test/x.js')", "remote")
        for js in ("new Worker('ok.js');", "new SharedWorker('ok.js', {name: 'n'});", "importScripts('ok.js');"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_network_apis_are_denied(self):
        for js in ("new WebSocket('wss://example.test/')", "new WebSocket(variable)",
                   "const ws = new WebSocket('ok.js')", "new EventSource('ok.js')",
                   "new EventSource(variable)", "navigator.sendBeacon('ok.js', data)",
                   "navigator.sendBeacon(variable)", "const x = new XMLHttpRequest(); x.open('GET', variable)",
                   "const X = XMLHttpRequest; new X().open('GET', 'ok.js')", "new WebTransport(variable)"):
            with self.subTest(js=js):
                self.assertTrue(any("forbidden" in e for e in self.scan(js)), js)

    def test_denied_names_in_inert_text_are_accepted(self):
        for js in ("// new WebSocket(x)\nconst a = 'new EventSource(x)';", "const a = `sendBeacon XMLHttpRequest`;",
                   "const a = /WebSocket/;"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_executable_script_types_are_scanned(self):
        for attrs in ("", " type=module", ' type="Module "', ' type="text/javascript"', ' type="TEXT/JAVASCRIPT"',
                      ' type="application/javascript"', ' type="text/ecmascript"', ' type=""',
                      ' type="application/x-javascript"', ' type="text/jscript"', ' type="text/livescript"',
                      ' type=module nomodule'):
            with self.subTest(attrs=attrs):
                self.assertRejected(f"<script{attrs}>fetch(variable);</script>", "cannot statically resolve fetch",
                                    kind="raw")

    def test_import_maps_and_speculation_rules_are_rejected(self):
        for kind in ("importmap", "speculationrules", "ImportMap"):
            with self.subTest(kind=kind):
                self.assertRejected(f'<script type="{kind}">{{"imports": {{"a": "https://example.test/a.js"}}}}</script>',
                                    "not supported", kind="raw")

    def test_non_javascript_script_blocks_are_inert(self):
        for attrs, body in ((' type="x-shader/x-fragment"', "void main(){ import now; fetch(x); /* \"unclosed */ `"),
                            (' type="application/json"', '{"fetch": "import", "a": [1, 2'),
                            (' type="application/ld+json"', '{"@context": "fetch(variable)"}'),
                            (' type="text/plain"', "typeof fetch; new WebSocket(x)")):
            with self.subTest(attrs=attrs):
                self.assertEqual(self.scan(f"<script{attrs}>{body}</script>", kind="raw"), [])

    def test_duplicate_type_attributes_cannot_make_a_script_inert(self):
        for attrs in (' type="module" type="text/plain"', ' type="text/plain" type="module"',
                      ' type="x-shader/x-fragment" TYPE=text/javascript'):
            with self.subTest(attrs=attrs):
                self.assertRejected(f"<script{attrs}>fetch(variable);</script>",
                                    "cannot statically resolve fetch", kind="raw")
        self.assertRejected('<script type="importmap" type="text/plain">{}</script>', "not supported", kind="raw")
        self.assertEqual(self.scan('<script type="text/plain" type="application/json">fetch(</script>', kind="raw"), [])

    def test_slash_after_a_closing_brace_or_paren_cannot_hide_code(self):
        for js in ("x = {}/2; fetch('https://evil.example/x.js'); y = x/2;",
                   "x = {}/2; fetch(variable); y = x/2;",
                   "x = (a)/2; fetch(variable); y = (b)/2;",
                   "x = (a)/2; fetch('https://evil.example/x.js'); y = (b)/2;",
                   "x = `${ {}/2 }`; fetch(variable); y = `${ {}/2 }`;",
                   "if (a) /\"/.test(b); fetch(variable); z = \"q\";"):
            with self.subTest(js=js):
                self.assertTrue(self.scan(js), js)

    def test_slash_after_a_closing_brace_or_paren_is_otherwise_accepted(self):
        for js in ("const h = (a + b) / 2, k = (c)/3, m = {a: 1}.a / 2 + 1 / 3;",
                   "function f(){}\n/x/.test(s);",
                   "if (a) /x/.test(b);",
                   "const o = {}; const v = (o.a)/2 + (o.b)/4;",
                   "const m = `${ {}/2 } ${ (a)/3 }`;"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_export_from_references_are_checked(self):
        for js, needle in (("export * from 'missing.js';", "not on the allowlist"),
                           ("export * as ns from 'https://example.test/x.js';", "remote"),
                           ("export {a} from 'missing.js';", "not on the allowlist"),
                           ("export {\n  a,\n  b as c\n} from 'missing.js';", "not on the allowlist"),
                           ("export { a as default } from 'https://example.test/x.js'", "remote"),
                           ("export * from variable;", "cannot statically resolve export"),
                           ("export { 'a}' as b } from 'missing.js';", "cannot statically resolve export")):
            with self.subTest(js=js):
                self.assertRejected(js, needle)

    def test_local_exports_and_allowlisted_re_exports_pass(self):
        for js in ("export * from 'ok.js';", "export * as ns from 'ok.js';", "export {a} from \"ok.js\";",
                   "const a = 1; export {a}; export {a as b};", "export const x = 1; export default function(){}",
                   "export default {from: 1};", "export function f(){ return /\"/.test(s); }"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_script_text_split_across_parser_chunks_is_one_unit(self):
        js = "const a = 'x < y'; const b = a < 2 && 3 > 1; fetch(variable);"
        self.assertRejected(js, "cannot statically resolve fetch")
        self.assertEqual(self.scan("const a = 'x < y'; const b = a < 2 && 3 > 1;"), [])

    def test_inert_script_blocks_still_expose_attribute_references(self):
        self.assertRejected('<script type="application/json" src="https://example.test/x.json"></script>',
                            "remote", kind="raw")


class ScannerBypassTests(unittest.TestCase):
    """#156/#158: rejection must happen before any publication output is touched."""

    scan = LexerTests.scan

    def reject(self, source, needle, **kw):
        errors = self.scan(source, **kw)
        self.assertTrue(any(needle in error for error in errors), (source, errors))

    def test_eval_is_rejected(self):
        for js in ("eval(code)", "(0, eval)(code)", "const run = eval; run(code)",
                   "eval /* comment */ (code)", "window.eval(code)"):
            with self.subTest(js=js):
                self.reject(js, "forbidden dynamic code API eval")

    def test_function_constructor_is_rejected(self):
        for js in ("Function(code)()", "new Function(code)()", "const F = Function; F(code)()",
                   "globalThis.Function(code)()"):
            with self.subTest(js=js):
                self.reject(js, "forbidden dynamic code API Function")

    def test_numeric_literal_cannot_swallow_constructor_tokens(self):
        for js in ('0..constructor.constructor(source)()',
                   '0x0.constructor.constructor(source)()',
                   '1e2.constructor.constructor(source)()'):
            with self.subTest(js=js):
                self.reject(js, "forbidden dynamic code property constructor")

    def test_css_import_without_whitespace_or_after_comment_is_checked(self):
        for css in ('@import"https://example.test/remote.css";',
                    '@import/**/"https://example.test/remote.css";',
                    r'@\69mport/**/"https://example.test/remote.css";'):
            with self.subTest(css=css):
                self.reject('<style>' + css + '</style>', "remote reference", kind="raw")
                tmp, root = make_repo(["js-demos/a/style.css"], {"js-demos/a/style.css": css})
                self.addCleanup(tmp.cleanup)
                errors = build_site.build(root, root / "_site")
                self.assertTrue(any("remote reference" in error for error in errors), errors)
                self.assertFalse((root / "_site").exists())

    def test_css_import_comment_separated_allowlisted_reference_passes(self):
        for css in ('@import"ok.js";', '@import/**/"ok.js";', r'@\69mport/**/"ok.js";'):
            with self.subTest(css=css):
                self.assertEqual(self.scan('<style>' + css + '</style>', kind="raw"), [])

    def test_css_image_resource_functions_fail_closed(self):
        for function in ('image-set', '-webkit-image-set', 'image', 'cross-fade', '-webkit-cross-fade', 'src'):
            for url in ('https://example.test/image.png', 'missing.png', 'ok.js'):
                with self.subTest(function=function, url=url):
                    self.reject(f'<style>a{{background:{function}("{url}" 1x)}}</style>',
                                "unsupported CSS resource function", kind="raw")

    def test_css_escapes_cannot_manufacture_string_or_comment_boundaries(self):
        for prefix in (r'''content:"\"";''', r'--x:\/\*;', r'--x:\2f\2a;'):
            with self.subTest(prefix=prefix):
                css = 'a{' + prefix + 'background:image-set("https://example.test/x.png" 1x)}'
                self.reject('<style>' + css + '</style>', "unsupported CSS resource function", kind="raw")

    def test_indirect_function_constructors_are_rejected(self):
        for js in ('''(function(){}).constructor("return globalThis['fetch']('https://example.test/x')")();''',
                   "const F = (() => {}).constructor; F(source)()",
                   "obj /* gap */ . /* gap */ constructor(source)()",
                   "obj?.constructor(source)()"):
            with self.subTest(js=js):
                self.reject(js, "forbidden dynamic code property constructor")
        for js in ("obj['constructor'](source)()",
                   'obj["con" + "structor"](source)()',
                   "(function(){})[key](source)()", "(() => {})?.[key](source)()"):
            with self.subTest(js=js):
                self.reject(js, "computed string or function property access")

    def test_this_aliases_and_computed_string_keys_are_rejected(self):
        for js in ('const g=this;g["fe"+"tch"]("https://example.test/x");',
                   'const g=(this);g[key](url)', 'const g={root:this};g.root[key](url)',
                   'const g = (() => this)(); g[key](url)'):
            with self.subTest(js=js):
                self.reject(js, "computed or aliased global access this")
        for js in ('obj["fe" + "tch"](url)', "obj?.['fe' + 'tch'](url)",
                   r"obj['con\x73tructor'](source)()", 'obj[`constructor`](source)()'):
            with self.subTest(js=js):
                self.reject(js, "computed string or function property access")

    def test_safe_literal_keys_and_instance_identity_are_accepted(self):
        for js in ("PRESETS['fault-line'](); obj[\"name\"] = values[index];",
                   "class Vec { constructor(x) { this.x = x; } }",
                   "if (other !== this) work(); if (other === this && ok) work();",
                   "const text = '.constructor(code)'; const keys = ['constructor'];"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_visible_reflection_globals_are_outside_the_admitted_language(self):
        for source in (
            # Complete constructor-acquisition examples are scanned as text, never executed.
            "const key = ['con', 'structor'].join(''); const method = Reflect.get(() => {}, key); "
            "method('return 1')();",
            "const reflect = Reflect; reflect.get(holder, key)(source)();",
            "const proxy = new Proxy(holder, handlers); proxy[key](source)();",
            "const Factory = Proxy; const proxy = new Factory(holder, handlers);",
            # These reserved names remain unsupported even when locally shadowed.
            "const Reflect = data; Reflect.get(key);",
            "class Proxy {} const item = new Proxy();",
        ):
            with self.subTest(source=source):
                self.reject(source, "reflection")

    def test_visible_prototype_and_descriptor_access_is_rejected(self):
        for source in (
            "const key = ['con', 'structor'].join(''); const proto = Object.getPrototypeOf(() => {}); "
            "proto[key]('return 1')();",
            "Object.setPrototypeOf(value, callable); value[key](source)();",
            "const proto = Holder.prototype; const ctor = proto[key]; ctor[key](source)();",
            "const key = ['con', 'structor'].join(''); const value = {}; value.__proto__ = () => {}; "
            "value[key]('return 1')();",
            "const descriptor = Object.getOwnPropertyDescriptor(holder, key); descriptor.value(source)();",
            "const descriptors = Object.getOwnPropertyDescriptors(holder); descriptors[key].value(source)();",
            "const names = Object.getOwnPropertyNames(holder); holder[names[index]](source)();",
            "const keys = Object.getOwnPropertySymbols(holder); holder[keys[index]](source)();",
            "Object.defineProperty(value, key, {value: callable}); value[key](source)();",
            "Object.defineProperties(value, descriptors); value[key](source)();",
            "value.__defineGetter__(key, callback); value[key](source)();",
            "value.__defineSetter__(key, callback); value[key] = source;",
            "const method = value.__lookupGetter__(key); method(source)();",
            "const method = value.__lookupSetter__(key); method(source)();",
            "const key = Symbol.toPrimitive; value[key] = callable;",
            "const proto = Object?.getPrototypeOf(callable); proto[key](source)();",
        ):
            with self.subTest(source=source):
                self.reject(source, "reflection")

    def test_reflection_properties_cannot_be_acquired_by_literal_key_alias_or_binding(self):
        properties = (
            "Reflect", "Proxy", "prototype", "__proto__", "getPrototypeOf", "setPrototypeOf",
            "getOwnPropertyDescriptor", "getOwnPropertyDescriptors", "getOwnPropertyNames", "getOwnPropertySymbols",
            "defineProperty", "defineProperties", "__defineGetter__", "__defineSetter__",
            "__lookupGetter__", "__lookupSetter__", "toPrimitive",
        )
        for name in properties:
            for source in (
                f"const method = holder['{name}']; method(source);",
                f"const key = '{name}'; const alias = key; holder[alias](source);",
                f"const {{{name}: method}} = holder; method(source);",
            ):
                with self.subTest(name=name, source=source):
                    self.reject(source, "property")

    def test_ordinary_data_names_numeric_conversion_and_inert_reflection_text_are_supported(self):
        for source in (
            "const prototype = 4; values[prototype] = 2; const getPrototypeOf = read; getPrototypeOf(data);",
            "const text = 'Reflect Proxy prototype'; const names = ['getPrototypeOf', '__proto__'];",
            "const pattern = /Reflect|Proxy|prototype|__proto__/; const text = `Object.setPrototypeOf(x,y)`;",
            "// Reflect.get(holder,key)\n/* value.__proto__=fn */ work();",
            "const hash = value.toString(16).padStart(8, '0'); const text = value['toString'](16);",
            "Object.assign(settings, updates); for (const [key, value] of Object.entries(data)) values[key] = value;",
            "const symbol = Symbol('ordinary'); const prototypeLabel = metadata['prototypeLabel'];",
            "const formatters = {one: value => value}; formatters[name](42);",
        ):
            with self.subTest(source=source):
                self.assertEqual(self.scan(source), [])

    def test_reflection_rejections_preserve_existing_publication(self):
        for extension in ("html", "js", "mjs"):
            with self.subTest(extension=extension):
                rel = f"js-demos/a/source.{extension}"
                source = "const method = Reflect.get(holder, key); method(source)();"
                body = PAGE.format(t="A", js=source) if extension == "html" else source
                tmp, root = make_repo([rel], {rel: body})
                self.addCleanup(tmp.cleanup)
                out = root / "_site"
                out.mkdir()
                marker = out / "keep.txt"
                marker.write_bytes(b"previous reviewed build")
                errors = build_site.build(root, out)
                self.assertTrue(any("reflection" in error for error in errors), errors)
                self.assertEqual([p.name for p in out.iterdir()], ["keep.txt"])
                self.assertEqual(marker.read_bytes(), b"previous reviewed build")

    def test_variable_keys_on_function_bindings_and_aliases_are_rejected(self):
        for js in (
            "const key = 'constructor', f = () => {}; f[key](source)();",
            "const key = unknown; function f() {} f[key](source)();",
            "const f = function() {}; const alias = f; alias[key](source)();",
            "let alias; alias = f; function f() {} alias[key](source)();",
            "const f = async () => {}; const alias = f; const again = alias; again?.[key](source)();",
            "const f = function* () {}; f[key](source)();",
            "let f = []; f = () => {}; f[key](source)();",
            "const f = () => {}; const bound = f.bind(null); bound[key](source)();",
            "let first = second; let second = first; second = () => {}; first[key](source)();",
            "class C {} C[key](source)();",
            "const f = () => {}; const text = `${f[key](source)()}`;",
            "const f /* definition */ = () => {}; const alias /* assignment */ = f; alias /* lookup */ [key](source)();",
        ):
            with self.subTest(js=js):
                self.reject(js, "computed")

    def test_dangerous_variable_key_bindings_are_rejected(self):
        for js in (
            "const key = 'constructor'; value[key](source)();",
            "let key; key = 'constructor'; value[key](source)();",
            "const key = 'con' + 'structor'; value[key](source)();",
            "const key = `constructor`; value[key](source)();",
            r"const key = 'con\x73tructor'; value[key](source)();",
            "const key = 'constructor'; const alias = key; value[alias](source)();",
            "const key = 'constructor'; const async = key; const alias = async; value[alias](source)();",
            "let key = 'con'; key += 'structor'; value[key](source)();",
            "const key = ['constructor']; value[key](source)();",
            "const key = `con${suffix}`; value[key](source)();",
            "setTimeout(function() { const key = 'constructor'; value[key](source)(); }, 0);",
            "value[key](source)(); const key = 'constructor';",
        ):
            with self.subTest(js=js):
                self.reject(js, "computed")

    def test_function_aliases_are_restricted_across_script_blocks_and_handlers(self):
        definitions = ("function callable() {}", "const callable = () => {};", "class callable {}")
        uses = (
            "<script>callable[key](source)();</script>",
            '<button onclick="callable[key](source)()">run</button>',
            '<a href="javascript:callable[key](source)()">run</a>',
        )
        for definition in definitions:
            for use in uses:
                with self.subTest(definition=definition, use=use):
                    self.reject(f"<script>{definition}</script>" + use, "computed", kind="raw")

    def test_key_aliases_are_restricted_across_executable_units(self):
        for definition in (
            "<script>const key = 'constructor';</script>",
            '<button onclick="key = \'constructor\'">select</button>',
            '<a href="javascript:key = \'constructor\'">select</a>',
        ):
            for use in (
                "<script>value[key](source)();</script>",
                "<script>const alias = key;</script><script>value[alias](source)();</script>",
                '<button onclick="value[key](source)()">run</button>',
            ):
                with self.subTest(definition=definition, use=use):
                    self.reject(definition + use, "computed", kind="raw")

    def test_script_boundaries_end_aliases_before_a_new_expression(self):
        for following in ("(0)", "[0]", "`ordinary`", "/ordinary/.test('text')"):
            source = ("<script>const callable = () => {}; const alias = callable</script>"
                      f"<script>{following}; alias[key](source)();</script>")
            with self.subTest(following=following):
                self.reject(source, "computed", kind="raw")
        self.reject("<script>const callable = () => {};// comment ends with this script</script>"
                    "<script>callable[key](source)();</script>", "computed", kind="raw")

    def test_script_boundaries_cannot_complete_an_unclosed_lookup(self):
        for opening, closing in (("value[index", "];"), ("value?.[index", "];"),
                                 ("value[keys[index", "]];")):
            with self.subTest(opening=opening):
                self.reject(f"<script>{opening}</script><script>{closing}</script>",
                            "unclosed bracket", kind="raw")

    def test_artifact_name_restrictions_are_conservative_across_module_and_handler_scope(self):
        self.reject('<script type="module">const callable = () => {};</script>'
                    '<button onclick="const callable = data; callable[index]">read</button>',
                    "computed", kind="raw")
        self.reject("<script>const key = 'constructor';</script>"
                    "<script>function read(key) { return values[key]; }</script>",
                    "computed", kind="raw")

    def test_data_indices_and_inert_text_remain_supported_across_units(self):
        sources = (
            "<script>const key = 'label'</script><script>['ordinary']; data[key] = values[index];</script>",
            "<script>const formatters = {one: value => value};</script>"
            "<script>formatters[name](42); const value = grid.cells[index];</script>",
            '<script type="application/json">{"key":"constructor", "callable":"function"}</script>'
            '<script>value[key]; callable[index];</script>',
            "<script>const callable = () => {};</script>"
            '<button onclick="const text = \'callable[key](source)()\'">show</button>',
            '<div data-note="const key=\'constructor\';"></div><script>values[key];</script>',
        )
        for source in sources:
            with self.subTest(source=source):
                self.assertEqual(self.scan(source, kind="raw"), [])

    def test_cross_unit_rejections_preserve_existing_publication(self):
        rel = "js-demos/a/index.html"
        source = "<script>const key = 'constructor';</script><script>value[key](source)();</script>"
        tmp, root = make_repo([rel], {rel: source})
        self.addCleanup(tmp.cleanup)
        out = root / "_site"
        out.mkdir()
        marker = out / "keep.txt"
        marker.write_bytes(b"previous reviewed build")
        errors = build_site.build(root, out)
        self.assertTrue(any("computed" in error for error in errors), errors)
        self.assertEqual([p.name for p in out.iterdir()], ["keep.txt"])
        self.assertEqual(marker.read_bytes(), b"previous reviewed build")

    def test_logical_assignments_propagate_function_key_and_alias_restrictions(self):
        for operator in ("||=", "??=", "&&="):
            for body in (
                "let f=initial; f {op} ()=>{{}}; f[key](source)();",
                "let f=initial; f {op} class {{}}; f[key](source)();",
                "const f=()=>{{}}; let alias=initial; alias {op} f; alias[key](source)();",
                "let key=initial; key {op} 'constructor'; value[key](source)();",
                "const key='constructor'; let alias=initial; alias {op} key; value[alias](source)();",
                "const f=()=>{{}}; let alias=initial; alias {op} f\nalias[key](source)();",
            ):
                js = "function use(source,initial,value) {" + body.format(op=operator) + "}"
                with self.subTest(js=js):
                    self.reject(js, "computed")
            for body in (
                "let values=initial; values {op} []; values[index]=1;",
                "let key=initial; key {op} 'label'; const alias=key; data[alias]=values[index];",
            ):
                js = body.format(op=operator)
                with self.subTest(js=js):
                    self.assertEqual(self.scan(js), [])

    def test_semicolon_free_aliases_keep_all_js_line_boundaries(self):
        sources = (
            "const f=()=>{{}}{gap}const g=f{gap}const k='constructor'{gap}const h=k{gap}g[h](source)()",
            "function use(k) {{ const f=()=>{{}}; const alias=f{gap}alias[k](source)(); }}",
            "const key='constructor'; const alias=key{gap}value[alias](source)();",
            "function use(k) {{ const f=()=>{{}}; const alias=f{gap}return alias[k](source)(); }}",
        )
        # Comments preserve line terminators for ASI; U+2028/U+2029 are JS line endings too.
        for line in ("\n", "\r", "\r\n", "\u2028", "\u2029"):
            for gap in (line, " // comment" + line, " /*" + line + "*/ "):
                for source in sources:
                    js = source.format(gap=gap)
                    with self.subTest(js=js):
                        self.reject(js, "computed")
        for following in ("++counter", "--counter", "'ordinary string statement'"):
            with self.subTest(following=following):
                self.reject(f"const f=()=>{{}}; const alias=f\n{following}; alias[key](source)();", "computed")

    def test_semicolon_free_aliases_before_noncontinuing_expression_statements(self):
        # The private brand check is valid only inside its declaring class. These sources are
        # scanned, never executed; both aliases must survive the unrelated intervening statement.
        for statement in ("!0", "~0", "#p in target", ".5"):
            for line in ("\n", "\r", "\r\n", "\u2028", "\u2029"):
                for gap in (line, " // comment" + line, " /*" + line + "*/ "):
                    js = ("class Example { #p; run(target) { const f=()=>{}" + gap +
                          "const g=f" + gap + statement + ";" + gap +
                          "const k='constructor'" + gap + "const h=k" + gap +
                          statement + ";" + gap + "g[h](source)() } }")
                    with self.subTest(js=js):
                        self.reject(js, "computed")

    def test_newlines_do_not_split_continued_call_member_index_tag_or_operator_expressions(self):
        for js in (
            "function make() { return []; } const result = make\n(0); result[index];",
            "function make() { return []; } const result = make /*\n*/ (0); result[index];",
            "const f = () => {}; const result = f\n['name']; result[index];",
            "const f = () => {}; const result = f\n.name; result[index];",
            "const f = () => {}; const result = f\n?.name; result[index];",
            "function tag() { return []; } const result = tag\n`data`; result[index];",
            "function tag() { return []; } const result = tag\n`data-${value}`; result[index];",
            "const f = () => {}; const result = f\n+ 1; result[index];",
            "const f = () => {}; const result = f\n!= data; result[index];",
            "const f = () => {}; const result = f\n!== data; result[index];",
            "const f = () => {}; const result = f /*\n*/ !== data; result[index];",
            "const f = () => {}; const result = f\ninstanceof Object; result[index];",
            "const f = () => {}; const result = f\nin data; result[index];",
            "const key = 'na'\n+ 'me'; const alias = key\nconst result = data[alias];",
            "const key = 'name'\nconst alias = key\nconst result = data[alias]",
        ):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])
        self.reject("const key = 'con'\n+ 'structor'; value[key](source)();", "computed")

    def test_constructor_destructuring_is_rejected(self):
        for js in (
            "const {constructor: C} = () => {}; C(source)();",
            "const {constructor} = f; constructor(source)();",
            "let C; ({constructor: C} = f); C(source)();",
            "const {nested: {constructor: C}} = object; C(source)();",
            "function take({constructor: C}) { return C(source)(); }",
            "const take = ({constructor: C}) => C(source)();",
            "const {'constructor': C} = f; C(source)();",
            r"const {'con\x73tructor': C} = f; C(source)();",
            "const {['constructor']: C} = f; C(source)();",
            "const {['con' + 'structor']: C} = f; C(source)();",
            "const {[key]: C} = f; C(source)();",
        ):
            with self.subTest(js=js):
                self.reject(js, "property")

    def test_supported_data_keys_and_inert_indirection_text_are_accepted(self):
        for js in (
            "const key = 'label'; const alias = key; data[alias] = values[index];",
            "const values = []; values[index] = 1; const value = values[index + 1];",
            "const formatters = {one: value => value}; formatters[name](42);",
            "const value = `label-${id}`; const preset = PRESETS[ui.value];",
            "function values() {} const value = data.values[index];",
            "const text = 'function'; const label = 'class'; text[index] = label[index];",
            "const text = '('; const label = 'async'; text[index] = label[index];",
            "class Vec { constructor(x) { this.x = x; } } const {x} = vector;",
            "const {['name']: label, [0]: first} = data; const [key, [min, max]] = entry;",
            "const source = \"const key = 'constructor'; f[key](code)()\";",
            "const source = `const {constructor:C} = f`; const r = /constructor|f\\[key\\]/;",
            "// const key = 'constructor'; f[key](code)()\n/* const {constructor:C}=f */ work();",
        ):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_indirection_rejections_preserve_existing_output(self):
        sources = (
            "const key = 'constructor', f = () => {}; f[key](source)();",
            "const {constructor: C} = () => {}; C(source)();",
        )
        for extension in ("html", "js", "mjs"):
            for source in sources:
                with self.subTest(extension=extension, source=source):
                    rel = f"js-demos/a/source.{extension}"
                    body = PAGE.format(t="A", js=source) if extension == "html" else source
                    tmp, root = make_repo([rel], {rel: body})
                    self.addCleanup(tmp.cleanup)
                    out = root / "_site"
                    out.mkdir()
                    marker = out / "keep.txt"
                    marker.write_text("previous build", encoding="utf-8")
                    self.assertTrue(build_site.build(root, out))
                    self.assertEqual([p.name for p in out.iterdir()], ["keep.txt"])
                    self.assertEqual(marker.read_text(encoding="utf-8"), "previous build")

    def test_opaque_resource_urls_are_rejected(self):
        css = "data:text/css;base64,QGltcG9ydCAnaHR0cHM6Ly9leGFtcGxlLnRlc3QveC5jc3MnOw=="
        for markup in (f'<link rel=stylesheet href="{css}">',
                       '<link rel=stylesheet href="data:text/css,@import\'https://example.test/x.css\';">',
                       f'<link rel=stylesheet href="{css.replace("data:", "&#100;ata:")}">',
                       '<svg><image href="data:image/svg+xml,opaque"></image></svg>',
                       '<img src="data:image/svg+xml,opaque">',
                       '<img srcset="data:image/svg+xml,opaque 1x">',
                       '<link imagesrcset="data:image/svg+xml,opaque 1x">'):
            with self.subTest(markup=markup):
                self.reject(markup, "inline or opaque resource URLs", kind="raw")

    def test_decoded_css_references_are_rejected(self):
        for markup in ('<div style="background:u&#114;l(https://example.test/x)"></div>',
                       r'<style>@\69mport "https://example.test/x.css";</style>',
                       r'<style>@\000069 mport "https://example.test/x.css";</style>',
                       r'<style>a{background:\75rl(https://example.test/x)}</style>',
                       r'<div style="background:u\72 l(https://example.test/x)"></div>',
                       r'<style>a{background:url(\68 ttps://\65 xample.test/x)}</style>',
                       r'<style>@impor\t "https://example.test/x.css";</style>'):
            with self.subTest(markup=markup):
                self.reject(markup, "remote reference 'https://example.test/", kind="raw")

    def test_external_css_escapes_are_rejected(self):
        for css in (r'@\69mport "https://example.test/x.css";',
                    r'a{background:u\72l(missing.png)}'):
            with self.subTest(css=css):
                tmp, root = make_repo(["js-demos/a/style.css"], {"js-demos/a/style.css": css})
                self.addCleanup(tmp.cleanup)
                self.assertTrue(build_site.build(root, root / "_site"))
                self.assertFalse((root / "_site").exists())

    def test_decoded_allowlisted_css_references_are_accepted(self):
        for markup in ('<div style="background:u&#114;l(ok.js)"></div>',
                       r'<style>@\69mport "ok.js";</style>',
                       r'<style>a{background:u\72 l(\6f k.js)}</style>'):
            with self.subTest(markup=markup):
                self.assertEqual(self.scan(markup, kind="raw"), [])

    def test_duplicate_meta_attributes_cannot_hide_refresh(self):
        for attrs in ('http-equiv=refresh http-equiv=ignored content="0;url=https://example.test/x"',
                      'http-equiv=refresh content="0;url=https://example.test/x" content="0"',
                      'HTTP-EQUIV=refresh http-equiv=ignored CONTENT="0;url=missing.html"',
                      'http-equiv=refresh content="0;url=missing.html" CONTENT="0;url=index.html"'):
            with self.subTest(attrs=attrs):
                needle = "remote reference" if "https:" in attrs else "not on the allowlist"
                self.reject(f'<meta {attrs}>', needle, kind="raw")

    def test_string_timers_are_rejected(self):
        for timer in ("setTimeout", "setInterval"):
            for arg in ("'run()'", '"run()"', "`run()`", "source", "('run()')",
                        "/* comment */ 'run()'", "() => {}, 0), setTimeout('run()'"):
                with self.subTest(timer=timer, arg=arg):
                    self.reject(f"{timer}({arg}, 10)", "requires a literal function callback")
            self.reject(f"const timer = {timer}; timer(source, 10)", "requires a literal function callback")
            for arg in ("function() {} + code", "function() {}.toString()", "function() {} ? code : code"):
                with self.subTest(timer=timer, arg=arg):
                    self.reject(f"{timer}({arg}, 10)", "requires a literal function callback without further computation")
        self.reject("self.setTimeout('run()', 10)", "requires a literal function callback")

    def test_literal_function_timers_are_accepted(self):
        for js in ("setTimeout(() => work(), 10)", "setInterval(function tick() { work(); }, 10)",
                   "window.setTimeout(function() {}, 10)", "setTimeout(x => work(x), 10)",
                   "setTimeout /* gap */ (/* callback */ () => work(), 10)",
                   "setTimeout(function() { const s = '}'; const r = /}/; if (x) { work(); } }, 10)",
                   "setTimeout(function() { const t = `${ {a: 1}.a }`; }, 10)",
                   "setInterval((a, b) => work(a, b), 10)"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_timer_callback_bodies_are_scanned(self):
        for js, needle in (("setTimeout(() => eval(code), 10)", "forbidden dynamic code API eval"),
                           ("setTimeout(function() { eval(code); }, 10)", "forbidden dynamic code API eval"),
                           ("setTimeout(function() { fetch(variable); }, 10)", "cannot statically resolve fetch"),
                           ("setTimeout(function() { work(); ", "unterminated timer function body"),
                           ("setTimeout(function fetch() {}, 10)", "cannot statically resolve fetch"),
                           ("setTimeout(function(fetch) {}, 10)", "cannot statically resolve fetch")):
            with self.subTest(js=js):
                self.reject(js, needle)

    def test_computed_globals_are_rejected(self):
        for js in ("window['fe'+'tch'](url)", "globalThis[x](url)", "self[`fetch`](url)",
                   "window /* gap */ ['Function'](code)", "window?.[x](url)",
                   "(window)['fetch'](url)", "const g = globalThis; g[x](url)",
                   "const {location: loc} = window; loc[x](url)", "this[x](url)", "(this)[x](url)",
                   "navigator['send'+'Beacon'](url)", "document['defaultView'][x](url)",
                   "document.defaultView[x](url)"):
            with self.subTest(js=js):
                self.reject(js, "computed or aliased global access")
        for js in ("(parent)?.[x](url)", "top[x](url)", "parent[x](url)", "frames[x](url)"):
            with self.subTest(js=js):
                self.reject(js, "computed global access")

    def test_legitimate_dynamic_code_lookalikes_are_accepted(self):
        for js in ("const text = 'eval(x) Function(x) window[x] setTimeout(code)';",
                   "const text = `globalThis[x] self[x] new Function(x)`;",
                   "// eval(x) window[x]\n/* Function(x) */ const r = /setTimeout|eval/;",
                   "const evaluate = 1, Functionality = 2; obj[key] = values[index];",
                   "const top = 9; const y = top + rect.top; if (other === this) return;",
                   "window.addEventListener('click', () => work()); this.value = 1;"):
            with self.subTest(js=js):
                self.assertEqual(self.scan(js), [])

    def test_srcdoc_and_nested_unquoted_or_encoded_urls_are_rejected(self):
        for markup in ('<iframe srcdoc="&lt;img src=missing.png&gt;"></iframe>',
                       '<iframe srcdoc="&lt;img src=&amp;#104;ttps://example.test/x&gt;"></iframe>',
                       '<iframe srcdoc="<script>eval(code)</script>"></iframe>',
                       '<iframe srcdoc=""></iframe>'):
            with self.subTest(markup=markup):
                self.reject(markup, "srcdoc", kind="raw")

    def test_additional_url_attributes_are_checked(self):
        for tag, attr in (("object", "data"), ("embed", "src"), ("form", "action"),
                          ("button", "formaction"), ("body", "background"), ("blockquote", "cite"),
                          ("img", "longdesc"), ("html", "manifest"), ("object", "codebase"),
                          ("object", "classid"), ("head", "profile"), ("a", "ping"),
                          ("object", "archive"), ("img", "lowsrc"), ("img", "dynsrc"),
                          ("img", "usemap"), ("applet", "code"), ("menuitem", "icon")):
            for url in ("missing.js", "https://example.test/x", "&#104;ttps://example.test/x"):
                with self.subTest(tag=tag, attr=attr, url=url):
                    needle = "not on the allowlist" if url == "missing.js" else "remote reference"
                    self.reject(f"<{tag} {attr}={url}></{tag}>", needle, kind="raw")
        self.reject('<a ping="ok.js https://example.test/x">link</a>', "remote reference", kind="raw")
        self.reject('<object archive="ok.js missing.js"></object>', "not on the allowlist", kind="raw")
        self.reject('<img attributionsrc="ok.js https://example.test/x">', "remote reference", kind="raw")

    def test_allowlisted_additional_url_attributes_are_accepted(self):
        self.assertEqual(self.scan('<object data=ok.js></object><embed src=ok.js>'
                                   '<form action=index.html><button formaction=index.html></button></form>'
                                   '<a ping="ok.js ok.js">link</a>', kind="raw"), [])
        self.assertEqual(self.scan('<div data-label="srcdoc eval Function"></div>'
                                   '<!-- <iframe srcdoc="ignored"> -->', kind="raw"), [])

    def test_data_script_sources_are_rejected(self):
        for src in ("data:text/javascript,eval(code)", "data:text/javascript;base64,ZXZhbChjb2RlKQ==",
                    "&#100;ata:text/javascript,eval(code)", "blob:local-id"):
            with self.subTest(src=src):
                self.reject(f'<script src="{src}"></script>', "inline or opaque resource URLs", kind="raw")

    def test_embedded_document_data_urls_are_rejected(self):
        for markup in ('<iframe src="data:text/html,&lt;img src=missing.png&gt;"></iframe>',
                       '<object data="data:text/html,&lt;script&gt;eval(code)&lt;/script&gt;"></object>',
                       '<embed src="data:text/html,&lt;img src=missing.png&gt;">'):
            with self.subTest(markup=markup):
                self.reject(markup, "inline or opaque resource URLs", kind="raw")

    def test_every_js_line_terminator_ends_a_line_comment(self):
        for end in ("\r", "\n", "\r\n", "\u2028", "\u2029"):
            with self.subTest(end=repr(end)):
                with self.assertRaisesRegex(ValueError, "cannot statically resolve fetch"):
                    list(build_site.js_refs(f"// harmless{end}fetch(variable)"))
                self.assertEqual(list(build_site.js_refs(f"// eval(code){end}const a = 1;")), [])

    def test_html_comment_markers_in_scripts_are_rejected(self):
        for js in ('<!-- `\nfetch(variable); // `',
                   'const a = 1;\n--> `\nfetch(variable); // `'):
            with self.subTest(js=js):
                self.reject(js, "HTML comment markers")
                with self.assertRaisesRegex(ValueError, "HTML comment markers"):
                    list(build_site.js_refs(js))  # external classic scripts have the same JS comments
        self.assertEqual(list(build_site.js_refs("const s = '<!-- -->'; const r = /<!--/;")), [])
        self.reject('<script type="application/json"><!-- <script>\n//</script>'
                    '\n</script>', "HTML comment markers", kind="raw")

    def test_htmlparser_double_escape_is_rejected(self):
        # HTMLParser exits script data at the first end tag. Browsers stay in the
        # double-escaped script until that tag, then execute the following fetch.
        markup = '<script><!-- <script>\n//</script>\nfetch(variable); //\n</script>'
        self.reject(markup, "HTML comment markers", kind="raw")

    def test_rejections_preserve_existing_output(self):
        tmp, root = make_repo(["js-demos/a/index.html"],
                              {"js-demos/a/index.html": PAGE.format(t="A", js="eval(code)")})
        self.addCleanup(tmp.cleanup)
        out = root / "_site"
        out.mkdir()
        (out / "keep.txt").write_text("previous build", encoding="utf-8")
        self.assertTrue(build_site.build(root, out))
        self.assertEqual([p.name for p in out.iterdir()], ["keep.txt"])
        self.assertEqual((out / "keep.txt").read_text(encoding="utf-8"), "previous build")


    def test_landing_page_allows_only_repository_links(self):
        url, marker = build_site.REPO_URL, build_site.REPO_MARKER
        ok = f'<a class="btn" href="{marker}">s</a><a href="{marker}">t</a><a href="a/index.html">a</a>'
        self.assertEqual(build_site.check_index(ok, {"js-demos/a/index.html"}), [])
        self.assertEqual(build_site.finish_index(ok).count(f'href="{url}"'), 2)
        for bad in (f'<a href="{url}">direct URL gets no exemption</a>',
                    f'<a href="{url}/../../other">s</a>',
                    f'<link rel="stylesheet" href="https&#58;//github.com/Chris0Jeky/SwarmingLilMen">',
                    f'<base href="https&#x3a;//github.com/Chris0Jeky/SwarmingLilMen">',
                    f'<link rel="stylesheet" title="<a " href="{marker}">',
                    f'<image title="<a " xlink:href="{marker}"/>',
                    f'<script src="{marker}"></script>',
                    '<link rel="stylesheet" href="&#35;source-repository">',
                    '<a href="&#35;source-repository">x</a><script>const s = '
                    '\'<link rel="stylesheet" href="#source-repository">\';</script>',
                    '<a href="&#35;source-repository">x</a><!-- href="#source-repository" -->',
                    f"<noscript><a title='</noscript><link rel=\"stylesheet\"' href=\"{marker}\">",
                    f'<!--><link rel="stylesheet" title="--><a " href="{marker}">',
                    f'<![CDATA[><link rel="stylesheet" title="]]><a " href="{marker}">',
                    f'<a href="&#35;source-repository">x</a><a x=="><link rel="stylesheet" href="{marker}">',
                    f'<a href="&#35;source-repository">s</a><a title="x href="{marker}">',
                    '<xmp></xmp>', '<iframe></iframe>', '<?pi x?>',
                    f'<a href="{marker}/x">path under marker</a>',
                    f"<a href='{marker}'>single quotes are not filled in</a>",
                    f'<a title=\'href="{marker}"\' href="b">marker text in another attribute</a>',
                    '<script src="https://cdn.example/x.js"></script>',
                    '<link rel="stylesheet" href="//fonts.example/css">',
                    '<a href="b/index.html">unpublished</a>',
                    '<script>fetch(url)</script>'):
            with self.subTest(bad=bad):
                self.assertTrue(build_site.check_index(bad, {"js-demos/a/index.html"}))

    def test_landing_page_output_paths_cannot_be_allowlisted(self):
        for rel in ("js-demos/index.html", "js-demos/favicon.svg"):
            with self.subTest(rel=rel):
                tmp, root = make_repo([rel], {rel: "<!doctype html><title>x</title>"})
                self.addCleanup(tmp.cleanup)
                errors = build_site.build(root, root / "_site")
                self.assertTrue(any("reserved" in e for e in errors), errors)

    def test_landing_page_failure_preserves_existing_output(self):
        tmp, root = make_repo(["js-demos/a/index.html"], {"js-demos/a/index.html": PAGE.format(t="A", js="1")})
        self.addCleanup(tmp.cleanup)
        out = root / "_site"
        out.mkdir()
        (out / "keep.txt").write_text("previous build", encoding="utf-8")
        real = build_site.check_index
        build_site.check_index = lambda page, allowed: ["planted landing-page failure"]
        try:
            self.assertEqual(build_site.build(root, out), ["planted landing-page failure"])
        finally:
            build_site.check_index = real
        self.assertEqual([p.name for p in out.iterdir()], ["keep.txt"])

    def test_every_published_demo_has_a_landing_card(self):
        listed = build_site.read_allowlist(REPO)
        demos = [rel for rel in listed if rel.count("/") == 2 and rel.endswith("/index.html")]
        page, errors = build_site.render_index([(rel, rel) for rel in demos])
        self.assertEqual(errors, [])
        self.assertNotIn("More demos", page)
        for rel in demos:
            self.assertIn(f'href="{rel[len(build_site.PREFIX):]}"', page)
        self.assertIn(build_site.NUMBER_WORDS[len(demos)] + " interactive simulations", page)

    def test_the_three_doors_open_published_pages(self):
        page, errors = build_site.render_index([(rel, rel) for rel in build_site.read_allowlist(REPO)])
        self.assertEqual(errors, [])
        doors = page.split('<div class="doors">')[1].split("</div>")[0]
        self.assertEqual(re.findall(r'<a href="([^"]+)"><img src="([^"]+)".*?<strong>([^<]+)</strong> [^<]+[.]</span>', doors), [
            ("snowflake/index.html", "doors/snowflake.webp", "Snowflake"),
            ("bait-ball/index.html", "doors/bait-ball.webp", "Bait ball"),
            ("rose-window/index.html", "doors/rose-window.webp", "Rose window")])  # the page says "one of these three"
        for name in ("snowflake", "bait-ball", "rose-window"):  # whole WebP pictures of the size the page names
            data = (build_site.SITE / "doors" / f"{name}.webp").read_bytes()
            self.assertEqual((data[:4], data[8:16], int.from_bytes(data[4:8], "little") + 8), (b"RIFF", b"WEBPVP8 ", len(data)))
            self.assertEqual((int.from_bytes(data[26:28], "little"), int.from_bytes(data[28:30], "little")), (760, 658))
        page, errors = build_site.render_index([("js-demos/bait-ball/index.html", "Bait ball")])
        self.assertEqual(errors, [])
        self.assertEqual(page.split('<div class="doors">')[1].split("</div>")[0].count("<a href="), 1)
        real = build_site.SITE_ASSETS
        build_site.SITE_ASSETS = tuple(name for name in real if name != "doors/bait-ball.webp")
        try:
            _, errors = build_site.render_index([("js-demos/bait-ball/index.html", "Bait ball")])
        finally:
            build_site.SITE_ASSETS = real
        self.assertEqual(errors, ["demos.json: no picture 'doors/bait-ball.webp' for the door to js-demos/bait-ball/index.html"])

    def test_the_wall_opens_the_other_worlds(self):
        listed = [(rel, rel) for rel in build_site.read_allowlist(REPO)]
        page, errors = build_site.render_index(listed)
        self.assertEqual(errors, [])
        wall = page.split('<div class="doors tiles">')[1].split("</div>")[0]
        tiles = re.findall(r'<a href="([a-z-]+)/index.html"><img src="doors/([a-z-]+)[.]webp" width="760" height="658" alt="" loading="lazy"><span><strong>([^<]+)</strong> [^<]+[.]</span>', wall)
        self.assertEqual(len(tiles), wall.count("<a "))
        self.assertTrue(all(page_name == picture for page_name, picture, _ in tiles))
        # Every published page is a door, a tile or one of the three workbenches, and only once.
        doors = re.findall(r'<a href="([a-z-]+)/', page.split('<div class="doors">')[1].split("</div>")[0])
        labs = ["avalanche-lab", "firefly-synchrony", "turing-morphogenesis"]
        pages = [rel.split("/")[1] for rel, _ in listed if rel.endswith("/index.html")]
        self.assertEqual(sorted(doors + [t[0] for t in tiles] + labs), sorted(pages))
        for name, _, title in tiles:  # whole WebP pictures of the size the page names, and the name its own page has
            data = (build_site.SITE / "doors" / f"{name}.webp").read_bytes()
            self.assertEqual((data[:4], data[8:16], int.from_bytes(data[4:8], "little") + 8), (b"RIFF", b"WEBPVP8 ", len(data)))
            self.assertEqual((int.from_bytes(data[26:28], "little"), int.from_bytes(data[28:30], "little")), (760, 658))
            self.assertIn(f"<title>{title}", (REPO / "js-demos" / name / "index.html").read_text(encoding="utf-8"))
        self.assertIn('href="#worlds"', page)
        self.assertIn('id="worlds"', page)
        page, errors = build_site.render_index([("js-demos/bait-ball/index.html", "Bait ball")])  # no other world is published: no empty wall
        self.assertEqual(errors, [])
        self.assertNotIn('class="wall', page)
        self.assertNotIn("<!--WALL-->", page)
        self.assertNotIn('href="#worlds"', page)

    def test_a_link_to_any_page_shows_its_picture_and_words(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        out = Path(tmp.name) / "_site"
        self.assertEqual(build_site.build(REPO, out), [])
        names = [rel.split("/")[1] for rel in build_site.read_allowlist(REPO) if rel.endswith("/index.html")]
        for name in ["home"] + names:
            page = (out / ("" if name == "home" else name) / "index.html").read_text(encoding="utf-8")
            tags = dict(re.findall(r'<meta (?:property|name)="((?:og|twitter):[a-z:_]+)" content="([^"]+)">', page))
            self.assertEqual(tags["og:image"], f"{build_site.SITE_URL}share/{name}.jpg")
            self.assertTrue(re.search(r"<title>([^<]+)</title>", page)[1].startswith(tags["og:title"]), name)
            self.assertIn(f'<meta name="description" content="{tags["og:description"]}"', page.replace("'", "&#x27;"))
            self.assertNotIn("og:url", tags)  # it would replace a link whose snowflake is after the #
            picture = (out / "share" / f"{name}.jpg").read_bytes()
            at = re.search(rb"\xff[\xc0\xc2]\x00\x11\x08(....)", picture, re.S)  # start of frame: height, then width
            self.assertEqual((int.from_bytes(at[1][:2], "big"), int.from_bytes(at[1][2:], "big")), (630, 1200), name)
            self.assertLess(len(picture), 300_000, name)  # some messengers drop a heavier one
            if name != "home":  # apart from the tags, the published page is the page in the repository
                source, page = (REPO / "js-demos" / name / "index.html").read_bytes(), (out / name / "index.html").read_bytes()
                self.assertEqual(re.sub(rb'\n<meta property="og:type".*?summary_large_image">', b"", page, flags=re.S), source)

    def test_every_card_drawing_ships_and_is_started(self):
        script = (build_site.SITE / "field.js").read_text(encoding="utf-8")
        for section in json.loads((build_site.SITE / "demos.json").read_text(encoding="utf-8"))["sections"]:
            for demo in section["demos"]:
                file = build_site.DRAWINGS[demo["sim"]]
                self.assertIn(file, build_site.SITE_ASSETS)
                self.assertIn(f'import {{{demo["sim"]}}} from "./{file}"', script)

    def test_a_card_without_a_drawing_is_refused(self):
        real = build_site.SITE_ASSETS
        build_site.SITE_ASSETS = tuple(n for n in real if n != "kit/ants.js")
        try:
            listed = build_site.read_allowlist(REPO)
            page, errors = build_site.render_index([(rel, rel) for rel in listed if rel.endswith("/index.html")])
        finally:
            build_site.SITE_ASSETS = real
        self.assertTrue(any("no drawing 'ants'" in e for e in errors), errors)

    def site_copy(self):
        """A throwaway copy of site/ that the builder uses until the test ends."""
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        site = Path(tmp.name) / "site"
        shutil.copytree(build_site.SITE, site)
        self.addCleanup(setattr, build_site, "SITE", build_site.SITE)
        build_site.SITE = site
        return site

    def test_an_unknown_palette_or_drawing_is_refused(self):
        site = self.site_copy()
        good = (site / "demos.json").read_text(encoding="utf-8")
        links = [(rel, rel) for rel in build_site.read_allowlist(REPO) if rel.endswith("/index.html")]
        for old, new, why in (('"look": "earth"', '"look": "erth"', "no palette 'erth'"),
                              ('"sim": "ants"', '"sim": "horizon"', "no drawing 'horizon'")):
            self.assertIn(old, good)
            (site / "demos.json").write_text(good.replace(old, new), encoding="utf-8")
            errors = build_site.render_index(links)[1]
            self.assertTrue(any(why in e for e in errors), errors)

    def test_the_palettes_and_drawings_listed_here_exist_on_the_page(self):
        css = (build_site.SITE / "field.css").read_text(encoding="utf-8")
        script = (build_site.SITE / "field.js").read_text(encoding="utf-8")
        started = re.search(r"const draw = \{(.*)\};", script).group(1)
        for look in build_site.LOOKS:
            self.assertIn(f".{look} {{ color-scheme", css)
            self.assertRegex(re.search(r"const back = \{(.*)\};", script).group(1), rf"(^|, ){look}: canvas")
        for sim in build_site.DRAWINGS:
            self.assertRegex(started, rf"(^|, ){sim}\b")

    def test_a_missing_font_stops_the_build_before_the_old_output_is_touched(self):
        site = self.site_copy()
        (site / "kit" / "sofia-sans.woff2").unlink()
        out = site.parent / "_site"
        out.mkdir()
        (out / "kept.txt").write_text("old build", encoding="utf-8")
        errors = build_site.build(REPO, out)
        self.assertTrue(any("sofia-sans.woff2 is missing" in e for e in errors), errors)
        self.assertEqual((out / "kept.txt").read_text(encoding="utf-8"), "old build")

    def test_landing_page_script_gets_the_same_scan_as_a_demo(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        site = Path(tmp.name) / "site"
        shutil.copytree(build_site.SITE, site)
        with (site / "kit" / "ants.js").open("a", encoding="utf-8") as f:
            f.write('\nfetch("https://example.com/x");\n')
        real = build_site.SITE
        build_site.SITE = site
        try:
            errors = build_site.check_index("<!doctype html><title>x</title>", set())
        finally:
            build_site.SITE = real
        self.assertTrue(any("ants.js" in e for e in errors), errors)

if __name__ == "__main__":
    unittest.main()
