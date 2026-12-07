// OGP 画像（next/og の ImageResponse）用に、使う文字だけの日本語フォントを Google Fonts から読む
export async function loadJapaneseFont(text: string) {
  const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@700;900&text=${encodeURIComponent(text)}`
  const css = await (await fetch(cssUrl)).text()
  const blocks = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?src: url\(([^)]+)\) format\('(?:opentype|truetype)'\)/g)]
  const fonts = await Promise.all(
    blocks.map(async ([, weight, url]) => {
      const res = await fetch(url)
      return { weight: Number(weight) as 700 | 900, data: await res.arrayBuffer() }
    })
  )
  return fonts
}
