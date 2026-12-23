import { supabase } from './supabaseClient'

export async function saveLeaderboardScore({ playerName, category, score, title, avatar = 'cat', weekKey }) {
  const { error } = await supabase.from('leaderboard').insert({
    player_name: playerName,
    category,
    score,
    title,
    avatar,
    week_key: weekKey,
  })
  if (error) throw error
}

export async function getTopLeaderboardScores(category = null, weekKey) {
  let query = supabase
    .from('leaderboard')
    .select('id, player_name, category, score, title, avatar, week_key, created_at')
    .order('score', { ascending: false })
    .limit(10)
  if (category) query = query.eq('category', category)
  if (weekKey) query = query.eq('week_key', weekKey)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}
