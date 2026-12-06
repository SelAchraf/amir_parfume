import { useMemo, useRef } from "react";
import { catalog } from "~/services/admin";
import type { StagedImage, StagedImageKind } from "~/types/admin";

/**
 * The one picture of a category, brand or note that is being created (D-059).
 * The file is uploaded at once as a pending image; the create request sends its id and the server
 * attaches it. Replacing it, removing it or closing the form discards the previous upload.
 * Edit forms do not use this: there the entity's own image route saves the picture at once.
 */
export function usePendingImage(kind: StagedImageKind) {
  const pending = useRef<string | null>(null);
  return useMemo(() => {
    const discard = () => {
      const prev = pending.current;
      pending.current = null;
      if (prev) void catalog.discardStaged(prev);
    };
    return {
      /** Uploads `file` as the pending picture, in place of any previous one. */
      async stage(file: File): Promise<StagedImage | undefined> {
        const [img] = await catalog.stageImages(kind, [file]);
        discard();
        pending.current = img?.id ?? null;
        return img;
      },
      /** The id for the create request, if a picture was added. */
      id: () => pending.current ?? undefined,
      /** The create request attached it: forget it without deleting it. */
      attached: () => {
        pending.current = null;
      },
      /** Removed, or the form was closed without saving. */
      discard,
    };
  }, [kind]);
}
