# pay · 爱猹收支付桥接

页面本身是静态的，爱猹收的服务端接口需要 API Key，所以中间加了一个很小的本地服务：它托管 `web/`，把密钥留在服务端，只向前端暴露几个接口。

**定价只有一档**：单条 WAV 免费引流，打包导出 ¥9.9 一次买断（含 `mapping.json`、`GamesoAudio.cs`、`CC0` 授权书）。2.9 单条商品已于 2026-12-02 下架。

## 启动

```bash
cp pay/.env.local.example pay/.env.local   # 填 PAY_API_KEY、PAY_ENTITLEMENT_ID、COOKIE_SECRET
python3 pay/server.py
```

然后打开 <http://127.0.0.1:8787/>。不配密钥也能启动，只是点支付时会提示未配置；单条 WAV 与页面交互不受影响。

## 要配的值

| 变量 | 去哪拿 | 注意 |
|:---|:---|:---|
| `PAY_API_KEY` | 控制台 → 应用 → API Key 管理 → 创建服务端密钥 | 沙箱商品配沙箱 Key，正式商品配 live Key，不能混用 |
| `PAY_ENTITLEMENT_ID` | 商品详情「商品信息」，或 `GET /api/console/v1/skus/{sku_id}` 的 `entitlement.id` | `ent_` 开头 |
| `PAY_SKU_ID` | 商品详情 | `sku_` 开头，只用于核对与排查 |
| `COOKIE_SECRET` | 自己生成，`python3 -c "import secrets;print(secrets.token_hex(32))"` | **配一次就别再改**，改了所有访客变新用户，已购权益认不出来 |
| `ARK_API_KEY` / `ARK_MODEL` | 火山方舟（可选，调音用） | 不配则前端静默走本地规则 |

本项目不附带任何真实商户配置。运行时请在 `pay/.env.local` 填入自己的 `<YOUR_APP_ID>`、`<YOUR_SKU_ID>` 与 `<YOUR_ENTITLEMENT_ID>`。

让 Agent 代查商品需要用 Agent 凭证，与上面的服务端 Key 是两回事：<https://pay.watcha.cn/console/account>。

## 接口

| 方法 | 路径 | 作用 |
|:---|:---|:---|
| POST | `/api/access` | 查权益，透传 `POST /v1/entitlements/access`。请求体可带 `{"kind":"single"}` 选第二档位 |
| POST | `/api/consume` | 扣额度，透传 `POST /v1/entitlements/consume`（额度商品才需要） |
| POST | `/api/tune` | 自然语言调音，返回三个滑块值、推荐标签与目标动作 |
| POST | `/api/dev/new-user` | 换一个访客，用于重测购买流程 |
| GET | `/api/health` | 配置状态、访客来源、调音模型 |

## 访客身份

访客由服务端签发的签名 Cookie 识别，前端不传任何用户 ID：

- Cookie 名 `gameso_uid`，值格式 `<uuid4>.<hmac_sha256>`。
- 签名密钥读 `COOKIE_SECRET`，没配则回退复用 `PAY_API_KEY`。
- 每个请求都解析并验签，缺失或伪造当场签发新的，响应头 `Set-Cookie`。
- 属性 `HttpOnly; Path=/; Max-Age=31536000; SameSite=Lax`，检测到 HTTPS 才追加 `Secure`。

同一个人换浏览器等于换访客，需要重新购买；同一台服务器上的不同访客互不影响。

---

# 验收清单

按顺序跑，每条都有可对照的结果。全部过了再谈上线。

## 一、本地（部署前）

```bash
python3 pay/server.py
```

- [ ] **1 健康检查** `curl -s http://127.0.0.1:8787/api/health`，应看到 `configured: true`、`user_id_source: "cookie"`、`visitor_tail` 有值。
- [ ] **2 首页下发 Cookie**
      `curl -s -D - -o /dev/null http://127.0.0.1:8787/ | grep -i set-cookie`
      应出现 `gameso_uid=...`，属性里**没有** `Secure`（本地是 HTTP）。
- [ ] **3 双会话隔离**
      ```bash
      curl -s -D - -o /dev/null http://127.0.0.1:8787/api/health | grep -i set-cookie
      curl -s -D - -o /dev/null http://127.0.0.1:8787/api/health | grep -i set-cookie
      ```
      两次的 uuid 必须不同。
- [ ] **4 复用身份** 带同一 Cookie 再请求，`Set-Cookie` 出现次数应为 0：
      `curl -s -b 你的cookie -D - -o /dev/null http://127.0.0.1:8787/api/health | grep -ci set-cookie`
- [ ] **5 伪造签名被拒**
      `curl -s -D - -o /dev/null -H "Cookie: gameso_uid=11111111-2222-3333-4444-555555555555.deadbeef" http://127.0.0.1:8787/api/health | grep -i set-cookie`
      应下发一个新 Cookie。
- [ ] **6 HTTPS 才带 Secure**
      `curl -s -D - -o /dev/null -H "X-Forwarded-Proto: https" http://127.0.0.1:8787/api/health | grep -i set-cookie`
      末尾应有 `; Secure`。
- [ ] **7 未购买状态** 新访客 `POST /api/access` 应返回 `access: purchase_required`，且 `purchase.url` 有值。
- [ ] **8 单条下载免费** 点示波器下方「⬇ 单条 WAV（免费）」，不弹支付，直接下载一个 WAV。
- [ ] **9 免费额度直接导出** 选用 1 到 5 条时，点「导出音效包」的按钮应写成「免费下载 ZIP（N 条）」，点下去直接生成 ZIP，**不出现二维码、不查权益**。
- [ ] **9b 超过 5 条才收费** 选到 6 条以上，按钮变「支付宝支付 ¥9.9 · 解锁工程化打包」，点下去应出现二维码或付款链接，**不会**直接生成 ZIP。
- [ ] **10 支付后放行** 沙箱模拟付款后，页面 5 秒内自动重查并开始下载 ZIP。
- [ ] **11 ZIP 内容完整** 解压后应有：`wav/` 下 16 个 `sfx_<动作id>.wav`、`mapping.json`、`README.txt`、`LICENSE.txt`、`GamesoAudio.cs`。
- [ ] **12 换浏览器是另一个访客** 用无痕窗口打开，点支付应重新要求付款，不能直接下载。
- [ ] **13 重测入口可用** 打开 `http://127.0.0.1:8787/?dev=1`，支付面板出现「换一个测试用户」，点它之后重新回到未购买状态。
- [ ] **14 刷新不丢已选** 选几个动作后刷新页面，绿底与 `×` 还在，导出数量不变。
- [ ] **15 调音链路** 输入「金币滚落的声音」，应在 2 秒内切到「金币拾取」、三个滑块变化、舞台播金币动作；断网或删掉 `ARK_API_KEY` 时应在 2 秒内用本地规则出结果，界面不报错。
- [ ] **16 服务没起时优雅降级** 关掉服务再点支付，应提示连不上本地支付服务，页面不白屏。

## 二、公网（仍用沙箱）

- [ ] **17 同域部署** 页面与 `/api/*` 同一个域名，反代把 `/api/*` 指到本服务。
- [ ] **18 密钥只在服务端** 仓库里搜不到 `PAY_API_KEY`、`COOKIE_SECRET` 的值；`.env.local` 没被提交（`git check-ignore -v pay/.env.local` 应命中）。
- [ ] **19 公网 Cookie 带 Secure** 对线上地址跑第 6 条同样的检查，应为 `; Secure`。
- [ ] **20 填应用访问地址** 控制台里补上公网地址。缺失或不可访问会让正式商品受限，保存地址也不代表立刻解除。
- [ ] **21 换真实测试用户走一遍** 用没买过的设备或浏览器，完整走「未购买 → 付款 → 下载」。
- [ ] **22 两个人同时在线** 用两台设备各自打开，其中一台付款后，另一台**不应**被解锁。

## 三、正式环境（要真钱）

- [ ] **23 开通正式环境** `GET /api/console/v1/applications/{application_id}/activation`，确认 `state` 后再提交开通。
- [ ] **24 签约与审核** 用实际收款账号签约，绑定后不能更换；审核通过会收到短信。
- [ ] **25 正式商品与 Key** 正式商品单独建，配 live 的服务端 Key，不能复用沙箱结果。
- [ ] **26 核实商品状态** 只有 `alipay-state` 为 `active` 且档位价格符合预期才算可售。
- [ ] **27 真实付款验证** 由非收款方账号完成一笔真实支付，然后核对 `access` 变 `granted`。
- [ ] **28 逐项报告** 开通、签约、上架、限额、档位上限、凭证配置、真实购买结果分别写清，未验证的标「未验证」。

## 故障对照

| 现象 | 原因与处理 |
|:---|:---|
| 每次请求都下发新 Cookie | `COOKIE_SECRET` 没配且 `PAY_API_KEY` 为空，或两次请求间密钥变了 |
| 已购用户突然又要付款 | `COOKIE_SECRET` 被换过，身份对不上；换回原密钥即可 |
| `401 invalid_api_key` | Key 与环境不匹配，沙箱商品必须用沙箱 Key |
| `404 entitlement_not_found` | 权益 ID 不对，或商品与 Key 不同环境 |
| `409 sku_environment_unavailable` | 拿正式商品调了沙箱接口，或反之 |
| `503 not_configured` | `.env.local` 少配 `PAY_API_KEY` 或权益 ID，属于失败关闭，不是 bug |
| 付款后仍提示未购买 | 用同一访客重查；确认 `X-Forwarded-Proto` 没让 Cookie 丢失 |

## 已知限制

- 本地服务默认只监听 `127.0.0.1`，公网要自己反代。
- 没有登录体系，访客身份绑定在浏览器 Cookie 上，清 Cookie 或换浏览器就是新访客。
- 沙箱付款不产生真实扣款，不能证明生产可用。
- 单条 WAV 免费意味着用户能自己逐条下齐 16 条音频，拿不到的只有 `mapping.json`、`GamesoAudio.cs`、授权书与打包便利，这是定价设计的前提，不是漏洞。
