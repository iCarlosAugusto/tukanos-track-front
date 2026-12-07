// Tukanos: phone cameras produce photos of several megabytes. Documents stay readable at this size,
// and the upload stays quick on mobile data. Drawing on a canvas also applies the EXIF orientation,
// so a photo taken with the phone sideways is stored upright.

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported image type'));
    };
    image.src = url;
  });

export default async (file, { maxSize = 2048, quality = 0.88 } = {}) => {
  const image = await loadImage(file);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) {
    throw new Error('Unsupported image type');
  }
  const scale = Math.min(1, maxSize / Math.max(width, height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  // JPEG has no transparency: a transparent PNG would turn black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) {
    throw new Error('Unsupported image type');
  }
  return blob;
};
