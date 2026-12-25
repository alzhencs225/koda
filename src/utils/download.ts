/** koda's own files stay far below this. */
const MAX_FILE = 20_000_000

/** Reads a file you picked. Empty when it is unreadable or far too big. */
export const readFile = (file: File): Promise<string> =>
  file.size > MAX_FILE ? Promise.resolve('') : file.text().catch(() => '')

/** Hands the browser a file to save. Nothing leaves the computer. */
export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
