/** "Export my data": everything the app holds for this person, as one JSON file. Nothing secret is stored, so nothing is left out. */
export function buildExport(state: unknown, account: { id: string; email: string } | null, photos: { id: string; image: string }[] = [], now = new Date()) {
  return {
    app: '$TRAT',
    format: 'trat-export-v1',
    exportedAt: now.toISOString(),
    account,
    note: 'Your saved app data: profile answers, businesses started, progress, chats, drafts, notes and settings. Usage counts kept on the server are tied to a scrambled ID and are not included; ask support for them.',
    data: state,
    /** The photos added as backgrounds, each as a JPEG in text form. */
    photos: photos.map(({ id, image }) => ({ id, image })),
  };
}

export function downloadJson(name: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
