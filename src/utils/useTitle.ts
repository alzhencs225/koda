import { useEffect } from 'react'

/** The name of the page in the browser tab, your history and bookmarks. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
