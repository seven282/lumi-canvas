// Copy-honesty gate (review11, moved from tests): in-canvas
// generation is text-only, so user-visible copy must never
// imply face-locking or a numeric weight reaching the model.
// ComfyUI adapter parameters really apply after export and
// their copy says so; the banned phrases below are the
// misleading claims, scanned over client+server source and
// the README on every lint run.
const BANNED = [
  "带参考图", "已带参考", "锁定长相", "锁定同一", "锁人物",
  "锁身份", "锁定身份", "锁定主体", "保证每次都是",
  "保证每集都是", "参考图权重", "风格参考权重", "参考权重与",
  "保持主体、构图、姿势不变", "生成时必须遵守", "挂参考图可锁定",
];

/** @param {{srcFiles:string[],readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkCopyHonesty({ srcFiles, readSrc, fail }) {
  for (const file of [...srcFiles, "README.md"]) {
    const text = readSrc(file);
    for (const phrase of BANNED) {
      if (text.includes(phrase)) {
        fail(file, 0, "copy-honesty",
          `含误导说法「${phrase}」：画布内生成只收文字，参考图转文字描述、不能锁脸`);
      }
    }
  }
}
