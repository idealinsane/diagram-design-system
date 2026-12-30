// Optional export only. Rasterize the exact generated SVG, never rebuild a
// second layout in canvas. Scale is shared by every layer in a single export.
export async function rasterize(svg) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    // SVG image documents load embedded webfonts when painted. Attach the
    // image before drawing it to ensure its font faces participate in paint.
    document.body.append(image);
    await new Promise(requestAnimationFrame);
    const w = image.naturalWidth * 3,
      h = image.naturalHeight * 3;
    if (!w || !h || w > 32767 || h > 32767 || w * h > 48000000)
      throw Error('PNG is too large. Export SVG only or split the diagram.');
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, w, h);
    const data = canvas.toDataURL('image/png');
    if (!data.startsWith('data:image/png;base64,')) throw Error('Could not export PNG');
    return data.split(',')[1];
  } finally {
    image.remove();
    URL.revokeObjectURL(url);
  }
}
