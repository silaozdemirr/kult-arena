import { scenarios, kirmiziCizgiCards, kimDahaCokCards, aileMeclisiCards, aileKimDahaCokCards, grupKimDahaCokCards } from '../data/mockData'
import { supabase } from './supabaseClient'

const demoRooms = new Map()
const makeCode = () => String(Math.floor(1000 + Math.random() * 9000))
const cardPools = { ok: scenarios, kirmizi: kirmiziCizgiCards, kim: kimDahaCokCards, aile_meclisi: aileMeclisiCards, aile_kim_daha_cok: aileKimDahaCokCards, grup_kim_daha_cok: grupKimDahaCokCards }
const groupModes = new Set(['aile_meclisi', 'aile_kim_daha_cok', 'grup_kim_daha_cok'])
const cardIds = (cards, mode = 'ok') => cards.map((card) => `${mode}:${cardPools[mode].indexOf(card)}`)
const cardsFromIds = (ids) => {
  const mode = String(ids[0] ?? 'ok:0').includes(':') ? String(ids[0]).split(':')[0] : 'ok'
  const pool = cardPools[mode] || scenarios
  return { mode, cards: ids.map((id) => pool[Number(String(id).split(':').at(-1))]).filter((card) => card !== undefined) }
}
const shuffledModeCards = (mode = 'ok') => [...(cardPools[mode] || scenarios)].sort(() => Math.random() - 0.5).slice(0, 10)
const normalizeRoom = (row) => {
  const ids = Array.isArray(row.question_ids) ? row.question_ids : []
  const decoded = cardsFromIds(ids)
  let cards = decoded.cards
  if (cards.length === 0) {
    console.warn('Oda soru destesi boş veya eşleşmedi; varsayılan OK/NOK destesine dönülüyor.', { code: row.code, question_ids: row.question_ids, matched: cards.length })
    cards = scenarios.slice(0, 10)
  }
  const roomMode = row.game_mode && row.game_mode !== 'ok' ? row.game_mode : decoded.mode
  return {
  code: row.code,
  host_name: row.host_name,
  guest_name: row.guest_name,
  hostName: row.host_name,
  guestName: row.guest_name,
  players: [
    { id: 'host', name: row.host_name || 'Oyuncu 1', answers: row.host_answers || [] },
    ...(row.guest_name ? [{ id: 'guest', name: row.guest_name, answers: row.guest_answers || [] }] : []),
  ],
  host_answers: row.host_answers || [],
  guest_answers: row.guest_answers || [],
  question_ids: ids.map(String),
  mode: roomMode,
  game_mode: roomMode,
  max_players: row.max_players ?? 2,
  participants: Array.isArray(row.participants) ? row.participants : [],
  cards,
  current_card: row.current_card ?? 0,
  status: row.status,
  round: row.round ?? 1,
  p1_rematch: row.p1_rematch === true,
  p2_rematch: row.p2_rematch === true,
  demo: false,
  }
}

export async function createRoom(playerName = 'Oyuncu 1', mode = 'ok') {
  const cards = shuffledModeCards(mode)
  const multiplayer = groupModes.has(mode)
  const hostId = multiplayer ? crypto.randomUUID() : 'host'
  let code = makeCode()
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { data: existing, error: lookupError } = await supabase.from('rooms').select('code').eq('code', code).maybeSingle()
    if (lookupError) throw lookupError
    if (!existing) break
    code = makeCode()
  }
  const { data, error } = await supabase.from('rooms').insert({
    code,
    host_name: playerName,
    guest_name: null,
    game_mode: mode,
    max_players: multiplayer ? 10 : 2,
    participants: multiplayer ? [{ id: hostId, name: playerName, answers: [], rematch: false }] : [],
    current_card: 0,
    question_ids: cardIds(cards, mode),
    host_answers: [],
    guest_answers: [],
    status: 'waiting',
  }).select('*').single()
  if (error) throw error
  return { ...normalizeRoom(data), playerId: hostId }
}

export async function joinRoom(code, guestName = 'Oyuncu 2') {
  const current = await getRoom(code)
  if (!current) throw new Error('Oda bulunamadı.')
  if (groupModes.has(current.game_mode || current.mode)) {
    const playerId = crypto.randomUUID()
    const { data, error } = await supabase.rpc('join_group_room', { p_code: String(code), p_name: guestName || 'Oyuncu', p_player_id: playerId })
    if (error) throw error
    return { ...normalizeRoom(data), playerId }
  }
  const { data, error } = await supabase.from('rooms')
    .update({ guest_name: guestName || 'Oyuncu 2', status: 'playing' })
    .eq('code', String(code))
    .select()
    .single()
  if (error) throw error
  return { ...normalizeRoom(data), playerId: 'guest' }
}

export async function startGroupRoom(code, playerId) {
  const { data, error } = await supabase.rpc('start_group_room', { p_code: String(code), p_player_id: playerId })
  if (error) throw error
  return normalizeRoom(data)
}

export async function requestRoomRematch(code, playerId) {
  const currentRoom = await getRoom(code)
  if (!currentRoom) throw new Error('Oda bulunamadı.')
  if (groupModes.has(currentRoom.game_mode || currentRoom.mode)) {
    const { data, error } = await supabase.rpc('request_group_room_rematch', { p_code: String(code), p_player_id: playerId, p_round: currentRoom.round })
    if (error) throw error
    const updated = normalizeRoom(data)
    if (updated.participants.length && updated.participants.every((player) => player.rematch)) return replayRoom(code, updated.round)
    return updated
  }
  const field = playerId === 'guest' ? 'p2_rematch' : 'p1_rematch'
  const room = currentRoom
  if (!room) throw new Error('Oda bulunamadı.')
  if (room.demo) return { ...room, [field]: true }
  const { data, error } = await supabase.from('rooms').update({ [field]: true }).eq('code', String(code)).select('*').single()
  if (error) throw error
  const updated = normalizeRoom(data)
  if (updated.p1_rematch && updated.p2_rematch) return replayRoom(code, updated.round)
  return updated
}

export async function replayRoom(code, expectedRound) {
  const currentRoom = await getRoom(code)
  const cards = shuffledModeCards(currentRoom?.mode || 'ok')
  if (!currentRoom) throw new Error('Oda bulunamadı.')
  if (expectedRound !== undefined && currentRoom.round !== expectedRound) return currentRoom
  const multiplayer = groupModes.has(currentRoom.game_mode || currentRoom.mode)
  if (!currentRoom.demo && multiplayer && !currentRoom.participants.every((player) => player.rematch)) return currentRoom
  if (!currentRoom.demo && !multiplayer && (!currentRoom.p1_rematch || !currentRoom.p2_rematch)) return currentRoom
  const round = (currentRoom.round || 1) + 1
  if (multiplayer && !currentRoom.demo) {
    const { data, error } = await supabase.rpc('start_group_room_rematch', {
      p_code: String(code), p_round: currentRoom.round, p_question_ids: cardIds(cards, currentRoom.game_mode || currentRoom.mode),
    })
    if (error) throw error
    return normalizeRoom(data)
  }
  if (currentRoom.demo) {
    const updated = { ...currentRoom, question_ids: cardIds(cards, currentRoom.mode || 'ok'), host_answers: [], guest_answers: [], p1_rematch: false, p2_rematch: false, current_card: 0, cards, round, status: 'playing' }
    demoRooms.set(String(code), updated)
    return updated
  }
  const { data, error } = await supabase.from('rooms').update({
    question_ids: cardIds(cards, currentRoom.mode || 'ok'), host_answers: [], guest_answers: [], current_card: 0,
    p1_rematch: false, p2_rematch: false, round, status: 'playing', updated_at: new Date().toISOString(),
  }).eq('code', String(code)).eq('round', currentRoom.round).eq('p1_rematch', true).eq('p2_rematch', true).select('*').maybeSingle()
  if (error) throw error
  return data ? normalizeRoom(data) : (await getRoom(code)) || currentRoom
}

export function startDemoRoom(mode = 'ok') {
  const code = makeCode()
  const cards = shuffledModeCards(mode)
  const room = {
    code, host_name: 'Sen', guest_name: 'Arkadaşın', hostName: 'Sen', guestName: 'Arkadaşın',
    players: [{ id: 'host', name: 'Sen', answers: [] }, { id: 'guest', name: 'Arkadaşın', answers: [] }],
    host_answers: [], guest_answers: [], cards, question_ids: cardIds(cards, mode), mode, current_card: 0, status: 'playing', demo: true,
  }
  demoRooms.set(code, room)
  return { ...room, playerId: 'host' }
}

export async function submitAnswer(code, playerId, answer, step) {
  const room = await getRoom(code)
  if (!room) throw new Error('Oda bulunamadı.')
  if (groupModes.has(room.game_mode || room.mode) && !room.demo) {
    const { data, error } = await supabase.rpc('submit_group_room_answer', {
      p_code: String(code), p_player_id: playerId, p_answer: answer, p_index: step, p_round: room.round,
    })
    if (error) throw error
    return normalizeRoom(data)
  }
  const totalCards = room.cards.length
  const field = playerId === 'host' ? 'host_answers' : 'guest_answers'
  const opponentField = playerId === 'host' ? 'guest_answers' : 'host_answers'
  const questionIndex = room[field].length
  if (step !== questionIndex) throw new Error('Oda sorusu güncellendi. Güncel soruda tekrar cevap ver.')
  const answers = [...(room[field] || [])]
  if (answers.length > questionIndex) return room
  answers.push(answer)
  if (room.demo) {
    const updated = { ...room, [field]: answers, players: room.players.map((player) => player.id === playerId ? { ...player, answers } : player) }
    if (updated.host_answers.length >= totalCards && updated.guest_answers.length >= totalCards) updated.status = 'finished'
    demoRooms.set(String(code), updated)
    return updated
  }
  const { data, error } = await supabase.from('rooms').update({ [field]: answers }).eq('code', String(code)).select('*').single()
  if (error) throw error
  let updatedRoom = normalizeRoom(data)
  if (updatedRoom.host_answers.length >= totalCards && updatedRoom.guest_answers.length >= totalCards) {
    const { data: finishedRoom, error: finishError } = await supabase.from('rooms').update({ status: 'finished' }).eq('code', String(code)).select('*').single()
    if (finishError) throw finishError
    updatedRoom = normalizeRoom(finishedRoom)
  }
  // The other answer may have arrived while this player's update was in flight.
  // Refetch so callers immediately see the latest shared progress when possible.
  if (updatedRoom[opponentField].length !== updatedRoom[field].length) return updatedRoom
  return (await getRoom(code)) || updatedRoom
}

export async function getRoom(code) {
  if (demoRooms.has(String(code))) return demoRooms.get(String(code))
  const { data, error } = await supabase.from('rooms').select('*').eq('code', String(code)).maybeSingle()
  if (error) throw error
  return data ? normalizeRoom(data) : null
}

export function subscribeToRoom(code, onUpdate) {
  const channel = supabase.channel(`room:${code}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `code=eq.${code}` }, (payload) => onUpdate(normalizeRoom(payload.new)))
    .subscribe()
  return () => supabase.removeChannel(channel)
}
