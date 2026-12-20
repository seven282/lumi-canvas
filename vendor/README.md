# vendor 依赖清单（file: 依赖的可复现说明）

`package.json` 里三个 `file:` 绝对路径依赖由 Muse Space
运行时脚手架在每次构建时重写（本机路径），克隆到新机器
`bun install` 会失败——这是平台约束，不是清单能单独修的。
本清单把每个 file: 依赖钉到可核对的来源与校验和，
`scripts/check-deps.mjs` 守门：新增 file: 依赖必须先登记
到这里。

| 包 | 实际版本 | 来源 | tarball SHA-256 |
| --- | --- | --- | --- |
| `@hatch/space-sdk` | 平台私有 | Muse Space 运行时（未发布 npm，CI 用 `scripts/sdk-type-shim.d.ts` + `tests/sdk-shim.ts` 替身） | —（平台分发） |
| `lottie-web` | 5.12.2 | npm 公共包 `lottie-web@5.12.2`（运行时走 CDN 按需加载，源码不 import 本体） | `8600b50a5cecc3d327f32e62f744812f4dbe9279469280117d7e64f59fb343c2` |
| `lucide-react` | 0.469.0 | npm 公共包 `lucide-react@0.469.0`（CI gate-deps composite 同版本 npm pack） | `130402c67cfb3e81d065c4318a0d01561e075e20cc5056bc98bd86ea570b7150` |

新机器复现路径：`lucide-react`/`lottie-web` 按上表版本从
npm 装；`@hatch/space-sdk` 只能在 Muse Space 运行时获得，
仓外克隆跑门禁走 shim（CI 即此路径）。tarball 本体
（约 7MB）未 vendor 进仓：脚手架重写 package.json 使相对
路径 vendor 无法在 Space 构建中存活，待平台支持相对
file: 或私有 registry 后再迁。
