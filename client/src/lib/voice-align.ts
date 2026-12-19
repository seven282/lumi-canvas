// Voice-over alignment + shot duration suggestion （配音对齐 /
// 镜头时长建议， v1.2.3). A shot's duration has three witnesses:
// the dialogue text (estimated speech time), the linked voice
// audio (its real length), and whatever duration is typed today.
// The suggestion trusts the recording first, the estimate second,
// and always leaves a breath of head/tail room so the cut does
// not clip the line. Pure logic over video.ts estimates.
import { estimateSpeechSeconds } from "./video";

export interface VoiceAlignment {
  /** aligned | audio-longer | audio-shorter | no-audio | no-shot */
  level: "aligned" | "audio-longer" | "audio-shorter" | "no-audio" | "no-shot";
  /** Signed seconds the audio overruns (+) or leaves spare (-). */
  deltaSec: number;
  hint: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Compare a shot's duration with its linked voice audio. Within
 *  half a second either way counts as aligned — tighter than
 *  that is frame-chasing a planning number. */
export function voiceAlignment(
  shotSec: number,
  audioSec: number,
): VoiceAlignment {
  if (!(audioSec > 0)) {
    return {
      level: "no-audio",
      deltaSec: 0,
      hint: "还没连配音音频，连上后这里会对齐时长",
    };
  }
  if (!(shotSec > 0)) {
    return {
      level: "no-shot",
      deltaSec: round1(audioSec),
      hint: `配音 ${round1(audioSec)} 秒，镜头还没定时长`,
    };
  }
  const delta = round1(audioSec - shotSec);
  if (Math.abs(delta) <= 0.5) {
    return {
      level: "aligned",
      deltaSec: delta,
      hint: `配音 ${round1(audioSec)} 秒与镜头 ${round1(shotSec)} 秒对齐`,
    };
  }
  if (delta > 0) {
    return {
      level: "audio-longer",
      deltaSec: delta,
      hint: `配音比镜头长 ${delta} 秒：加时长或剪配音，不然台词被切`,
    };
  }
  return {
    level: "audio-shorter",
    deltaSec: delta,
    hint: `配音比镜头短 ${Math.abs(delta)} 秒：留白做停顿，或缩短镜头`,
  };
}

export interface DurationSuggestion {
  /** Suggested shot duration in whole seconds (0 = no basis). */
  sec: number;
  /** Which witness the suggestion came from. */
  basis: "audio" | "dialogue" | "none";
  hint: string;
}

/** Suggested duration: linked audio + 0.6s of head/tail room,
 *  else estimated speech + 0.8s, rounded up to whole seconds
 *  (video models take whole-second durations), minimum 2s. */
export function suggestedShotDuration(input: {
  dialogue?: string;
  audioSec?: number;
}): DurationSuggestion {
  const audioSec = input.audioSec ?? 0;
  if (audioSec > 0) {
    const sec = Math.max(2, Math.ceil(audioSec + 0.6));
    return {
      sec,
      basis: "audio",
      hint: `按配音 ${round1(audioSec)} 秒 + 气口，建议 ${sec} 秒`,
    };
  }
  const speechSec = estimateSpeechSeconds(input.dialogue ?? "");
  if (speechSec > 0) {
    const sec = Math.max(2, Math.ceil(speechSec + 0.8));
    return {
      sec,
      basis: "dialogue",
      hint: `台词约说 ${speechSec} 秒 + 气口，建议 ${sec} 秒`,
    };
  }
  return { sec: 0, basis: "none", hint: "写台词或连配音后给出时长建议" };
}
