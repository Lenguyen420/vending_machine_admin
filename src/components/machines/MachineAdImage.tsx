import { useState } from 'react'
import './MachineAdImage.css'

export function MachineAdImage({ src, showError = false }: { src: string; showError?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return showError ? <p role="status">Không tải được ảnh. Hãy kiểm tra đường dẫn ảnh HTTPS.</p> : null
  }
  return (
    <img
      className="machine-ad-image"
      src={src}
      alt="Ảnh quảng cáo trên máy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}
