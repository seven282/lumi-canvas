// Printable shot list （镜头清单打印版， v1.2.9): a standalone HTML
// file with print CSS — open it, print or save as PDF. Thumbnails
// are embedded as data URLs by the caller when available; every
// user string is escaped before it lands in the markup.
import { dialogueChars } from "./dialogue-stats";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PrintShot {
  seq: string;
  title: string;
  scene: string;
  action: string;
  camera: string;
  dialogue: string;
  sound: string;
  duration: string;
  status: string;
  thumbDataUrl?: string | null;
}

export function buildShotListHtml(
  projectName: string,
  shots: PrintShot[],
  dateLabel: string,
): string {
  const totalChars = shots.reduce((sum, s) => sum + dialogueChars(s.dialogue), 0);
  const rows = shots
    .map(
      (s) => `<tr>
<td class="seq">${escapeHtml(s.seq)}</td>
<td class="thumb">${s.thumbDataUrl ? `<img alt="" src="${s.thumbDataUrl}">` : "<span class=\"noimg\">无图</span>"}</td>
<td><strong>${escapeHtml(s.title || "未命名镜头")}</strong>${s.status ? `<span class="status">${escapeHtml(s.status)}</span>` : ""}
${s.scene ? `<div>场景：${escapeHtml(s.scene)}</div>` : ""}
${s.action ? `<div>动作：${escapeHtml(s.action)}</div>` : ""}
${s.camera ? `<div>镜头：${escapeHtml(s.camera)}</div>` : ""}</td>
<td>${escapeHtml(s.dialogue)}${s.dialogue ? `<div class="meta">${dialogueChars(s.dialogue)} 字</div>` : ""}</td>
<td>${escapeHtml(s.sound)}</td>
<td class="dur">${escapeHtml(s.duration)}</td>
</tr>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${escapeHtml(projectName)} · 镜头清单</title>
<style>
body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#1c1c1e;margin:32px;}
h1{font-size:22px;margin:0 0 4px;}
.meta{color:#6e6e73;font-size:12px;}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px;}
th,td{border:1px solid #d1d1d6;padding:8px;vertical-align:top;text-align:left;}
th{background:#f2f2f7;}
.seq{font-weight:700;white-space:nowrap;}
.thumb{width:120px;}
.thumb img{width:120px;height:80px;object-fit:cover;border-radius:6px;display:block;}
.noimg{color:#aeaeb2;}
.status{margin-left:8px;padding:1px 8px;border-radius:999px;background:#f2f2f7;font-size:11px;}
.dur{white-space:nowrap;}
@media print{body{margin:12mm;}tr{break-inside:avoid;}}
</style>
</head>
<body>
<h1>${escapeHtml(projectName)} · 镜头清单</h1>
<p class="meta">${escapeHtml(dateLabel)} · 共 ${shots.length} 镜 · 台词 ${totalChars} 字</p>
<table>
<thead><tr><th>镜号</th><th>画面</th><th>内容</th><th>台词</th><th>声音</th><th>时长</th></tr></thead>
<tbody>
${rows || '<tr><td colspan="6">还没有镜头</td></tr>'}
</tbody>
</table>
</body>
</html>
`;
}
