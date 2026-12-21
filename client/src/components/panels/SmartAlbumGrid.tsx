// Smart album grid （智能相册): picture cards shelved by
import { albumSummary, type SmartAlbum } from "../../lib/smart-album";
import type { NodeMap } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { TileButton } from "../ui/Button";

export function SmartAlbumGrid(props: {
  albums: SmartAlbum[];
  nodeById: NodeMap;
  onPick: (album: SmartAlbum) => void;
}) {
  if (props.albums.length === 0) {
    return (
      <p className="px-3 py-6 text-center text-xs leading-relaxed text-dim">
        {albumSummary(props.albums)}
      </p>
    );
  }
  return (
    <div aria-label={`智能相册：${albumSummary(props.albums)}`} className="px-1.5 py-1">
      <p className="px-1.5 pb-1.5 text-xs font-medium text-dim">
        {albumSummary(props.albums)}，点相册只看里面的图
      </p>
      <div className="grid grid-cols-2 gap-2">
        {props.albums.map((album) => (
          <TileButton
            key={album.key}
            aria-label={`打开智能相册「${album.label}」，共 ${album.count} 张图片`}
            onClick={() => props.onPick(album)}
            variant="surface" className="min-w-0 rounded-card p-1.5"
          >
            <span className="grid grid-cols-2 gap-1 overflow-hidden rounded-xl">
              {album.coverIds.map((id) => {
                const node = props.nodeById.get(id);
                return (
                  <SafeImage
                    key={id}
                    src={node?.thumbUrl ?? node?.imageUrl ?? ""}
                    alt=""
                    compact
                    className="aspect-square w-full object-cover"
                  />
                );
              })}
              {album.coverIds.length < 4 &&
                Array.from({ length: 4 - album.coverIds.length }).map((_, i) => (
                  <span
                    key={`pad-${i}`}
                    aria-hidden="true"
                    className="aspect-square w-full bg-surface"
                  />
                ))}
            </span>
            <span className="flex items-baseline justify-between gap-1 px-1 pb-0.5 pt-1.5">
              <span className="truncate text-label font-semibold" title={album.label} data-tooltip-text={album.label}>{album.label}</span>
              <span className="shrink-0 text-xs text-dim">{album.count} 张</span>
            </span>
          </TileButton>
        ))}
      </div>
    </div>
  );
}
