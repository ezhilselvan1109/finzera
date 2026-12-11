let sharingAvailable = true;
const sharedCalls: Array<{ uri: string; mimeType?: string; dialogTitle?: string }> = [];

export const __expoSharingMockState = {
  reset() {
    sharingAvailable = true;
    sharedCalls.length = 0;
  },
  setAvailable(v: boolean) {
    sharingAvailable = v;
  },
  getCalls() {
    return [...sharedCalls];
  },
};

export async function isAvailableAsync(): Promise<boolean> {
  return sharingAvailable;
}

export async function shareAsync(
  uri: string,
  options?: { mimeType?: string; dialogTitle?: string; UTI?: string }
): Promise<void> {
  sharedCalls.push({
    uri,
    mimeType: options?.mimeType,
    dialogTitle: options?.dialogTitle,
  });
}
