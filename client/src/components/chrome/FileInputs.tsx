// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type RefObject } from "react";

export function FileInputs(props: {
  audioInputRef: RefObject<HTMLInputElement | null>;
  batchInputRef: RefObject<HTMLInputElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  folderInputRef: RefObject<HTMLInputElement | null>;
  importFiles: (files: File[], origin?: { x: number; y: number; } | undefined) => Promise<void>;
  importInputRef: RefObject<HTMLInputElement | null>;
  lottieInputRef: RefObject<HTMLInputElement | null>;
  onAudioChosen: (file: File, opts?: { spot?: { x: number; y: number; } | undefined; quiet?: boolean | undefined; } | undefined) => Promise<boolean>;
  onFileChosen: (file: File, opts?: { spot?: { x: number; y: number; } | undefined; quiet?: boolean | undefined; } | undefined) => Promise<boolean>;
  onImportFile: (file: File) => Promise<void>;
  onLottieChosen: (file: File, opts?: { spot?: { x: number; y: number; } | undefined; quiet?: boolean | undefined; } | undefined) => Promise<boolean>;
}) {
  const {
    audioInputRef, batchInputRef, fileInputRef, folderInputRef, importFiles, importInputRef,
    lottieInputRef, onAudioChosen, onFileChosen, onImportFile, onLottieChosen,
  } = props;
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="选择参考图文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onFileChosen(file);
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm"
        aria-label="选择音频文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onAudioChosen(file);
        }}
      />
      <input
        ref={lottieInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择 Lottie JSON 动画文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onLottieChosen(file);
        }}
      />
      <input
        ref={batchInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm,.json,application/json"
        aria-label="批量选择要导入的图片音频或 Lottie 文件"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={(el) => {
          folderInputRef.current = el;
          // webkitdirectory is not in React's attribute types.
          if (el) el.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        aria-label="选择要导入的整个文件夹"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择要导入的项目 JSON 文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onImportFile(file);
        }}
      />
    </>
  );
}
