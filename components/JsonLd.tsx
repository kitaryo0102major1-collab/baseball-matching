// 構造化データ（JSON-LD）の <script>。チーム名など利用者が入力した文字を含むので、
// 「</script>」で閉じられないよう < をエスケープする（JSON としては同じ値）
export default function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
