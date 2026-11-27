# antsuui.xyz/tempreports — 定期汇报子页面

## 约定（BigDog 2026-11-27 18:18 指令）
- **索引页**：`www.antsuui.xyz/tempreports/` → 本目录 `index.html`（公开、无需密码）
- **报告 URL**：`www.antsuui.xyz/tempreports/YYMMDDNN`（8 位编号 = 年后两位+月+日+当日两位序号）
  - 例：今天第一份 = `/tempreports/26112701`（2026-11-27 第 01 份）；当日第二份 = `26112702`
- **隔离**：所有文件只在 `/tempreports/` 路径下；主站根目录**零改动**
- **静态结构**（适配静态托管 / 清洁 URL）：
  ```
  /tempreports/
    index.html        ← 索引页（列表）
    reports.json      ← 报告清单（索引页读取，自动渲染）
    26112701/
      index.html      ← 第一份报告（BigDog 提供 HTML 后放入）
  ```

## 添加一份报告（三步）
1. 新建 `YYMMDDNN/` 文件夹，报告 HTML 放入为 `index.html`（若 BigDog 给的是单文件，直接改名放入即可；名字含中文等特殊字符时改名为 index.html 最稳）
2. 在 `reports.json` **头部**插入一行（最新在前）：
   ```json
   [{"id":"26112701","date":"2026-11-27","title":"报告标题","file":"26112701/"}, ...]
   ```
3. 随站点部署推送（托管通道确认后：GitHub 直推或交 BigDog）

## 备注
- BigDog 原话示例里 `tempreports`（复数）与 `tempreport`（单数）各出现一次——已统一采用 **tempreports**（复数）；如需改单数说一声
- 索引页带 `<meta name="robots" content="noindex,nofollow">`——公开可访问但不进搜索引擎（要收录则删掉该 meta）
- 页面样式与主站无依赖关系（零引用主站资源），天然隔离
