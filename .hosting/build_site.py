"""Build _site/ from .hosting/publish-allowlist.txt (stdlib only).

    py -3 .hosting/build_site.py [--out _site]

Fails (exit 1, nothing written) if an allowlisted file is missing or disallowed, or if a listed page
references a local file that is not on the allowlist, or a remote one (demos must work offline).
The landing page is rendered from site/index.template.html and site/demos.json and passes the same
scan with no remote exemption; repository links are written as an inert marker and filled in after it.
"""
import argparse
import html
import json
import posixpath
import re
import shutil
import sys
from html.parser import HTMLParser
from pathlib import Path

ALLOWLIST = ".hosting/publish-allowlist.txt"
PREFIX = "js-demos/"  # published layout drops this prefix: js-demos/x/index.html -> _site/x/index.html
EXTS = {".html", ".css", ".js", ".mjs", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico", ".woff2"}
BAD_SEGMENTS = {"tests", "docs", "node_modules"}
SCANNED = {".html", ".css", ".js", ".mjs", ".svg"}
INERT = ("data:", "blob:", "mailto:", "javascript:", "about:")
URL_ATTRS = {"src", "href", "poster", "data-src", "data-href", "data-poster", "data", "action", "formaction",
             "background", "cite", "longdesc", "usemap", "profile", "manifest", "codebase", "classid", "code",
             "lowsrc", "dynsrc", "icon"}
REFS = [re.compile(p, re.I | re.M) for p in (
    r"""\b(?:src|href|poster)\s*=\s*["']([^"']+)["']""",
    r"""\burl\(\s*["']?([^)"']+?)["']?\s*\)""",
    r"""@import\s+["']([^"']+)["']""",
    r"""\bnew\s+(?:Shared)?Worker\(\s*["']([^"']+)["']""",
    r"""\bimportScripts\(\s*["']([^"']+)["']""",
)]
JS_IDENT = re.compile(r"(?:[^\W\d]|\$)(?:\w|\$)*")
# Consume only a numeric token: swallowing arbitrary words/dots hides member access such as
# 0..constructor.constructor(...). Numeric separators, radix prefixes and exponents stay inert.
JS_NUMBER = re.compile(r"(?:0[xX][0-9a-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?|"
                       r"\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?[\d_]+)?n?)")
# Identifiers that take one literal URL argument (checked against the allowlist) and the APIs that are never allowed.
JS_CALLS = {"fetch", "import", "importScripts", "Worker", "SharedWorker", "register"}
JS_DENIED = {"WebSocket", "WebSocketStream", "WebTransport", "EventSource", "sendBeacon", "XMLHttpRequest"}
JS_CODE = {"eval", "Function"}
JS_TIMERS = {"setTimeout", "setInterval"}
# Reject computed access AND aliases of globals; a direct dotted access is still lexed normally.
JS_GLOBALS = {"window", "globalThis", "self", "navigator", "document", "defaultView"}
# Visible reflection can acquire code through unknown keys without a constructor token.
# Reserve the globals even when shadowed, and these property names on every receiver;
# ordinary bare data locals and inert strings with the same names remain supported.
JS_REFLECTION_GLOBALS = {"Reflect", "Proxy"}
JS_REFLECTION_PROPERTIES = {"prototype", "__proto__", "getPrototypeOf", "setPrototypeOf",
                            "getOwnPropertyDescriptor", "getOwnPropertyDescriptors",
                            "getOwnPropertyNames", "getOwnPropertySymbols", "defineProperty", "defineProperties",
                            "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__", "toPrimitive"}
JS_UNSAFE_PROPERTIES = (JS_CALLS | JS_DENIED | JS_CODE | JS_TIMERS | JS_GLOBALS |
                        JS_REFLECTION_GLOBALS | JS_REFLECTION_PROPERTIES | {"constructor", "serviceWorker"})
# These names also occur as ordinary coordinates, instance identity, etc.
# Computed lookup is rejected; bare `this` is further restricted below.
JS_COMPUTED_GLOBALS = {"this", "top", "parent", "frames"}
JS_LINE_END = re.compile(r"[\r\n\u2028\u2029]")
JS_PARAMS = r"\(\s*(?:[\w$]+\s*(?:,\s*[\w$]+\s*)*)?\)"
JS_ARROW = re.compile(r"(?:async\s+)?(?:[\w$]+|" + JS_PARAMS + r")\s*=>")
JS_FUNCTION = re.compile(r"function\b\s*(?:[\w$]+\s*)?" + JS_PARAMS + r"\s*\{")
# After one of these a `/` starts a regular expression; after any other identifier, number, `)` or `]` it divides.
JS_REGEX_AFTER = {"return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do",
                  "else", "yield", "await", "default"}
# A `/` after `}` or `)` may divide or start a regex; if the regex reading would swallow any of these, reject.
JS_SLASH_RISK = re.compile(r"""["'`]|\b(?:""" + "|".join(sorted(
    JS_UNSAFE_PROPERTIES | JS_COMPUTED_GLOBALS | {"export"})) + r")\b")
JS_EXPORT = re.compile(r"""\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[^}'"`/]*\})""")
JS_EXPORT_FROM = re.compile(r"""\s*from\s*(?:"([^"\\\r\n]*)"|'([^'\\\r\n]*)')""")
JS_SCRIPT_TYPES = ("javascript", "ecmascript", "jscript", "livescript")
JS_LITERAL = re.compile(r"""\s*(?:"([^"\\\r\n]*)"|'([^'\\\r\n]*)'|`([^`\\\r\n]*)`)\s*(?=[,)])""")
JS_PROPERTY = re.compile(r"""(?:"([^"\\\r\n]*)"|'([^'\\\r\n]*)')""")
JS_IMPORT = re.compile(r"""[ \t]+(?:[^;\r\n]*?\bfrom[ \t]+)?(?:"([^"\\\r\n]*)"|'([^'\\\r\n]*)')[ \t]*(?=;|\r?$)""", re.M)


class AttributeRefs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.scripts = []
        self.styles = []
        self.in_style = False
        self.block = None  # raw text of ANY <script>; HTML escape states also apply to data blocks
        self.executable = False

    def handle_starttag(self, tag, attrs):
        if tag == "style":
            self.in_style = True
            self.styles.append("")
        if tag == "script":
            # Browsers read the first duplicate attribute; being unsure which one wins, any executable one counts.
            types = [value for name, value in attrs if name == "type"] or [None]
            self.executable = any([script_is_executable(value) for value in types])
            self.block = []
        for name, value in attrs:
            name = name.rsplit(":", 1)[-1]
            if name == "srcdoc":
                raise ValueError("srcdoc embedded HTML is not supported")
            if not value:
                continue
            if name in URL_ATTRS:
                if ((tag == "script" and name in {"src", "href"}) or
                    (tag in {"iframe", "object", "embed"} and name in {"src", "data"})):
                    if value.strip().lower().startswith(INERT):
                        raise ValueError(f"<{tag} {name}> inline or opaque resource URLs are not supported")
                self.refs.append(value)
                if value.lstrip().lower().startswith("javascript:"):
                    self.scripts.append(value.split(":", 1)[1])
            elif name in {"ping", "archive", "attributionsrc"}:
                self.refs.extend(value.split())
            elif name in {"srcset", "imagesrcset"}:
                while value.strip(" \t\r\n\f,"):
                    parts = value.lstrip(" \t\r\n\f,").split(None, 1)
                    url = parts[0]
                    rest = parts[1] if len(parts) == 2 else ""
                    self.refs.append(url.rstrip(","))
                    # Commas inside a URL (notably data:) are not candidate separators.
                    value = rest if url.endswith(",") else rest.partition(",")[2]
            elif name.startswith("on"):
                self.scripts.append(value)
            elif name == "style":
                self.styles.append(value)  # HTMLParser has already decoded character references.
        # Browsers keep the first occurrence, including an empty/valueless attribute.
        first_attrs = {}
        for name, value in attrs:
            first_attrs.setdefault(name, value)
        if tag == "meta" and (first_attrs.get("http-equiv") or "").lower() == "refresh":
            content = first_attrs.get("content") or ""
            refresh = re.split(r"[;,]\s*(?:url\s*=\s*)?", content, maxsplit=1, flags=re.I)
            if len(refresh) == 2:
                self.refs.append(refresh[1].strip().strip("\"'"))

    def handle_endtag(self, tag):
        if tag == "style":
            self.in_style = False
        if tag == "script" and self.block is not None:
            body = "".join(self.block)
            # HTMLParser lacks the browser's escaped/double-escaped script states.
            # Reject even markers inside JS strings or non-JS blocks: HTML sees them too.
            if "<!--" in body or "-->" in body:
                raise ValueError("HTML comment markers in script data are not supported")
            if self.executable:
                self.scripts.append(body)  # the parser may deliver one script in several chunks
            self.block = None

    def handle_data(self, data):
        if self.block is not None:
            self.block.append(data)
        elif self.in_style:
            self.styles[-1] += data

    def close(self):
        super().close()
        self.handle_endtag("script")  # a script left open at end of input is still code


def script_is_executable(type_attr):
    """False only for a <script type> that is certainly a data block; anything unsure is scanned as code."""
    kind = (type_attr or "").strip().lower()
    if kind in {"importmap", "speculationrules"}:
        raise ValueError(f"<script type={kind}> is not supported: it can make the browser load other resources")
    return kind in {"", "module"} or any(word in kind for word in JS_SCRIPT_TYPES)


def _quoted(text, i):
    """Index after the string literal opening at text[i]; an unescaped newline or end of input is an error."""
    quote, i = text[i], i + 1
    while i < len(text) and text[i] != quote:
        if text[i] in "\r\n":
            break
        i += 2 if text[i] == "\\" else 1
    if i >= len(text) or text[i] != quote:
        raise ValueError("cannot analyse script: unterminated string literal")
    return i + 1


def _template_text(text, i):
    """Index after the closing backtick, or after `${`, plus whether an expression follows. Text is inert."""
    while i < len(text):
        if text[i] == "`":
            return i + 1, False
        if text.startswith("${", i):
            return i + 2, True
        i += 2 if text[i] == "\\" else 1
    raise ValueError("cannot analyse script: unterminated template literal")


def _regex(text, i):
    """Index after the regular-expression literal opening at text[i] (flags are left to the identifier scan)."""
    i, in_class = i + 1, False
    while i < len(text) and text[i] not in "\r\n\u2028\u2029" and (in_class or text[i] != "/"):
        in_class = (text[i] == "[") or (in_class and text[i] != "]")
        i += 2 if text[i] == "\\" else 1
    if i >= len(text) or text[i] != "/":
        raise ValueError("cannot analyse script: unterminated regular expression literal")
    return i + 1


def _literal_ref(text, construct, start, end):
    """The single literal URL argument of a fetch/import/Worker/... token, or None for import.meta."""
    tail = text[end:]
    if construct == "import" and re.match(r"\s*\.", tail):
        return None  # import.meta is not a request.
    call = re.match(r"\s*\(", tail)
    literal = (JS_LITERAL.match(text, end + call.end()) if call else
               JS_IMPORT.match(text, end) if construct == "import" else None)
    hint = "; multi-line imports are unsupported" if construct == "import" else ""
    ref = next(g for g in literal.groups() if g is not None) if literal else None
    multi = construct == "importScripts" and literal and text[literal.end()] != ")"  # takes any number of URLs
    if ref is None or multi or "${" in ref or (construct == "import" and "\n" in text[start:literal.end()]):
        raise ValueError(f"cannot statically resolve {construct} reference: use a single literal URL{hint}")
    return ref


def _slash(text, i):
    """Index after a `/` that follows `)` or `}` and so may divide or open a regex. Treated as division;
    rejected if the regex reading would swallow a quote or a checked name, since the two readings differ."""
    try:
        end = _regex(text, i)
    except ValueError:
        return i + 1
    if JS_SLASH_RISK.search(text, i, end):
        raise ValueError("cannot analyse script: a `/` after `)` or `}` may be division or a regular expression")
    return i + 1


def _skip_js_trivia(text, i):
    """Skip only whitespace and JS comments, preserving all four JS line terminators."""
    while i < len(text):
        if text[i].isspace():
            i += 1
        elif text.startswith("//", i):
            end = JS_LINE_END.search(text, i)
            i = end.start() if end else len(text)
        elif text.startswith("/*", i):
            end = text.find("*/", i + 2)
            if end < 0:
                raise ValueError("cannot analyse script: unterminated comment")
            i = end + 2
        else:
            break
    return i


def _reject_js_indirection(tokens):
    """Bounded lexical facts, not JavaScript evaluation or scope/type inference.

    Names are conservative across an artifact's executable units: any visible function/unsafe-key assignment
    taints straightforward aliases, including earlier uses and later reassignments. Ordinary
    unresolved data indices remain supported; arbitrary returned values/prototypes are not proved.
    """
    # Keep trivia line boundaries separately: ASI can end a bare alias, but a newline before
    # a call, index, member, tagged template or binary operator continues its expression.
    code, line_before = [], set()
    for token in tokens:
        if token[0] == "line":
            line_before.add(len(code))
        else:
            code.append(token)
    tokens = code
    values = [value for _, value in tokens]
    pairs, stack = {}, []
    for i, (kind, value) in enumerate(tokens):
        if kind == "boundary":
            stack.clear()  # separate scripts/handlers cannot complete each other's delimiters
            continue
        if kind not in {"punct", "lookup"}:
            continue
        if value in "([{":
            stack.append(i)
        elif value in ")]}":
            if stack and values[stack[-1]] == {")": "(", "]": "[", "}": "{"}[value]:
                start = stack.pop()
                pairs[start] = i

    functions, unsafe_keys, aliases = set(), set(), {}
    terminal = {";", ",", ")", "]", "}"}

    def at(i):
        return values[i] if i < len(tokens) else ";"

    def ends_value(i):
        if i >= len(tokens):
            return True
        kind, value = tokens[i]
        if kind == "boundary":
            return True
        if kind == "punct" and value in terminal:
            return True
        if i not in line_before:
            return False
        # Unary !/~ and private-brand checks can begin a new expression statement. !=/!==
        # continue the prior expression. A leading-dot number is tokenized as '.' plus a number;
        # it starts a statement here, whereas an ordinary '.name' remains member continuation.
        unary = value in {"~", "#"} or value == "!" and at(i + 1) != "="
        leading_number = value == "." and i + 1 < len(tokens) and tokens[i + 1][0] == "number"
        return (kind == "id" and value not in {"in", "instanceof"} or
                kind in {"number", "string"} or
                kind == "punct" and (value in {"{", "++", "--"} or unary or leading_number))

    def arrow(start):
        if start >= len(tokens):
            return False
        end = start if tokens[start][0] == "id" else pairs.get(start) if tokens[start] == ("punct", "(") else None
        return end is not None and values[end + 1:end + 3] == ["=", ">"]

    def binding(start):
        parenthesized = start < len(tokens) and tokens[start] == ("punct", "(")
        while start < len(tokens) and tokens[start] == ("punct", "("):
            if arrow(start):
                return "function", None
            start += 1
        # `async` is also a legal ordinary binding name. Only consume the keyword form.
        if (start + 1 < len(tokens) and tokens[start] == ("id", "async") and
                (tokens[start + 1] == ("id", "function") or arrow(start + 1))):
            start += 1
        if start >= len(tokens):
            return None, None
        kind, value = tokens[start]
        if kind == "id" and value in {"function", "class"} or arrow(start):
            return "function", None
        if kind == "id" and (ends_value(start + 1) or values[start + 1:start + 4] == [".", "bind", "("]):
            return "alias", value
        if kind == "opaque" and value == "template":
            return "key", None
        if kind in {"string", "template"}:
            end = start + 1
            while at(end) == "+" and end + 1 < len(tokens) and tokens[end + 1][0] in {"string", "template"}:
                value += tokens[end + 1][1]
                end += 2
            # Escapes, coercion and nonliteral suffixes are deliberately not evaluated.
            return "key", None if parenthesized or "\\" in value or not ends_value(end) else value
        if value == "[" and pairs.get(start) == start + 2 and tokens[start + 1][0] in {"string", "template"}:
            value = tokens[start + 1][1]  # a one-string array also coerces to a property key
            return "key", None if "\\" in value else value
        return None, None

    for i, (kind, name) in enumerate(tokens):
        if kind == "id" and name in {"function", "class"}:
            following = i + 2 if at(i + 1) == "*" else i + 1
            if following < len(tokens) and tokens[following][0] == "id":
                functions.add(values[following])
        if kind != "id" or i and values[i - 1] == ".":
            continue
        rhs = i + 2 if at(i + 1) == "=" and at(i + 2) not in {"=", ">"} else None
        compound = at(i + 1) == "+" and at(i + 2) == "="
        if compound:
            rhs = i + 3
        if at(i + 1) in {"|", "&", "?"} and at(i + 2) == at(i + 1) and at(i + 3) == "=":
            rhs = i + 4  # ||=, &&= and ??= may install the RHS; taint is deliberately monotone
        if rhs is None:
            continue
        category, value = binding(rhs)
        if category == "function":
            functions.add(name)
        elif category == "alias":
            aliases.setdefault(value, set()).add(name)
        elif category == "key" and (compound or value is None or value in JS_UNSAFE_PROPERTIES):
            unsafe_keys.add(name)

    for tainted in (functions, unsafe_keys):
        pending = list(tainted)
        while pending:
            for alias in aliases.get(pending.pop(), ()):
                if alias not in tainted:
                    tainted.add(alias)
                    pending.append(alias)

    # Prefix counts keep nested computed lookups linear rather than rescanning each key's span.
    unsafe_counts = [0]
    for i, (kind, value) in enumerate(tokens):
        unsafe_counts.append(unsafe_counts[-1] + (kind == "id" and value in unsafe_keys and
                             not (i and values[i - 1] == ".")))
    for i, (kind, value) in enumerate(tokens):
        previous = at(i - 1) if i else ";"
        if (kind in {"id", "string"} and previous in {"{", ","} and at(i + 1) in {":", "=", ",", "}"} and
                (value in JS_UNSAFE_PROPERTIES or kind == "string" and "\\" in value)):
            raise ValueError("unsupported dynamic property binding: " + value)
        if kind not in {"punct", "lookup"} or value != "[":
            continue
        end = pairs.get(i)
        if end is None:
            raise ValueError("cannot analyse computed property: unclosed bracket")
        literal = (end == i + 2 and (tokens[i + 1][0] == "number" or
                   tokens[i + 1][0] in {"string", "template"} and "\\" not in values[i + 1] and
                   values[i + 1] not in JS_UNSAFE_PROPERTIES))
        if previous in {"{", ","} and at(end + 1) == ":" and not literal:
            raise ValueError("computed object property binding is not supported")
        if kind == "lookup":
            receiver = i - 3 if values[max(0, i - 2):i] == ["?", "."] else i - 1
            if (not literal and receiver >= 0 and tokens[receiver][0] == "id" and values[receiver] in functions and
                    not (receiver and values[receiver - 1] == ".")):
                raise ValueError("computed property access on a function binding is not supported: " + values[receiver])
            if unsafe_counts[end] != unsafe_counts[i + 1]:
                name = next(values[j] for j in range(i + 1, end) if unsafe_counts[j + 1] != unsafe_counts[j])
                raise ValueError("computed property key alias cannot be resolved safely: " + name)


def js_refs(text, *, function_body=False, _tokens=None):
    """Yield the single literal URL of each fetch/import/Worker/... in code; raise ValueError for anything
    that cannot be resolved statically. Comments, strings, regex literals and template text are inert;
    `${...}` parts of a template are code. A heuristic lexer, not a parser: when unsure it must reject."""
    i, n, regex_ok, after_dot, templates = 0, len(text), True, False, []  # templates: open `{` count per `${`
    either = False  # the previous token was `)` or `}`: a following `/` is ambiguous
    braces = 0  # when recursively scanning a timer's function body, find its closing brace
    tokens = [] if _tokens is None else _tokens
    while i < n:
        trivia_start = i
        i = _skip_js_trivia(text, i)
        if JS_LINE_END.search(text, trivia_start, i):
            tokens.append(("line", ""))
        if i == n:
            break
        c = text[i]
        if text.startswith(("<!--", "-->"), i):
            raise ValueError("HTML comment markers in JavaScript are not supported")
        if function_body and not templates:
            if c == "}":
                if braces == 0:
                    tokens.append(("punct", "}"))
                    return i + 1
                braces -= 1
            elif c == "{":
                braces += 1
        dotted, after_dot = after_dot, c == "."
        ambiguous, either = either, either if c in "?." else c in ")}"
        if c == "/" and (regex_ok or ambiguous):
            tokens.append(("opaque", "regex") if not ambiguous else ("punct", "/"))
            i, regex_ok = (_slash(text, i), True) if ambiguous else (_regex(text, i), False)
        elif c in "\"'":
            end = _quoted(text, i)
            tokens.append(("string", text[i + 1:end - 1]))
            i, regex_ok = end, False
        elif c == "`" or (c == "}" and templates and templates[-1] == 0):
            if c == "}":
                tokens.append(("punct", ")"))
                templates.pop()
            start = i
            i, expression = _template_text(text, i + 1)
            if c == "`":
                tokens.append(("opaque", "template") if expression else ("template", text[start + 1:i - 1]))
            if expression:
                templates.append(0)
                tokens.append(("punct", "("))
            regex_ok = expression
        elif c in "{}" and templates:
            tokens.append(("punct", c))
            templates[-1] += 1 if c == "{" else -1
            i, regex_ok = i + 1, True
        elif c.isdigit():
            end = JS_NUMBER.match(text, i).end()
            tokens.append(("number", text[i:end]))
            i, regex_ok = end, False
        elif c == "\\":
            raise ValueError("cannot analyse script: unicode escape in an identifier")
        elif c == "[" and (not regex_ok or dotted):
            key = _skip_js_trivia(text, i + 1)
            # Dynamic array indices are used by the demos. Quoted keys must be
            # single, unescaped safe literals; call/function results are opaque.
            literal = JS_PROPERTY.match(text, key)
            safe_literal = (literal and text.startswith("]", _skip_js_trivia(text, literal.end())) and
                            next(g for g in literal.groups() if g is not None) not in JS_UNSAFE_PROPERTIES)
            if ambiguous or (key < n and text[key] in "\"'`" and not safe_literal):
                raise ValueError("computed string or function property access is not supported")
            tokens.append(("lookup", "["))
            i, regex_ok = i + 1, True
        elif word := JS_IDENT.match(text, i):
            name, start, i = word.group(), word.start(), word.end()
            tokens.append(("id", name))
            regex_ok = name in JS_REGEX_AFTER and not dotted
            if name in JS_DENIED:
                raise ValueError(f"forbidden network API {name}: demos must work offline")
            if name in JS_CODE:
                raise ValueError(f"forbidden dynamic code API {name}")
            if name in JS_REFLECTION_GLOBALS or dotted and name in JS_REFLECTION_PROPERTIES:
                raise ValueError(f"unsupported reflection property or API {name}")
            if name == "constructor" and dotted:
                raise ValueError("forbidden dynamic code property constructor")
            if name == "this":
                end = _skip_js_trivia(text, i)
                # Instance identity comparisons are used by boids. Any other bare
                # `this` could alias the global object, even through an expression.
                comparison = re.search(r"(?:===|!==|==|!=)\s*$", text[:start])
                if (end == n or text[end] != ".") and not (
                    comparison and (end == n or text[end] in ")};,&|")):
                    raise ValueError("computed or aliased global access this is not supported")
            if name in JS_GLOBALS:
                end = _skip_js_trivia(text, i)
                if (end == n or text[end] != "." or
                    not JS_IDENT.match(text, _skip_js_trivia(text, end + 1))):
                    raise ValueError(f"computed or aliased global access {name} is not supported: use a direct dot property")
            if name in JS_COMPUTED_GLOBALS:
                end = _skip_js_trivia(text, i)
                while text.startswith(")", end):
                    end = _skip_js_trivia(text, end + 1)
                if text.startswith("?.", end):
                    end = _skip_js_trivia(text, end + 2)
                if text.startswith("[", end):
                    raise ValueError(f"computed global access {name} is not supported")
            if name in JS_TIMERS:
                call = _skip_js_trivia(text, i)
                arg = _skip_js_trivia(text, call + 1) if call < n and text[call] == "(" else n
                arrow, func = JS_ARROW.match(text, arg), JS_FUNCTION.match(text, arg)
                if not arrow and not func:
                    raise ValueError(f"{name} requires a literal function callback; strings, computed callbacks and aliases are forbidden")
                if func:
                    # Do not exempt names in the header from the existing identifier checks.
                    tokens.append(("punct", "("))
                    yield from js_refs(text[arg:func.end()], _tokens=tokens)
                    # A function expression can be coerced to a string: function(){} + code.
                    # Scan its whole body and require the next token to end the argument.
                    end = yield from js_refs(text[func.end():], function_body=True, _tokens=tokens)
                    i = _skip_js_trivia(text, func.end() + end)
                    if i == n or text[i] not in ",)":
                        raise ValueError(f"{name} requires a literal function callback without further computation")
                    regex_ok, either = False, True
            if name == "serviceWorker":
                register = re.compile(r"\s*\.\s*register\b").match(text, i)
                if not register:
                    raise ValueError("serviceWorker may only appear as serviceWorker.register(<literal URL>)")
                name, i = "serviceWorker.register", register.end()
            if name == "export" and re.match(r"\s*[*{]", text[i:]):  # `export * from`, `export {a} from`
                head = JS_EXPORT.match(text, i)
                if not head:
                    raise ValueError("cannot statically resolve export reference: use a single literal URL")
                if re.compile(r"\s*from(?![\w$])").match(text, head.end()):
                    source = JS_EXPORT_FROM.match(text, head.end())
                    if not source:
                        raise ValueError("cannot statically resolve export reference: use a single literal URL")
                    yield next(g for g in source.groups() if g is not None)
            if name in JS_CALLS - {"register"} or name == "serviceWorker.register" or (name == "register" and dotted):
                ref = _literal_ref(text, name, start, i)
                if ref is not None:
                    yield ref
        elif c in "+-" and text.startswith(c * 2, i):
            tokens.append(("punct", c * 2))
            i += 2  # ++ and -- keep the state: `a++ / 2` divides
        else:
            tokens.append(("punct", c))
            i, regex_ok = i + 1, c not in ")]"
    if templates:
        raise ValueError("cannot analyse script: unterminated template expression")
    if function_body:
        raise ValueError("cannot analyse script: unterminated timer function body")
    if _tokens is None:
        _reject_js_indirection(tokens)


def read_allowlist(root):
    lines = (root / ALLOWLIST).read_text(encoding="utf-8").splitlines()
    return sorted({l.strip() for l in lines if l.strip() and not l.lstrip().startswith("#")})


def check_entry(root, rel):
    parts = rel.split("/")
    if "\\" in rel or posixpath.normpath(rel) != rel or rel.startswith("/") or not rel.startswith(PREFIX):
        return f"{rel}: must be a normalised repo-relative path under {PREFIX}"
    if rel in {PREFIX + "index.html"} | {PREFIX + name for name in SITE_ASSETS}:
        return f"{rel}: reserved for the generated landing page"
    if Path(rel).suffix.lower() not in EXTS or BAD_SEGMENTS & set(parts) or any(p.startswith(".") for p in parts):
        return f"{rel}: not a publishable runtime asset type or location"
    path = root / rel
    if any(q.is_symlink() for q in [path, *path.parents] if q != root and root in q.parents):
        return f"{rel}: symlinks are not published"
    if not path.is_file():
        return f"{rel}: allowlisted file is missing"
    if root.resolve() / PREFIX.rstrip("/") not in path.resolve().parents:
        return f"{rel}: resolves outside {PREFIX}"
    return None


def css_refs(text):
    """Decode CSS escapes before finding resource references in stylesheets or declarations."""
    def unescape(match):
        value = match.group(1)
        if value is None:
            return match.group(2) or ""
        code = int(value, 16)
        return chr(code) if 0 < code <= 0x10ffff and not 0xd800 <= code <= 0xdfff else "\ufffd"

    # Tokenize ORIGINAL source before decoding escapes. An escaped quote is string content,
    # and escaped / + * outside a string cannot manufacture a comment. Decoding first changes
    # those boundaries and can hide a later resource expression from the scan.
    escape = r"\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\r\n|[\r\n\f]|([^\r\n\f]))"
    strings = r'''"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*' '''.rstrip()
    tokens = re.compile(r"/\*.*?(?:\*/|$)|" + strings + "|" + escape, re.S)
    normalized, code_parts, literals = [], [], {}
    end, offset = 0, 0
    for token in tokens.finditer(text):
        gap = text[end:token.start()]
        normalized.append(gap)
        code_parts.append(gap)
        offset += len(gap)
        raw = token.group()
        if raw.startswith("/*"):
            value, code_value = " ", " "
        elif raw[0] in "\"'":
            # Store values by TOKEN POSITION, not by a magic string that source could alias.
            literals[offset] = re.sub(escape, unescape, raw[1:-1])
            value, code_value = '"S"', "   "
        else:
            value = re.sub(escape, unescape, raw)
            code_value = value
        normalized.append(value)
        code_parts.append(code_value)
        offset += len(value)
        end = token.end()
    normalized.append(text[end:])
    code_parts.append(text[end:])
    uncommented, code = "".join(normalized), "".join(code_parts)

    # These resource functions may accept bare strings, not only url(...). None is used by the
    # reviewed demos; reject the whole construct until a dedicated grammar is supported.
    resource = re.search(r"(?<![\w-])((?:-webkit-)?(?:image-set|image|cross-fade)|src)\s*\(", code, re.I)
    if resource:
        raise ValueError(f"unsupported CSS resource function {resource.group(1)}: use url(<literal URL>)")

    urls = re.compile(r'''\burl\(\s*(?:(?P<quoted>"S")|(?P<bare>[^)"']*?))\s*\)''', re.I)
    for match in urls.finditer(uncommented):
        if match.group("quoted") is not None:
            position = match.start("quoted")
            if position not in literals:
                raise ValueError("unsupported CSS URL string boundary")
            yield literals[position]
        else:
            yield match.group("bare")
    for directive in re.finditer(r"@import(?![\w-])", code, re.I):
        tail = uncommented[directive.end():]
        literal = re.match(r'''\s*("S")''', tail)
        if literal:
            position = directive.end() + literal.start(1)
            if position not in literals:
                raise ValueError("unsupported CSS @import string boundary")
            yield literals[position]
        elif not re.match(r"\s*url\(", tail, re.I):
            raise ValueError("unsupported CSS @import: use a literal URL")


def local_refs(rel, text):
    """Yield (ref, kind, target), or raise ValueError for unresolved JavaScript references."""
    refs = [html.unescape(m.group(1)) for rx in REFS for m in rx.finditer(text)]
    scripts = [text] if Path(rel).suffix.lower() in {".js", ".mjs"} else []
    styles = [text] if Path(rel).suffix.lower() == ".css" else []
    if Path(rel).suffix.lower() in {".html", ".svg"}:
        parser = AttributeRefs()
        parser.feed(text)
        parser.close()
        refs.extend(parser.refs)
        scripts = parser.scripts
        styles = parser.styles
    for style in styles:
        refs.extend(css_refs(style))
    tokens = []
    for script in scripts:
        # Lex each parse unit independently, but retain visible name restrictions across the
        # artifact. A boundary ends aliases without inventing cross-script calls or brackets.
        refs.extend(js_refs(script, _tokens=tokens))
        tokens.append(("boundary", ";"))
    _reject_js_indirection(tokens)
    for ref in refs:
        ref = ref.strip()
        if ref.lower().startswith(("data:", "blob:")):
            raise ValueError("inline or opaque resource URLs are not supported")
        if not ref or ref.startswith("#") or ref.lower().startswith(INERT):
            continue
        if ref.startswith("//") or re.match(r"[a-z][a-z0-9+.-]*:", ref, re.I):
            yield ref, "remote", None
        elif ref.startswith("/"):
            yield ref, "root", None
        else:
            clean = re.split(r"[?#]", ref)[0]
            target = posixpath.normpath(posixpath.join(posixpath.dirname(rel), clean))
            # js-demos/ is the root of the published site. A path that climbs out of it and back in by name exists here, not there.
            inside = posixpath.normpath(posixpath.join(posixpath.dirname(rel)[len(PREFIX):], clean)) if rel.startswith(PREFIX) else target
            if clean.endswith("/") and clean.strip("./"):
                target += "/"  # a folder, which a static file cannot answer for
            yield ref, "local", "../" + target if inside.startswith("..") and not target.startswith("..") else target


def build(root, out):
    root, out = Path(root), Path(out)
    if out.name != "_site":
        return [f"refusing to write to {out}: output directory must be named _site"]
    listed = read_allowlist(root)
    errors = [e for e in (check_entry(root, rel) for rel in listed) if e]
    if errors:
        return errors
    allowed = set(listed) | {PREFIX + "index.html"}  # the landing page: this build always writes it, so a demo may link back
    for rel in listed:
        if Path(rel).suffix.lower() not in SCANNED:
            continue
        text = (root / rel).read_text(encoding="utf-8", errors="replace")
        try:
            refs = list(local_refs(rel, text))
        except ValueError as e:
            errors.append(f"{rel}: {e}")
            continue
        for ref, kind, target in refs:
            if kind == "remote":
                errors.append(f"{rel}: remote reference {ref!r} (demos must work offline)")
            elif kind == "root":
                errors.append(f"{rel}: root-absolute reference {ref!r} breaks under a project-site path")
            elif target not in allowed:
                errors.append(f"{rel}: references {target!r}, which is not on the allowlist")
    if errors:
        return errors
    links = []
    for rel in listed:
        if rel.count("/") == 2 and rel.endswith("/index.html"):
            m = re.search(r"<title>(.*?)</title>", (root / rel).read_text(encoding="utf-8"), re.I | re.S)
            title = html.unescape(m.group(1)).strip() if m else rel.split("/")[1]
            links.append((rel, title))
    page, errors = render_index(links)
    errors += [f"landing page: site/{name} is missing or a link" for name in SITE_ASSETS
               if not (SITE / name).is_file() or (SITE / name).resolve() != SITE.resolve() / name]
    if not errors:
        errors = check_index(page, allowed)
    if errors:
        return errors
    if out.exists():
        shutil.rmtree(out)
    for rel in listed:
        dest = out / rel[len(PREFIX):]
        dest.parent.mkdir(parents=True, exist_ok=True)
        if rel.endswith("/index.html"):
            dest.write_bytes(share_tags((root / rel).read_bytes().decode("utf-8"), rel.split("/")[1]).encode("utf-8"))  # bytes: line ends stay
        else:
            shutil.copyfile(root / rel, dest)
    (out / "index.html").write_text(share_tags(finish_index(page), "home"), encoding="utf-8")
    for name in SITE_ASSETS:
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SITE / name, out / name)
    return []


# Landing page: a template plus card text that lives beside this script, not in the published tree.
SITE = Path(__file__).resolve().parent / "site"
SITE_ASSETS = ("favicon.svg", "field.css", "field.js", "flake.js", "kit/roles.css", "kit/type.css", "kit/controls.css", "kit/clock.js",
               "kit/horizon.js", "kit/flock.js", "kit/order.js", "kit/ants.js", "kit/search.js", "kit/fireflies.js",
               "kit/sandpile.js", "kit/reaction.js", "kit/drift.js", "kit/slime.js", "kit/life.js", "kit/forms.js",
               "kit/lanes.js", "kit/jam.js", "kit/shoal.js", "kit/roads.js",
               "doors/snowflake.webp", "doors/bait-ball.webp", "doors/rose-window.webp", "doors/night-roads.webp",
               "doors/phantom-jam.webp", "doors/fireflies.webp", "doors/crossing-crowds.webp", "doors/living-skin.webp",
               "doors/boids-basic.webp", "doors/ant-colony-optimization.webp", "doors/self-propelled-particles.webp",
               "doors/particle-swarm-optimization.webp",
               "share/home.jpg", "share/ant-colony-optimization.jpg", "share/avalanche-lab.jpg", "share/bait-ball.jpg", "share/boids-basic.jpg",
               "share/crossing-crowds.jpg", "share/fireflies.jpg", "share/firefly-synchrony.jpg", "share/living-skin.jpg",
               "share/night-roads.jpg", "share/particle-swarm-optimization.jpg", "share/phantom-jam.jpg", "share/rose-window.jpg",
               "share/self-propelled-particles.jpg", "share/snowflake.jpg", "share/turing-morphogenesis.jpg",
               "kit/national-park.woff2", "kit/national-park.OFL.txt",
               "kit/sofia-sans.woff2", "kit/sofia-sans.OFL.txt")
LOOKS = {"sea", "air", "earth", "town", "deep"}  # the section palettes in field.css that a card group may use; field.js has a backdrop for each
DRAWINGS = {name: f"kit/{name}.js" for name in ("flock", "order", "ants", "search", "fireflies", "sandpile", "reaction", "lanes", "jam",
                                                "shoal", "roads")} | {"flake": "flake.js"}  # the ones field.js starts, and their files
REPO_URL = "https://github.com/Chris0Jeky/SwarmingLilMen"
REPO_MARKER = "#source-repository"  # inert while scanned; see check_index
NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
                "Thirteen", "Fourteen", "Fifteen", "Sixteen"]
CARD = """        <a class="entry" href="{href}">
          <div class="view"><canvas data-sim="{sim}" aria-hidden="true"></canvas></div>
          <div class="name"><h3>{name}</h3><span class="source">{source}</span></div>
          <div><p>{what}</p>
          <p class="try"><strong>Try:</strong> {try_}</p></div>
          <span class="open">Open the demo</span>
        </a>"""
DOOR = """      <a href="{href}"><img src="{picture}" width="760" height="658" alt=""><span><strong>{name}</strong> {line}</span></a>"""
TILE = DOOR.replace('alt=""', 'alt="" loading="lazy"')  # below the first screen, so its picture waits until it is near
WALL = """  <section class="wall sea" id="worlds" aria-labelledby="worlds-title">
    <h2 id="worlds-title">More worlds to play with</h2>
    <div class="doors tiles">
{tiles}
    </div>
  </section>"""
GROUP = """    <section class="chapter {look}" aria-labelledby="{gid}">
      <header><h2 id="{gid}">{title}</h2><p>{blurb}</p><canvas data-back="{look}" aria-hidden="true"></canvas></header>
      <div class="entries">
{cards}
      </div>
      <svg class="ridge" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true"><path d="{ridge}"/></svg>
    </section>"""


def render_index(links):
    """Return (page, errors). Cards come from site/demos.json; a published demo without a card is still
    listed, under "More demos", using its <title>. Cards and doors for unpublished paths are ignored."""
    template = (SITE / "index.template.html").read_text(encoding="utf-8")
    data = json.loads((SITE / "demos.json").read_text(encoding="utf-8"))
    titles = dict(links)
    esc = html.escape
    groups, shown, errors, doors, tiles = [], set(), [], [], []
    for d, place, shape in [(d, doors, DOOR) for d in data["doors"]] + [(d, tiles, TILE) for d in data["wall"]]:
        if d["picture"] not in SITE_ASSETS or not re.fullmatch(r"doors/[a-z-]+\.webp", d["picture"]):
            errors.append(f"demos.json: no picture {d['picture']!r} for the door to {d['path']}")
        elif d["path"] in titles:
            place.append(shape.format(href=esc(d["path"][len(PREFIX):]), picture=esc(d["picture"]),
                                     name=esc(d["name"]), line=esc(d["line"])))
    for i, section in enumerate(data["sections"]):
        cards = []
        if section["look"] not in LOOKS:
            errors.append(f"demos.json: no palette {section['look']!r} for {section['title']}")
        for d in section["demos"]:
            if d["path"] not in titles:
                continue
            if DRAWINGS.get(d["sim"]) not in SITE_ASSETS:
                errors.append(f"demos.json: no drawing {d['sim']!r} for {d['path']}")
                continue
            shown.add(d["path"])
            cards.append(CARD.format(href=esc(d["path"][len(PREFIX):]), sim=d["sim"], source=esc(d["source"]),
                                     name=esc(d["name"]), what=esc(d["what"]), try_=esc(d["try"])))
        if cards:
            groups.append(GROUP.format(gid=f"group-{i}", title=esc(section["title"]), blurb=esc(section["blurb"]),
                                       cards="\n".join(cards), look=esc(section["look"]), ridge=esc(section["ridge"])))
    rest = [(rel, t) for rel, t in links if rel not in shown]
    if rest:
        cards = "\n".join(f'        <a class="entry" href="{esc(rel[len(PREFIX):])}"><h3>{esc(t)}</h3>'
                          f'<span class="open">Open the demo</span></a>'
                          for rel, t in rest)
        groups.append(GROUP.format(gid="group-more", title="More demos", blurb="Standalone pages without a summary card yet.", cards=cards,
                                   look="deep", ridge=""))
    count = len(links)
    word = NUMBER_WORDS[count] if count < len(NUMBER_WORDS) else str(count)
    page = template.replace("<!--DEMO-SECTIONS-->", "\n".join(groups)).replace("<!--DEMO-COUNT-->", word) \
        .replace("<!--DOORS-->", "\n".join(doors)) \
        .replace("<!--WALL-->", WALL.format(tiles="\n".join(tiles)) if tiles else "") \
        .replace('href="#worlds"', 'href="#worlds"' if tiles else 'href="#demos"')
    return page, errors


class _AttributeValues(HTMLParser):
    """Every (tag, attribute, entity-decoded value) in a document, for the repository-link check."""

    def __init__(self):
        super().__init__()
        self.values = []
        self.raw_anchor_markers = 0  # raw href="<marker>" text inside real <a> start tags only
        self.differentials = []  # constructs where Python's parser and a browser can disagree

    def handle_starttag(self, tag, attrs):
        self.values.extend((tag, name, value or "") for name, value in attrs)
        if tag in PARSER_DIFFERENTIAL_TAGS:
            self.differentials.append(f"<{tag}>")
        if any("<" in (value or "") for _, value in attrs):
            self.differentials.append(f"'<' inside an attribute of <{tag}>")
        if any(not re.fullmatch(r"[a-z][a-z0-9_:-]*", name) for name, _ in attrs):
            self.differentials.append(f"an unusual attribute name on <{tag}>")
        if tag == "a":
            self.raw_anchor_markers += (self.get_starttag_text() or "").count(f'href="{REPO_MARKER}"')

    def handle_comment(self, data):
        self.differentials.append("an HTML comment")

    def handle_decl(self, decl):
        if decl.strip().lower() != "doctype html":
            self.differentials.append(f"declaration <!{decl}>")

    def unknown_decl(self, data):
        self.differentials.append("a CDATA or unknown declaration")

    def handle_pi(self, data):
        self.differentials.append("a processing instruction")

    handle_startendtag = handle_starttag


def check_index(page, allowed):
    """Scan the landing page as written, before repository links are filled in. It gets no remote
    exemption: the template writes each repository link as href="#source-repository", which is inert
    while scanned. That marker may appear only as the whole href of an <a>, and finish_index() swaps
    exactly those raw attributes for REPO_URL afterwards. Local references must be files the site ships."""
    allowed = allowed | {PREFIX + name for name in SITE_ASSETS}
    errors = []
    units = [("js-demos/index.html", page)] + [(PREFIX + n, (SITE / n).read_text(encoding="utf-8")) for n in SITE_ASSETS
                                           if Path(n).suffix.lower() in SCANNED]
    for rel, text in units:
        try:
            refs = list(local_refs(rel, text))
        except ValueError as e:
            errors.append(f"landing page {rel}: {e}")
            continue
        for ref, kind, target in refs:
            if kind == "remote":
                errors.append(f"landing page {rel}: remote reference {ref!r} (write repository links as "
                              f'href="{REPO_MARKER}")')
            elif kind == "root":
                errors.append(f"landing page {rel}: root-absolute reference {ref!r}")
            elif kind == "local" and target not in allowed:
                errors.append(f"landing page {rel}: references {target!r}, which is not published")
    parser = _AttributeValues()
    parser.feed(page)
    parser.close()
    errors.extend(f"landing page: {d} is not allowed (parser differential)" for d in parser.differentials)
    uses = [(tag, name) for tag, name, value in parser.values if REPO_MARKER in value]
    anchors = sum(1 for tag, name in uses if (tag, name) == ("a", "href"))
    # Every raw marker must be one finish_index() will fill: the double-quoted href of a real <a> start
    # tag, never text in a script, style, comment or other attribute.
    if any((tag, name) != ("a", "href") for tag, name in uses) or page.count(REPO_MARKER) != anchors \
            or page.count(f'href="{REPO_MARKER}"') != anchors or parser.raw_anchor_markers != anchors:
        errors.append(f"landing page: {REPO_MARKER} may appear only as the exact href of an <a>")
    return errors


# Browsers read these as raw text (with scripting on) while html.parser reads markup, or the reverse;
# the landing page needs none of them, so it may not contain them.
PARSER_DIFFERENTIAL_TAGS = {"noscript", "xmp", "iframe", "noembed", "noframes", "plaintext"}


def finish_index(page):
    return page.replace(f'href="{REPO_MARKER}"', f'href="{REPO_URL}"')


SITE_URL = "https://chris0jeky.github.io/SwarmingLilMen/"
SHARE = """
<meta property="og:type" content="website">
<meta property="og:site_name" content="SwarmingLilMen">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{text}">
<meta property="og:image" content="{picture}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">"""


def share_tags(page, name):
    """The page with what a messenger shows for a link to it: its own title and description, and share/<name>.jpg.
    Added to the published copy after the scan, because these addresses must be absolute and nothing loads them.
    There is no og:url on purpose: some services would put that address in place of the link, and a snowflake sent
    to somebody lives in the part after the #."""
    title = re.search(r"<title>([^<]+)</title>", page)
    text = re.search(r'<meta name="description" content="([^"<>]+)"', page)
    if not title or not text or f"share/{name}.jpg" not in SITE_ASSETS:
        return page
    esc = lambda s: html.escape(html.unescape(s).strip())
    tags = SHARE.format(title=esc(title[1].removesuffix(" · SwarmingLilMen")), text=esc(text[1]), picture=f"{SITE_URL}share/{name}.jpg")
    return page[:title.end()] + tags + page[title.end():]


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default="_site")
    args = ap.parse_args()
    root = Path(__file__).resolve().parents[1]
    errors = build(root, root / args.out)
    for e in errors:
        print("ERROR:", e, file=sys.stderr)
    if not errors:
        print(f"built {args.out}/ from {len(read_allowlist(root))} allowlisted files")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
