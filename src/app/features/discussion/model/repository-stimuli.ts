import { shownFileOf, type ResourceRow } from './recording-queries';
import type { Stimulus } from './study.model';

/**
 * The stimuli a recording keeps in its repository (`resourceRef`), each with its resource's public
 * image URL (❓Resources by guid: `image_.fullSizePublicUrl`, no Bearer needed). Returns only the
 * ones that have one; a stimulus that already has a `url` is kept as it is.
 *
 * The MIME type is the file's own: a stimulus the manifest gave none takes it from the resource's
 * file, one that states it keeps its own.
 */
export function withPublicImages(files: readonly Stimulus[], resources: readonly ResourceRow[]): Stimulus[] {
  const byGuid = new Map(resources.map((r) => [r.guid.trim().toLowerCase(), r]));
  return files.flatMap((s): Stimulus[] => {
    if (s.url) return [s];
    const file = shownFileOf(byGuid.get(s.resourceRef?.trim().toLowerCase() ?? ''));
    if (!file?.url) return [];
    return [{ ...s, url: file.url, mimeType: s.mimeType || file.mimeType }];
  });
}
