import { pageMetadata } from '@/lib/seo'
import { redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import TeamForm from '@/components/TeamForm'
import TeamDeleteSection from '@/components/TeamDeleteSection'

export const metadata = pageMetadata({ title: 'チーム情報の編集', path: '/mypage/team', noindex: true })

export default async function MyTeamEditPage() {
  const { supabase, selectedTeam } = await requireMyTeams()
  if (!selectedTeam) redirect('/mypage/team/new')

  // 成績を公開するときの確認用に、表示名が本名と同じ選手を数える
  const { data: players } = await supabase.from('players').select('display_name, real_name').eq('team_id', selectedTeam.id)
  const sameNamePlayers = ((players ?? []) as { display_name: string; real_name: string | null }[]).filter(
    (p) => !!p.real_name && p.real_name.replace(/\s/g, '') === p.display_name.replace(/\s/g, '')
  ).length

  return (
    <TeamForm key={selectedTeam.id} initialTeam={selectedTeam} cancelHref="/mypage" sameNamePlayers={sameNamePlayers}>
      <TeamDeleteSection teamId={selectedTeam.id} teamName={selectedTeam.name} />
    </TeamForm>
  )
}
