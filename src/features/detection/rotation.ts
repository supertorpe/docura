import type { Quad } from './types';

export function rotateQuad(
  quad: Quad,
  width: number,
  height: number,
  direction: 'cw' | 'ccw'
): { quad: Quad; width: number; height: number } {
  const rotatedQuad = quad.map((point) => {
    if (direction === 'cw') {
      return { x: height - point.y, y: point.x };
    } else {
      return { x: point.y, y: width - point.x };
    }
  }) as unknown as Quad;

  // Shift corner order so the warped output follows the image rotation.
  // Position-only remap keeps corners on the same physical points but preserves
  // output orientation, which cancels out the user's rotation.
  const [p0, p1, p2, p3] = rotatedQuad
  const ordered = (direction === 'cw' ? [p3, p0, p1, p2] : [p1, p2, p3, p0]) as unknown as Quad

  return {
    quad: ordered,
    width: height,
    height: width,
  };
}

export async function rotateImageBlob(
  blob: Blob,
  direction: 'cw' | 'ccw'
): Promise<{ blob: Blob; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }

      if (direction === 'cw') {
        canvas.width = img.height;
        canvas.height = img.width;
        ctx.translate(canvas.width, 0);
        ctx.rotate(Math.PI / 2);
      } else {
        canvas.width = img.height;
        canvas.height = img.width;
        ctx.translate(0, canvas.height);
        ctx.rotate(-Math.PI / 2);
      }

      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);

      canvas.toBlob((rotatedBlob) => {
        if (!rotatedBlob) {
          reject(new Error('Could not create rotated blob'));
          return;
        }

        resolve({
          blob: rotatedBlob,
          width: canvas.width,
          height: canvas.height,
        });
      }, blob.type || 'image/png');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load image'));
    };

    img.src = url;
  });
}
