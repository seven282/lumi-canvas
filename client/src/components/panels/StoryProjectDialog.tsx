// Story project dialog （一句话 AI 建项目， v1.2.8 split from
// GenerateDialogs): one synopsis in, a board of character and
// shot cards out. GenerateDialogs re-exports it so existing
// imports keep working.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Bot, Sparkles } from "lucide-react";
import { api } from "../../api";
import { Button, DialogHeader, DialogPanel, DialogShell, Input, Spinner, Textarea } from "../ui";
import { FIELDS } from "../../lib/fields";

export function StoryProjectDialog(props: {
  onClose: () => void;
  showNotice: (t: string) => void;
  onCreated: (id: number, name: string, nodeCount: number) => void;
}) {
  const [story, setStory] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [storyError, setStoryError] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createProjectFromStory({ story: story.trim(), name: name.trim() }),
    onSuccess: ({ id, name: createdName, nodeCount }) =>
      props.onCreated(id, createdName, nodeCount),
    onError: (e) =>
      setError(
        e instanceof Error ? e.message : "AI 建项目失败，请再试一次",
      ),
  });
  const examples = [
    "一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它",
    "外卖员在除夕夜送最后一单，意外帮一家人团聚",
    "机器人管家学会做奶奶的拿手菜，家里人从嫌弃到感动",
  ];
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="一句话 AI 建项目" size="lg" scroll roomy maxHeight="88%">
        <DialogHeader
          title={<><Bot size={17} className="text-[var(--accent)]" />一句话 AI 建项目</>}
          onClose={props.onClose}
          closeLabel="关闭一句话建项目"
        />
        <label
          className="mt-4 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-input"
        >
          剧情梗概
        </label>
        <Textarea variant="bare" id="story-input" aria-label="剧情梗概" className="mt-1 w-full rounded-card border border-transparent bg-[var(--surface-2)] px-3.5 py-3 text-sm leading-relaxed outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]" rows={4} {...FIELDS.createProjectFromStory.story} value={story} onChange={(e) => {
            setStory(e.target.value);
            setError("");
            setStoryError("");
          }} error={storyError || undefined} placeholder="如：一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <Button variant="ghost" size="sm" className="text-[var(--dim)] hover:text-[var(--text)]"
              key={ex}
              aria-label={`用示例梗概：${ex}`}
              onClick={() => setStory(ex)}
            >
              {ex.slice(0, 18)}…
            </Button>
          ))}
        </div>
        <label
          className="mt-3 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-name"
        >
          项目名（可选）
        </label>
        <Input
          id="story-name"
          aria-label="项目名可选"
          className="mt-1"
          {...FIELDS.createProjectFromStory.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="如：小鹿雨夜送伞"
        />
        {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
        <Button variant="primary" className="mt-4 w-full"
          aria-label="AI 生成项目"
          disabled={create.isPending}
          onClick={() => {
            if (story.trim().length < 4) {
              setStoryError("梗概太短了，多写一点剧情再生成");
              return;
            }
            create.mutate();
          }}
        >
          {create.isPending ? (
            <>
              <Spinner size={17} />
              AI 正在拆人物和分镜，稍等…
            </>
          ) : (
            <>
              <Sparkles size={17} /> 生成人物与分镜项目
            </>
          )}
        </Button>
      </DialogPanel>
    </DialogShell>
  );
}
