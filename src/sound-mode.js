export function isSilentMode({ silent = '', search = '' } = {}) {
  return silent === 'true' || new URLSearchParams(search).has('silent')
}
