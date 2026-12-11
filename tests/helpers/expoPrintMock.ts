let lastPrintedHtml = '';
let nextPdfUri = 'file:///tmp/finzera-mock-report.pdf';

export const __expoPrintMockState = {
  reset() {
    lastPrintedHtml = '';
    nextPdfUri = 'file:///tmp/finzera-mock-report.pdf';
  },
  getLastHtml() {
    return lastPrintedHtml;
  },
  setNextPdfUri(uri: string) {
    nextPdfUri = uri;
  },
};

export async function printToFileAsync(options?: {
  html?: string;
}): Promise<{ uri: string; numberOfPages: number }> {
  lastPrintedHtml = options?.html ?? '';
  return {
    uri: nextPdfUri,
    numberOfPages: 1,
  };
}

export async function printAsync(): Promise<void> {
  return undefined;
}
