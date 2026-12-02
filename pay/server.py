#!/usr/bin/env python3
"""Gameso 本地支付桥接服务。

做两件事：
1. 把 web/ 目录当静态站点托管，方便用 http://127.0.0.1:8787/ 打开页面；
2. 把爱猹收的两个服务端接口转给前端，密钥只留在本机，不进页面、不进仓库。

    POST /api/access   {}                                       查权益
    POST /api/consume  {"amount": 1, "idempotency_key": "..."}  扣额度（仅额度商品）
    GET  /api/health                                           看是否已配置

user_id 由服务端生成并存在 pay/.user_id，不接受客户端任意传值。
接入指引明确要求用户 ID 取自产品服务端的稳定主键，本地没有账号体系，所以落盘一个固定 ID。
确实要由前端传时，设 PAY_TRUST_CLIENT_USER_ID=1。

配置写在 pay/.env.local（不入库），字段见 pay/.env.local.example。

用法：
    cp pay/.env.local.example pay/.env.local
    # 填 PAY_API_KEY / PAY_ENTITLEMENT_ID
    python3 pay/server.py
"""

import hashlib
import hmac
import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT.parent / "web"
DEFAULT_BASE_URL = "https://pay.watcha.cn"

# 访客身份：服务端签发的签名 Cookie，一人一个，不再共用全局 ID
COOKIE_NAME = "gameso_uid"
COOKIE_MAX_AGE = 31536000  # 一年


def load_env_file(path):
    """读 KEY=VALUE，不覆盖已存在的环境变量。"""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def setting(name, default=""):
    return os.environ.get(name, default).strip()


def cookie_secret():
    """签名密钥优先读 COOKIE_SECRET，没配就复用 PAY_API_KEY，绝不写死。"""
    return setting("COOKIE_SECRET") or setting("PAY_API_KEY")


def sign_uid(uid):
    secret = cookie_secret()
    if not secret:
        return None
    return hmac.new(secret.encode("utf-8"), uid.encode("utf-8"), hashlib.sha256).hexdigest()


def issue_uid():
    """生成新的访客 ID 与其签名，返回 (uid, cookie 值)。"""
    uid = str(uuid.uuid4())
    signature = sign_uid(uid)
    if not signature:
        return uid, None
    return uid, f"{uid}.{signature}"


def read_cookie_value(header):
    for chunk in (header or "").split(";"):
        name, _, value = chunk.strip().partition("=")
        if name == COOKIE_NAME:
            return value.strip()
    return None


def verify_cookie_value(raw):
    """验签通过才认这个访客，返回 uid 或 None。"""
    if not raw or "." not in raw:
        return None
    uid, _, signature = raw.partition(".")
    if not uid or not signature:
        return None
    try:
        uuid.UUID(uid)
    except ValueError:
        return None
    expected = sign_uid(uid)
    if not expected:
        return None
    if not hmac.compare_digest(expected, signature):
        return None
    return uid


def build_cookie_header(value, is_https):
    parts = [f"{COOKIE_NAME}={value}", "HttpOnly", "Path=/", f"Max-Age={COOKIE_MAX_AGE}", "SameSite=Lax"]
    if is_https:
        parts.append("Secure")
    return "; ".join(parts)


def request_is_https(handler):
    proto = (handler.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
    return proto == "https" or setting("HTTPS") == "1"


def entitlement_for(kind):
    """bundle = 打包导出（当前唯一在售档位）。

    另一个 key 叫 single 是历史名字，现在当作「第二档位」的占位，
    留给将来的 BGM 场景音画包，不再指单条 2.9。
    """
    if kind == "single":
        return setting("PAY_SINGLE_ENTITLEMENT_ID")
    return setting("PAY_ENTITLEMENT_ID")




def upstream_call(path, payload):
    """带着服务端 Key 调爱猹收，返回 (HTTP 状态码, JSON 字典)。"""
    base_url = setting("PAY_BASE_URL", DEFAULT_BASE_URL).rstrip("/")
    api_key = setting("PAY_API_KEY")
    if not api_key:
        return 503, {
            "error": "not_configured",
            "message": "未配置 PAY_API_KEY，见 pay/.env.local.example。密钥只放服务端，不进前端。",
        }

    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        base_url + path,
        data=body,
        method="POST",
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status, json.loads(response.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as err:
        text = err.read().decode("utf-8", errors="replace")
        try:
            return err.code, json.loads(text or "{}")
        except json.JSONDecodeError:
            return err.code, {"error": "upstream_error", "message": text[:500]}
    except Exception as err:  # 网络不可达、超时等
        return 502, {"error": "upstream_unreachable", "message": str(err)}


ARK_DEFAULT_BASE = "https://ark.cn-beijing.volces.com/api/v3"

TUNE_SYSTEM_PROMPT = """你是游戏音效调音助手。根据用户的中文听感描述，给出三个滑块的取值。
只输出一个 JSON 对象，不要解释，不要代码块：
{"action": "动作 id 或 null", "pitch": 数字, "grit": 数字, "length": 数字, "reply": "不超过 25 字的中文回执", "suggestions": ["词1", "词2", "词3", "词4"]}

字段量纲必须严格遵守，注意 pitch 和 length 都不是 0 到 100：
pitch 音高重心：0.5 到 1.5 之间的小数，1.0 是原样，越大越尖亮。示例 0.65 或 1.15。
grit 颗粒与厚度：0 到 100 的整数，越大越粗糙厚重。示例 82。
length 时长衰减：0.5 到 2.0 之间的小数，1.0 是原样，越大尾音越长。示例 0.7 或 1.35。
action 从给定的 actions 列表里挑最贴合用户描述的一个 id，看不出具体动作时填 null。
物理打击约束：当 current_action 是 attack、heavy、block、shoot 这类武器/金属/物理打击时，action 只能保持 current_action 或填 null，禁止改成 coin（金币拾取）；suggestions 里也不要出现“金币、金条、叮当、拾取”这类词，除非用户明确要金币声。此时 pitch 尽量落在 0.65 到 1.30，length 不低于 0.85，避免把金属打击调成清脆短促的拾取音。
reply 用一句话说明你怎么理解这句描述。
suggestions 给四个更贴合这句描述的中文短标签，每个 2 到 6 个字，互不重复，用于替换界面上的快捷标签。

示例输入：重剑破甲，要有金属碎裂感
示例输出：{"pitch":0.66,"grit":88,"length":1.25,"reply":"压低音高加厚颗粒，尾音留金属崩裂余响","suggestions":["重剑破甲","金属碎裂","低频轰击","闷雷砸地"]}"""


def clamp_number(value, low, high, fallback):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    if number != number:  # NaN
        return fallback
    return max(low, min(high, number))


def ark_model():
    """方舟支持两种写法：模型 ID（如 doubao-seed-2-1-lite-260915）或接入点 ID（ep- 开头）。"""
    return setting("ARK_MODEL") or setting("ARK_ENDPOINT_ID")


def ark_tune(text, current, actions=None, current_action=None):
    """把中文听感描述转成三个滑块的取值。未配置返回 None。"""
    api_key = setting("ARK_API_KEY")
    model = ark_model()
    actions = actions or []
    if not (api_key and model):
        return None

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": TUNE_SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps({"instruction": text, "current": current, "current_action": current_action, "actions": actions}, ensure_ascii=False)},
        ],
        "temperature": 0.3,
        "response_format": {"type": "json_object"},
    }
    if setting("ARK_ENABLE_THINKING", "0") != "1":
        payload["thinking"] = {"type": "disabled"}
    request = urllib.request.Request(
        setting("ARK_BASE_URL", ARK_DEFAULT_BASE).rstrip("/") + "/chat/completions",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        method="POST",
        headers={"Authorization": "Bearer " + api_key, "Content-Type": "application/json"},
    )
    try:
        timeout = float(setting("ARK_TIMEOUT", "8"))
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8") or "{}")
        content = data["choices"][0]["message"]["content"].strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]
        parsed = json.loads(content)
    except Exception as err:  # 网络、超时、格式异常一律向上抛成可排查的错误
        return {"error": "upstream_error", "message": str(err)[:300]}

    raw_pitch = parsed.get("pitch")
    try:
        if float(raw_pitch) > 1.5:  # 模型按 0 到 100 给了，换算成 0.5 到 1.5
            raw_pitch = 0.5 + min(float(raw_pitch), 100.0) / 100.0
    except (TypeError, ValueError):
        pass

    raw_suggestions = parsed.get("suggestions")
    suggestions = []
    if isinstance(raw_suggestions, list):
        for word in raw_suggestions:
            text_word = str(word or "").strip()
            if text_word and text_word not in suggestions:
                suggestions.append(text_word[:10])
    suggestions = suggestions[:4]

    allowed = {str(a.get("id")) for a in actions if isinstance(a, dict)}
    action = parsed.get("action")
    action = str(action) if action is not None else ""
    action = action if action in allowed else None

    return {
        "action": action,
        "suggestions": suggestions,
        "pitch": clamp_number(raw_pitch, 0.5, 1.5, current.get("pitch", 1.0)),
        "grit": int(clamp_number(parsed.get("grit"), 0, 100, current.get("grit", 50))),
        "length": clamp_number(parsed.get("length"), 0.5, 2.0, current.get("length", 1.0)),
        "reply": str(parsed.get("reply", ""))[:60],
    }


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def prepare_visitor(self):
        """每个请求都走一遍：认得出就用现成的，认不出就签发一个新的。"""
        uid = verify_cookie_value(read_cookie_value(self.headers.get("Cookie")))
        if uid:
            self.visitor_uid = uid
            self.pending_cookie = None
            return
        uid, value = issue_uid()
        self.visitor_uid = uid
        self.pending_cookie = build_cookie_header(value, request_is_https(self)) if value else None

    def end_headers(self):
        if self.path.startswith("/api/"):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        if getattr(self, "pending_cookie", None):
            self.send_header("Set-Cookie", self.pending_cookie)
            self.pending_cookie = None
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("[pay] %s\n" % (fmt % args))

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            return None
        return body if isinstance(body, dict) else None

    def do_OPTIONS(self):
        self.prepare_visitor()
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        self.prepare_visitor()
        if self.path == "/api/health":
            configured = bool(setting("PAY_API_KEY") and setting("PAY_ENTITLEMENT_ID"))
            entitlement = setting("PAY_ENTITLEMENT_ID")
            sku = setting("PAY_SKU_ID")
            self.send_json(200, {
                "ok": True,
                "configured": configured,
                "base_url": setting("PAY_BASE_URL", DEFAULT_BASE_URL),
                "entitlement_tail": entitlement[-4:] if entitlement else None,
                "sku_tail": sku[-4:] if sku else None,
                "user_id_source": "client" if setting("PAY_TRUST_CLIENT_USER_ID") == "1" else "cookie",
                "visitor_tail": (getattr(self, "visitor_uid", "") or "")[-4:],
                "single_configured": bool(entitlement_for("single")),
                "single_tail": (entitlement_for("single") or "")[-4:] or None,
                "gate_single": setting("PAY_GATE_SINGLE") == "1",
                "tune_configured": bool(setting("ARK_API_KEY") and ark_model()),
                "tune_model": ark_model() or None,
            })
            return
        super().do_GET()

    def do_POST(self):
        self.prepare_visitor()
        if self.path not in ("/api/access", "/api/consume", "/api/tune", "/api/dev/new-user"):
            self.send_json(404, {"error": "not_found"})
            return

        body = self.read_json_body()
        if body is None:
            self.send_json(400, {"error": "invalid_json"})
            return

        if self.path == "/api/dev/new-user":
            old_tail = (getattr(self, "visitor_uid", "") or "")[-4:]
            new_uid, value = issue_uid()
            self.visitor_uid = new_uid
            if value:
                self.pending_cookie = build_cookie_header(value, request_is_https(self))
            self.send_json(200, {
                "ok": True,
                "old_tail": old_tail,
                "new_tail": new_uid[-4:],
                "message": "已换成新的访客，下次查权益会回到未购买状态",
            })
            return

        if self.path == "/api/tune":
            text = str(body.get("text", "")).strip()
            if not text:
                self.send_json(400, {"error": "missing_text", "message": "缺少 text"})
                return
            if not (setting("ARK_API_KEY") and ark_model()):
                self.send_json(503, {
                    "error": "not_configured",
                    "message": "未配置 ARK_API_KEY 与 ARK_MODEL（或 ARK_ENDPOINT_ID），见 pay/.env.local.example",
                })
                return
            current = body.get("current") if isinstance(body.get("current"), dict) else {}
            actions = body.get("actions") if isinstance(body.get("actions"), list) else []
            current_action = str(body.get("current_action", "")).strip() or None
            result = ark_tune(text, current, actions, current_action)
            if result is None or "error" in result:
                self.send_json(502, result or {"error": "tune_failed"})
            else:
                self.send_json(200, result)
            return

        user_id = self.visitor_uid
        if setting("PAY_TRUST_CLIENT_USER_ID") == "1":
            user_id = str(body.get("user_id", "")).strip()
            if not user_id:
                self.send_json(400, {"error": "missing_user_id", "message": "缺少 user_id"})
                return

        kind = "single" if str(body.get("kind", "")).strip() == "single" else "bundle"
        entitlement_id = entitlement_for(kind)
        if not entitlement_id:
            self.send_json(503, {
                "error": "not_configured",
                "message": f"未配置 {'PAY_SINGLE_ENTITLEMENT_ID' if kind == 'single' else 'PAY_ENTITLEMENT_ID'}，见 pay/.env.local.example",
            })
            return

        if self.path == "/api/access":
            status, data = upstream_call(
                "/v1/entitlements/access",
                {"entitlement_id": entitlement_id, "user_id": user_id},
            )
        else:
            amount = body.get("amount")
            idempotency_key = str(body.get("idempotency_key", "")).strip()
            if not isinstance(amount, int) or amount <= 0 or not idempotency_key:
                self.send_json(400, {
                    "error": "invalid_request",
                    "message": "amount 需为正整数，idempotency_key 必填",
                })
                return
            status, data = upstream_call(
                "/v1/entitlements/consume",
                {
                    "entitlement_id": entitlement_id,
                    "user_id": user_id,
                    "amount": amount,
                    "idempotency_key": idempotency_key,
                },
            )
        self.send_json(status, data)


def main():
    load_env_file(ROOT / ".env.local")
    host = setting("PAY_HOST", "127.0.0.1")
    port = int(setting("PAY_PORT", "8787"))
    configured = bool(setting("PAY_API_KEY") and setting("PAY_ENTITLEMENT_ID"))

    server = ThreadingHTTPServer((host, port), Handler)
    print(f"Gameso 支付桥接已启动：http://{host}:{port}/")
    print(f"爱猹收配置：{'已就绪' if configured else '未配置（只用打包功能可以先不配）'}")
    print(f"权益 ID 末四位：{setting('PAY_ENTITLEMENT_ID')[-4:] or '无'}")
    print("按 Ctrl+C 停止。")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")


if __name__ == "__main__":
    main()
