/**
 * Rasterises a chart's `<svg>` to a PNG download, without a screenshot library.
 *
 * Recharts renders plain SVG, so the element can be serialised, painted onto a
 * canvas and exported. Two details matter: the SVG needs explicit width/height
 * attributes (a percentage width produces a 0-wide bitmap), and a background
 * must be filled in because SVG transparency would otherwise become a black
 * rectangle in some viewers.
 */
export async function exportSvgAsPng(
  container: HTMLElement | null,
  fileName: string,
  backgroundColor: string,
): Promise<void> {
  const source = container?.querySelector('svg');
  if (!source) throw new Error('No chart found to export.');

  const bounds = source.getBoundingClientRect();
  const width = Math.max(1, Math.round(bounds.width));
  const height = Math.max(1, Math.round(bounds.height));

  const clone = source.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const markup = new XMLSerializer().serializeToString(clone);
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

  const image = new Image();
  image.decoding = 'sync';

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not rasterise the chart.'));
    image.src = svgUrl;
  });

  // 2× for a crisp export on high-density displays.
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable in this browser.');

  context.scale(scale, scale);
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not encode the PNG.');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  link.click();

  // Revoking immediately can cancel the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
