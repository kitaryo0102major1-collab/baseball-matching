'use client'

// 画面の下から出るシート（打席入力の「走者のプレー」「投手成績」「試合を終える」で共通）
export default function SheetFrame({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-[var(--surface)] rounded-t-2xl sm:rounded-2xl border border-[var(--line)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[var(--surface)] border-b border-[var(--line)] px-5 py-3 flex items-center justify-between">
          <p className="font-bold text-[var(--ink)]">{title}</p>
          <button type="button" onClick={onClose} className="text-sm text-[var(--ink-mute)] min-h-11 px-2">
            閉じる
          </button>
        </div>
        <div className="px-5 py-4 space-y-5">{children}</div>
      </div>
    </div>
  )
}
