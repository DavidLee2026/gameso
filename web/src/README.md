# 生成器说明

> 2026-12-02 注：本脚本产出的时代已过去。`web/preview/` 整包归档到 `../../../PAYATHON2026-音乐多Agent/归档/旧版预览/v1复刻/`，现网入口换成自包含的 `web/index.html`。下面的路径按当时记录，脚本本身保留备查。

```
python3 web/src/gen-prototype.py
```

产物：`web/preview/prototype.candidate.html`

- 输入：本目录的 `world.json`、`assets.json`、`slash.json`（运行时可读，不再是硬编码字面量）
- 输出：候选文件，**不直接覆盖** `web/preview/prototype.html`
- 确认无误后再手动替换正式页面

验证记录（2026-11-30 阶段 0）：

| 检查 | 结果 |
|:---|:---|
| 连续生成两次 | md5 相同（幂等） |
| 与现网 prototype.html 对比 | md5 相同，字节级一致 |
