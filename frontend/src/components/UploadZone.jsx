import { useCallback, useState } from "react"

export default function UploadZone({ onUpload }) {
  const [dragging, setDragging] = useState(false)

  const handleFile = useCallback((file) => {
    if (file && file.type.startsWith("video/")) {
      onUpload(file)
    }
  }, [onUpload])

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    handleFile(file)
  }

  function onDragOver(e) {
    e.preventDefault()
    setDragging(true)
  }

  function onDragLeave() {
    setDragging(false)
  }

  function onInputChange(e) {
    handleFile(e.target.files[0])
  }

  return (
    <div
      className={`upload-zone ${dragging ? "upload-zone--dragging" : ""}`}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
    >
      <div className="upload-zone__icon">⛳</div>
      <p className="upload-zone__title">Drop a swing video here</p>
      <p className="upload-zone__sub">MP4, MOV, AVI — any common format</p>
      <label className="btn-primary">
        Browse files
        <input type="file" accept="video/*" onChange={onInputChange} style={{ display: "none" }} />
      </label>
    </div>
  )
}
