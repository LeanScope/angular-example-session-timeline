import type { ResourceRow } from './recording-queries';
import { withPublicImages } from './repository-stimuli';
import { fromWebVtt } from './vtt-import';

/** As the server's export writes it: top-level `fileResources`, no `study`, no `mimeType`. */
const EXPORT = `WEBVTT
Runde

NOTE
\`\`\`yaml
title: Runde
timing: recorded
fileResources:
  - key: r_1
    name: "Stimulus material: Übersicht.png"
    resourceRef: Res-1
    fileRef: File-1
    start: 00:00:01.000
    end: 00:00:04.000
  - key: r_2
    name: "Stimulus material: Kampagne1.png"
    resourceRef: res-2
    fileRef: file-2
    start: 00:00:04.000
    end: 00:00:06.000
  - key: r_3
    name: "Stimulus material: Übersicht.png"
    resourceRef: res-1
    fileRef: file-1
    start: 00:00:05.000
    end: 00:00:08.000
actors:
  Maren:
    actorRef: mod-1
    moderator: true
  Ernst (19%):
    actorRef: p-ernst
\`\`\`

1
00:00:00.000 --> 00:00:02.000
<v Maren>Willkommen.

2
00:00:02.000 --> 00:00:08.000
<v Ernst (19%)>Danke.
`;

const resource = (guid: string, url: string | null, mimeType = 'image/png'): ResourceRow => ({
  guid,
  line: guid,
  image_: url ? { fullSizePublicUrl: url } : null,
  files_: [{ name: `${guid}.png`, mimeType }],
});

describe('withPublicImages', () => {
  const files = () => fromWebVtt(EXPORT).files;

  it('gives each stimulus its resource\'s public image URL and file MIME type, matched by guid in any case', () => {
    const loaded = withPublicImages(files(), [
      resource('res-1', 'https://media.example/1.png'),
      resource('RES-2', 'https://media.example/2.jpg', 'image/jpeg'),
    ]);
    expect(loaded.map((s) => [s.guid, s.mimeType, s.url])).toEqual([
      ['r_1', 'image/png', 'https://media.example/1.png'],
      ['r_2', 'image/jpeg', 'https://media.example/2.jpg'],
      ['r_3', 'image/png', 'https://media.example/1.png'],
    ]);
  });

  it('keeps a MIME type the manifest states', () => {
    const [first] = withPublicImages([{ ...files()[0], mimeType: 'image/webp' }], [resource('res-1', 'https://media.example/1.png')]);
    expect(first.mimeType).toBe('image/webp');
  });

  it('leaves out a stimulus whose resource is missing or has no image', () => {
    const loaded = withPublicImages(files(), [resource('res-1', 'https://media.example/1.png'), resource('res-2', null)]);
    expect(loaded.map((s) => s.guid)).toEqual(['r_1', 'r_3']);
  });

  it('keeps a stimulus that already has its URL', () => {
    const shown = { ...files()[1], url: 'https://media.example/known.png', mimeType: 'image/png' };
    expect(withPublicImages([shown], [])).toEqual([shown]);
  });
});
