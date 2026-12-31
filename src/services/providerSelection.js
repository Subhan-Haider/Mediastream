// VidSrc.fyi can return a healthy outer page while its nested player rejects embedding.
export function canAutoSelectProvider(key, resumeTime = 0) {
  return key !== 'vidsrcfyi' && (key !== 'vidsrcto' || resumeTime <= 5);
}
