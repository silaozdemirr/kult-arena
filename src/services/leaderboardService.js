import { supabase } from './supabaseClient'

export async function saveLeaderboardScore({ playerName, category, score, title }) {
  const { error } = await supabase.from('leaderboard').insert({
    player_name: playerName,
    category,
    score,
    title,
  })
  if (error) throw error
}

export async function getTopLeaderboardScores(category = null) {
  let query = supabase
    .from('leaderboard')
    .select('id, player_name, category, score, title, created_at')
    .order('score', { ascending: false })
    .limit(10)
  if (category) query = query.eq('category', category)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}
