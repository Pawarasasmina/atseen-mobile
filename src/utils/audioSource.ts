// Device recordings must stay local; only server media paths need the API origin.
export function audioSourceUri(uri: string, resolveRemote: (value: string) => string): string {
  return /^(?:file|content|blob|data):/i.test(uri) ? uri : resolveRemote(uri);
}
