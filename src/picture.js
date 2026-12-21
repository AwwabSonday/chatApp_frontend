// Returns a photo as a JPEG in base64, at most `max` pixels wide and high.
// With `square`, the middle is cut out and always fills max by max.
export async function shrink(file, max, square) {
  const photo = await createImageBitmap(file)
  const side = Math.min(photo.width, photo.height)
  const [width, height] = square ? [side, side] : [photo.width, photo.height]
  const scale = square ? max / side : Math.min(1, max / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const brush = canvas.getContext('2d')
  brush.fillStyle = '#ede4d4' // behind see-through pictures
  brush.fillRect(0, 0, canvas.width, canvas.height)
  brush.imageSmoothingQuality = 'high'
  brush.drawImage(photo, (photo.width - width) / 2, (photo.height - height) / 2, width, height, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
}

export const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, type: file.type, data: reader.result.split(',')[1] })
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
