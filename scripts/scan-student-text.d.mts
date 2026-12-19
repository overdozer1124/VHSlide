export type ScanHit = {
  file: string;
  line: number;
  text: string;
  owner: string;
  /** Only read out by screen readers (aria-* / alt / sr-only). */
  a11y: boolean;
};
export const STUDENT_FILES: string[];
export function scanSource(file: string, source: string): ScanHit[];
export function scanStudentFiles(files?: string[]): ScanHit[];
