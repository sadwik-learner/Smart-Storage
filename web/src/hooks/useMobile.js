import { useState, useEffect } from 'react'
export function useMobile() {
  const [mobile, setMobile] = useState(() => matchMedia('(max-width:1050px)').matches)
  useEffect(() => {
    const media = matchMedia('(max-width:1050px)')
    const change = () => setMobile(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return mobile
}
