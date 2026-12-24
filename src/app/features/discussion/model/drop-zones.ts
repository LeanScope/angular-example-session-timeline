/** Where a document was dropped: the input slot of the discussion choreo it answers. */
export type DropZone = 'study-brief' | 'interview-guide' | 'screener' | 'stimulus';

export const ZONE_LABEL: Record<DropZone, string> = {
  'study-brief': 'Angebot',
  'interview-guide': 'Leitfaden',
  screener: 'Screener',
  stimulus: 'Stimulus',
};

export type DocumentState = 'uploading' | 'reading' | 'done' | 'error';

/** A document handed to the session: its status line. */
export interface DocumentJob {
  id: number;
  zone: DropZone;
  fileNames: string[];
  state: DocumentState;
  /** The latest progress line, or the error. */
  message: string;
}
