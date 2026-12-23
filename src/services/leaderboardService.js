import { supabase } from './supabaseClient'

export async function saveLeaderboardScore({ playerId, username, categoryId, score, title, avatar = 'cat', weekKey, testInfo }) {
  const { error } = await supabase.from('leaderboard').upsert({
    player_id: playerId,
    username,
    player_name: username,
    category_id: categoryId,
    category: categoryId,
    score,
    title,
    avatar,
    week_key: weekKey,
    test_info: testInfo,
    created_at: new Date().toISOString(),
  }, { onConflict: 'player_id,category_id,week_key' })
  if (error) throw error
}

export async function updatePlayerLeaderboardProfile(playerId, username, avatar) {
  const { error } = await supabase.from('leaderboard')
    .update({ username, player_name: username, avatar })
    .eq('player_id', playerId)
  if (error) throw error
}

export async function getTopLeaderboardScores(category = null, weekKey) {
  let query = supabase
    .from('leaderboard')
    .select('id, player_id, username, player_name, category_id, category, score, title, avatar, week_key, test_info, created_at')
    .order('score', { ascending: false })
    .limit(10)
  if (category) query = query.eq('category_id', category)
  if (weekKey) query = query.eq('week_key', weekKey)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map((row) => ({ ...row, player_name: row.username || row.player_name, category: row.category_id || row.category }))
}
