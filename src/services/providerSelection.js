// VidSrc.fyi can return a healthy outer page while its nested player rejects embedding.
export function canAutoSelectProvider(key) {
  return key !== 'vidsrcfyi';
}
