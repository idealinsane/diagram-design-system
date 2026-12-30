// Render the exact SVG as a document, not as a detached Image. That provides
// access to its own FontFaceSet and lets Chromium wait for each embedded font.
export async function rasterize(browser,svg) {
  const root=svg.match(/^<svg\b[^>]*>/)?.[0];
  const dimension=key=>Math.round(Number(root?.match(new RegExp('\\b'+key+'="([0-9.]+)"'))?.[1]));
  const width=dimension('width'),height=dimension('height');
  if(!width||!height||width*3>32767||height*3>32767||width*height*9>48000000)
    throw Error('PNG is too large or SVG dimensions are invalid. Export SVG only or split the diagram.');
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:3});
  const url='https://dds-render.invalid/diagram.svg';
  try {
    await page.route('**/*',route=>route.request().url()===url
      ?route.fulfill({status:200,contentType:'image/svg+xml;charset=utf-8',body:svg})
      :route.abort());
    await page.goto(url,{waitUntil:'load'});
    await page.evaluate(async()=>{
      const svg=document.documentElement;
      if(svg.localName!=='svg')throw Error('Invalid SVG document');
      await Promise.all([...document.fonts].map(font=>font.load()));
      await document.fonts.ready;

    });
    return await page.screenshot({type:'png',omitBackground:true,scale:'device'});
  } finally {
    await page.close();
  }
}
