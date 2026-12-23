import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock3, Copy, Crown, Flame, Gamepad2, Heart, Medal, Music2, Pencil, Plus, Share2, Shield, Sparkles, Swords, Trophy, Users, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { categories, questions, dailyQuestions } from './data/mockData'
import { createRoom, getRoom, joinRoom, requestRoomRematch, startGroupRoom, submitAnswer, subscribeToRoom } from './services/roomService'
import { getTopLeaderboardScores, saveLeaderboardScore, updatePlayerLeaderboardProfile } from './services/leaderboardService'
import { playSoundEffect } from './services/soundService'
import './App.css'

const money = (value) => new Intl.NumberFormat('tr-TR').format(value)
const groupModes = new Set(['aile_meclisi', 'aile_kim_daha_cok', 'grup_kim_daha_cok'])
const roomModeOptions = [['ok', 'OK mu, NOK mu?', 'Gündelik durumlara ortak karar verin'], ['kirmizi', 'Kırmızı Çizgi', 'İlişkide sınırlar nerede başlıyor?'], ['kim', 'Kim Daha Çok?', 'Birbirinizi ne kadar iyi tanıyorsunuz?'], ['aile_meclisi', 'Aile Meclisi', 'Aileden herkes aynı masada'], ['aile_kim_daha_cok', 'Ailede Kim Daha Çok?', 'Aile üyeleri birbirine oy versin'], ['grup_kim_daha_cok', 'Arkadaş Grubu: Kim Daha Çok?', '10 kişiye kadar grup oylaması']]
const localDateKey = (date = new Date()) => date.toLocaleDateString('sv-SE')
const getOrCreatePlayerId = () => {
  const existing = localStorage.getItem('kult_player_id')
  if (existing) return existing
  const generated = globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const value = Math.floor(Math.random() * 16)
    return (character === 'x' ? value : (value & 0x3) | 0x8).toString(16)
  })
  localStorage.setItem('kult_player_id', generated)
  return generated
}
const avatars = [{ id: 'cat', label: 'Kedi', icon: '🐱' }, { id: 'rabbit', label: 'Tavşan', icon: '🐰' }, { id: 'fox', label: 'Tilki', icon: '🦊' }, { id: 'wolf', label: 'Kurt', icon: '🐺' }, { id: 'lion', label: 'Aslan', icon: '🦁' }, { id: 'panda', label: 'Panda', icon: '🐼' }, { id: 'owl', label: 'Baykuş', icon: '🦉' }, { id: 'dragon', label: 'Ejderha', icon: '🐉' }, { id: 'bear', label: 'Ayı', icon: '🐻' }, { id: 'dog', label: 'Köpek', icon: '🐶' }, { id: 'eagle', label: 'Şahin', icon: '🦅' }, { id: 'crow', label: 'Karga', icon: '🐦‍⬛' }]
const getWeekKey = (date = new Date()) => {
  const value = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1))
  return `${value.getUTCFullYear()}-W${String(Math.ceil((((value - yearStart) / 86400000) + 1) / 7)).padStart(2, '0')}`
}

const rankTiers = {
  kv: ['BARON', 'KONSEY ÜYESİ', 'ÇIRAK / MEMATİ’NİN YANINDA', 'YENİ BAŞLAYAN'],
  ezel: ['DAYI', 'RAMİZ’İN SAĞ KOLU', 'KERPETENİN YANI', 'YOLUN BAŞINDA'],
  football: ['TRİBÜN KRALI', 'KAPTAN', 'İLK 11', 'YEDEK KULÜBESİ'],
  history: ['SULTAN', 'SANCAK BEYİ', 'SERDAR', 'ACEMİ OCAĞI'],
  music: ['SAHNE YILDIZI', 'HEADLINER', 'YÜKSELEN SES', 'BACKSTAGE'],
  yeni_diziler: ['Dizi Profesörü', 'Prime Time Kralı', 'Binge Watcher', 'Fragman İzleyicisi'],
  muzik_guncel: ['Prodüktör', 'Playlist Kurdu', 'Kulaklık Bağımlısı', 'Radyo Dinleyicisi'],
  guncel_viral: ['Gündem Belirleyici', 'Trend Avcısı', 'Keşfet Gezgini', 'İnterneti Yeni Açtı'],
}

const getRankForAccuracy = (categoryId, accuracy) => {
  const tiers = rankTiers[categoryId] || ['USTA', 'UZMAN', 'YÜKSELEN', 'YENİ BAŞLAYAN']
  if (accuracy === 100) return tiers[0]
  if (accuracy >= 75) return tiers[1]
  if (accuracy >= 40) return tiers[2]
  return tiers[3]
}

const readProfileName = () => {
  try {
    const profile = JSON.parse(localStorage.getItem('kult_arena_profile') || '{}')
    return typeof profile.name === 'string' ? profile.name : localStorage.getItem('kult-player-name') || ''
  } catch {
    return localStorage.getItem('kult-player-name') || ''
  }
}
const readProfile = () => {
  try { return JSON.parse(localStorage.getItem('kult_arena_profile') || '{}') } catch { return {} }
}

function RoomResultPanel({ room, result, totalCards, onReplay, onHome }) {
  const mode = room.mode || 'ok'
  const answerLabel = (value) => mode === 'kim' ? (value ? 'BEN' : 'SEN') : mode === 'kirmizi' ? (value ? 'KIRMIZI ÇİZGİ' : 'OLABİLİR') : (value ? 'OK' : 'NOK')
  const hostAnswers = room.host_answers || []
  const guestAnswers = room.guest_answers || []
  const hostOk = hostAnswers.filter((value) => value === true).length
  const guestOk = guestAnswers.filter((value) => value === true).length
  const hostNok = hostAnswers.length - hostOk
  const guestNok = guestAnswers.length - guestOk
  const totalOk = hostOk + guestOk
  const totalNok = hostNok + guestNok
  const bothMostlyNok = hostNok > hostOk && guestNok > guestOk
  const bothSame = result.percent === 100
  const title = bothSame && bothMostlyNok
    ? 'Kırmızı çizgileriniz birebir aynı!'
    : bothMostlyNok
      ? 'İkiniz de net sınırlar çiziyorsunuz.'
      : bothSame
        ? 'Aynı frekanstasınız.'
        : result.percent >= 80
          ? 'Aynı frekanstasınız.'
          : result.percent >= 50
            ? 'Orta yolu bulursunuz.'
            : 'Konu biraz karışık…'
  const modeTitle = mode === 'kim'
    ? (bothSame ? 'Tam isabet! Aynı kişiyi seçtiniz.' : 'Anlaşamadınız! Bakalım kim haklı?')
    : mode === 'kirmizi'
      ? (bothSame ? 'Kırmızı çizgileriniz örtüşüyor.' : 'Bazı sınırlarınız farklı yerde.')
      : title
  const hostName = room.players?.[0]?.name || 'Oyuncu 1'
  const guestName = room.players?.[1]?.name || 'Oyuncu 2'
  const ownRematch = room.playerId === 'guest' ? room.p2_rematch : room.p1_rematch
  const opponentRematch = room.playerId === 'guest' ? room.p1_rematch : room.p2_rematch

  return <div className="page-content room-result-page">
    <button className="back-link" onClick={onHome}><ArrowLeft size={16} /> ANA EKRAN</button>
    <div className="compatibility">
      <span className="compat-ring"><Heart size={28} fill="currentColor" /><b>{result.percent}<small>%</small></b></span>
      <span className="eyebrow pink-eyebrow">{mode === 'kim' ? 'KİM DAHA ÇOK?' : mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'OK MU, NOK MU?'} · MASA SONUCU</span>
      <h1>{modeTitle}</h1>
      <p>{hostName} &amp; {guestName} arasında <b>%{result.percent} uyum</b> çıktı.</p>
    </div>
    <div className="match-summary">
      <div><span className="summary-badge badge-ok"><Check size={17} /></span><b>{totalOk}</b><small>{mode === 'kim' ? 'BEN OYU' : mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'OK CEVABI'}</small><small className="player-counts">{hostName}: {hostOk} · {guestName}: {guestOk}</small></div>
      <span className="summary-divider" />
      <div><span className="summary-badge badge-nok"><X size={17} /></span><b>{totalNok}</b><small>{mode === 'kim' ? 'SEN OYU' : mode === 'kirmizi' ? 'OLABİLİR' : 'NOK CEVABI'}</small><small className="player-counts">{hostName}: {hostNok} · {guestName}: {guestNok}</small></div>
    </div>
    <section className="answer-comparison">
      <div className="comparison-heading"><span className="eyebrow">KİM NE DEDİ?</span><h2>Soru Bazlı Karşılaştırma</h2></div>
      {room.cards.slice(0, totalCards).map((scenario, index) => {
        const matched = hostAnswers[index] === guestAnswers[index]
        return <article className={`comparison-row ${matched ? 'comparison-match' : 'comparison-different'}`} key={`${scenario}-${index}`}>
          <div className="comparison-question"><span>{String(index + 1).padStart(2, '0')}</span><p>{scenario}</p><span className="comparison-status" aria-label={matched ? 'Cevaplar eşleşti' : 'Cevaplar farklı'}>{matched ? <Check size={14} /> : <X size={14} />}</span></div>
          <div className="comparison-answers">
            <span className="comparison-player"><small>{hostName}</small><b className={`answer-badge ${hostAnswers[index] ? 'answer-ok' : 'answer-nok'}`}>{answerLabel(hostAnswers[index])}</b></span>
            <span className="comparison-player"><small>{guestName}</small><b className={`answer-badge ${guestAnswers[index] ? 'answer-ok' : 'answer-nok'}`}>{answerLabel(guestAnswers[index])}</b></span>
          </div>
        </article>
      })}
    </section>
    <p className="vote-note">{ownRematch ? 'Rakibin rövanş onayı bekleniyor...' : opponentRematch ? 'Rakibin rövanş istiyor!' : ''}</p>
    <button className="primary-button" onClick={onReplay} disabled={ownRematch}><Gamepad2 size={17} /> {ownRematch ? 'ONAYIN BEKLENİYOR' : opponentRematch ? 'RÖVANŞI KABUL ET' : 'YENİDEN OYNA'} <ArrowRight size={16} /></button>
    <button className="secondary-button" onClick={onHome}>ANA EKRANA DÖN</button>
  </div>
}

function GroupRoomResultPanel({ room, onReplay, onHome }) {
  const players = room.participants || []
  const results = room.cards.map((question, index) => {
    const votes = new Map()
    players.forEach((player) => { const vote = player.answers?.[index]; if (vote !== undefined) votes.set(vote, (votes.get(vote) || 0) + 1) })
    const high = Math.max(0, ...votes.values())
    return { question, index, high, winners: players.filter((player) => votes.get(player.id) === high && high > 0) }
  })
  const pairs = players.flatMap((player, i) => players.slice(i + 1).map((other) => ({ player, other, score: player.answers?.filter((value, j) => value === other.answers?.[j]).length || 0 }))).sort((a, b) => b.score - a.score)
  const own = players.find((player) => player.id === room.playerId)
  return <div className="page-content room-result-page"><button className="back-link" onClick={onHome}><ArrowLeft size={16} /> ANA EKRAN</button><div className="compatibility"><span className="compat-ring"><Users size={25} /><b>{players.length}<small> kişi</small></b></span><span className="eyebrow pink-eyebrow">MASA SONUCU</span><h1>Meclis dağıldı,<br />kararlar belli.</h1></div><section className="answer-comparison"><div className="comparison-heading"><span className="eyebrow">EN ÇOK BENZER CEVAP VERENLER</span><h2>{pairs[0] ? `${pairs[0].player.name} & ${pairs[0].other.name}` : 'Eşleşme yok'}</h2></div><p className="group-similarity">{pairs[0] ? `${pairs[0].score} ortak seçim` : ''}</p></section><section className="answer-comparison"><div className="comparison-heading"><span className="eyebrow">KİM EN ÇOK OY ALDI?</span><h2>Soru soru meclis kararı</h2></div>{results.map(({ question, index, winners, high }) => <article className="comparison-row comparison-match" key={`${question}-${index}`}><div className="comparison-question"><span>{String(index + 1).padStart(2, '0')}</span><p>{question}</p></div><div className="group-winner">{winners.map((player) => player.name).join(', ')} · {high} oy</div></article>)}</section><p className="vote-note">{own?.rematch ? 'Diğer oyuncuların rövanş onayı bekleniyor...' : 'Yeni tur için herkesin rövanş onayı gerekiyor.'}</p><button className="primary-button" onClick={onReplay} disabled={own?.rematch}><Gamepad2 size={17} /> {own?.rematch ? 'ONAYIN BEKLENİYOR' : 'YENİDEN OYNA'} <ArrowRight size={16} /></button><button className="secondary-button" onClick={onHome}>ANA EKRANA DÖN</button></div>
}

function RoomVotingChoices({ room, answer, disabled, onAnswer }) {
  if (groupModes.has(room.game_mode || room.mode)) return <div className="group-vote-grid">{room.participants.map((player) => <button key={player.id} className={`vote-button group-vote ${answer === player.id ? 'selected' : ''}`} onClick={() => onAnswer(player.id)} disabled={disabled}><span><Heart size={20} /></span><strong>{player.name}</strong><small>OY VER</small></button>)}</div>
  return <div className="voting-row"><button className={`vote-button vote-ok ${answer === true ? 'selected' : ''}`} onClick={() => onAnswer(true)} disabled={disabled}><span><Check size={28} /></span><strong>{room.mode === 'kim' ? 'BEN' : room.mode === 'kirmizi' ? 'KABUL EDEMEM' : 'OK'}</strong><small>{room.mode === 'kim' ? 'BENİ SEÇ' : room.mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'GEÇER'}</small></button><button className={`vote-button vote-nok ${answer === false ? 'selected' : ''}`} onClick={() => onAnswer(false)} disabled={disabled}><span><X size={28} /></span><strong>{room.mode === 'kim' ? 'SEN' : room.mode === 'kirmizi' ? 'OLABİLİR' : 'NOK'}</strong><small>{room.mode === 'kim' ? 'SENİ SEÇ' : room.mode === 'kirmizi' ? 'SORUN DEĞİL' : 'RED FLAG'}</small></button></div>
}

function GroupLobby({ room, onStart }) {
  const players = room.participants || []
  const host = players[0]?.id === room.playerId
  return <div className="group-lobby"><div className="waiting-orbit"><Users size={30} /></div><span className="eyebrow">ODA HAZIR</span><h1>{players.length} / {room.max_players} Oyuncu</h1><p>Oda kodunu arkadaşlarınla paylaş. En az iki kişi olunca başlayabilirsiniz.</p><div className="waiting-code">{room.code}</div><div className="lobby-player-list">{players.map((player, index) => <span className="lobby-player" key={player.id}><b>{String(index + 1).padStart(2, '0')}</b>{player.name}{index === 0 ? ' · Oda kurucusu' : ''}</span>)}</div>{host ? <button className="primary-button" disabled={players.length < 2} onClick={onStart}>OYUNU BAŞLAT <ArrowRight size={16} /></button> : <p className="vote-note">Oda kurucusunun başlatması bekleniyor...</p>}</div>
}

function App() {
  const [screen, setScreen] = useState('home')
  const [category, setCategory] = useState(null)
  const [pendingCategory, setPendingCategory] = useState(null)
  const [selectedQuestions, setSelectedQuestions] = useState([])
  const [questionIndex, setQuestionIndex] = useState(0)
  const [seconds, setSeconds] = useState(10)
  const [leagueScore, setLeagueScore] = useState(0)
  const [correctAnswers, setCorrectAnswers] = useState(0)
  const [speedTime, setSpeedTime] = useState(0)
  const [playerId] = useState(getOrCreatePlayerId)
  const [answer, setAnswer] = useState(null)
  const [room, setRoom] = useState(null)
  const [roomInput, setRoomInput] = useState('')
  const [roomResult, setRoomResult] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [myAnswers, setMyAnswers] = useState([])
  const [isRevealing, setIsRevealing] = useState(false)
  const [selectedRoomMode, setSelectedRoomMode] = useState(null)
  const [streakCount, setStreakCount] = useState(() => Number(localStorage.getItem('kult_streak_count') || 0))
  const [dailySolved, setDailySolved] = useState(() => localStorage.getItem('kult_last_daily_date') === localDateKey())
  const [dailyAnswer, setDailyAnswer] = useState(() => localStorage.getItem('kult_last_daily_date') === localDateKey() ? Number(localStorage.getItem('kult_daily_answer')) : null)
  const [dailyCelebrating, setDailyCelebrating] = useState(false)
  const [clockNow, setClockNow] = useState(Date.now())
  const [totalScore, setTotalScore] = useState(() => Number(localStorage.getItem('kult-score') || 12840))
  const [copied, setCopied] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('kult-sound-enabled') !== 'false')
  const [profileName, setProfileName] = useState(readProfileName)
  const [profileDraft, setProfileDraft] = useState(readProfileName)
  const [profileAvatar, setProfileAvatar] = useState(() => readProfile().avatar || 'cat')
  const [profileEditing, setProfileEditing] = useState(!readProfileName())
  const [accountEmail, setAccountEmail] = useState('')
  const [accountNotice, setAccountNotice] = useState('')
  const [leaderboardCategory, setLeaderboardCategory] = useState('all')
  const [leaders, setLeaders] = useState([])
  const [globalLeaders, setGlobalLeaders] = useState([])
  const [globalLeaderboardLoading, setGlobalLeaderboardLoading] = useState(false)
  const [globalLeaderboardError, setGlobalLeaderboardError] = useState('')
  const [leaderboardLoading, setLeaderboardLoading] = useState(false)
  const [leaderboardError, setLeaderboardError] = useState('')
  const [roomNotice, setRoomNotice] = useState('')
  const displayName = profileName.trim() || 'Misafir Oyuncu'
  const roomAdvancing = useRef(false)
  const roomRound = useRef(null)
  const currentQuestions = selectedQuestions
  const currentQuestion = currentQuestions[questionIndex]
  const earnedRank = category
    ? getRankForAccuracy(category.id, Math.round(correctAnswers / Math.max(currentQuestions.length, 1) * 100))
    : ''
  const arenaScore = currentQuestions.length ? Math.round((correctAnswers / currentQuestions.length) * 800 + (speedTime / (currentQuestions.length * 10)) * 200) : 0
  const roomCode = room?.code
  const isGroupRoom = Boolean(room && groupModes.has(room.game_mode || room.mode))
  const roomParticipants = room?.participants ?? []
  const hostAnswers = useMemo(() => room?.host_answers ?? [], [room?.host_answers])
  const guestAnswers = useMemo(() => room?.guest_answers ?? [], [room?.guest_answers])
  const roomStep = currentIndex
  const roomCard = room?.cards[roomStep]
  const totalCards = room?.cards.length ?? 0
  const roomComplete = totalCards > 0 && currentIndex >= totalCards && (isGroupRoom ? roomParticipants.length >= 2 && roomParticipants.every((player) => (player.answers || []).length >= totalCards) : hostAnswers.length >= totalCards && guestAnswers.length >= totalCards)
  const roomGuestName = room?.guest_name ?? room?.guestName
  const roomWaiting = isGroupRoom ? room?.status === 'waiting' : !roomGuestName && room?.status === 'waiting'
  const calculatedRoomResult = useMemo(() => {
    if (hostAnswers.length < totalCards || guestAnswers.length < totalCards) return null
    const matches = hostAnswers.slice(0, totalCards).map((item, index) => item === guestAnswers[index])
    return { percent: Math.round(matches.filter(Boolean).length / totalCards * 100), diverged: matches.findIndex((match) => !match) }
  }, [hostAnswers, guestAnswers, totalCards])
  const activeRoomResult = roomResult ?? calculatedRoomResult
  const ownAnswers = isGroupRoom ? (roomParticipants.find((player) => player.id === room?.playerId)?.answers || []) : room?.playerId === 'guest' ? guestAnswers : hostAnswers
  const opponentAnswers = room?.playerId === 'guest' ? hostAnswers : guestAnswers
  const hasAnsweredRoomCard = myAnswers.length > roomStep
  const answeredPlayers = isGroupRoom ? roomParticipants.filter((player) => (player.answers || []).length > roomStep).length : Number(hostAnswers.length > roomStep) + Number(guestAnswers.length > roomStep)
  const hasOpponentAnsweredRoomCard = isGroupRoom ? answeredPlayers >= roomParticipants.length : opponentAnswers.length > roomStep
  const ownRoomAnswer = myAnswers[roomStep]
  const dailyDate = localDateKey()
  const dailyQuestion = dailyQuestions[Math.floor(new Date(`${dailyDate}T00:00:00`).getTime() / 86400000) % dailyQuestions.length]
  const secondsToDaily = Math.max(0, Math.floor((new Date(`${dailyDate}T00:00:00`).getTime() + 86400000 - clockNow) / 1000))
  const dailyCountdown = `${String(Math.floor(secondsToDaily / 3600)).padStart(2, '0')}:${String(Math.floor((secondsToDaily % 3600) / 60)).padStart(2, '0')}:${String(secondsToDaily % 60).padStart(2, '0')}`
  const selectedAvatar = avatars.find((item) => item.id === profileAvatar) || avatars[0]
  const groupVoteCounts = new Map()
  if (isGroupRoom) roomParticipants.forEach((player) => { const vote = player.answers?.[roomStep]; if (vote !== undefined) groupVoteCounts.set(vote, (groupVoteCounts.get(vote) || 0) + 1) })
  const groupVoteHigh = Math.max(0, ...groupVoteCounts.values())
  const groupVoteLeader = roomParticipants.filter((player) => groupVoteCounts.get(player.id) === groupVoteHigh && groupVoteHigh > 0).map((player) => player.name).join(', ')
  const roomVoteStatus = isRevealing ? isGroupRoom ? `${groupVoteLeader} ${groupVoteHigh} oy aldı!` : (hostAnswers[currentIndex] === guestAnswers[currentIndex] ? 'İkinizin Cevabı! Aynı Fikirdesiniz!' : 'İkinizin Cevabı! Zıt Düşündünüz!') : isGroupRoom ? `${answeredPlayers} / ${roomParticipants.length} kişi cevapladı...` : hasAnsweredRoomCard && !hasOpponentAnsweredRoomCard ? 'Rakibin cevabı bekleniyor...' : 'İçinden geldiği gibi cevapla.'

  const nextQuestion = useCallback(async () => {
    if (questionIndex >= currentQuestions.length - 1) {
      setLeaderboardLoading(true)
      setLeaderboardError('')
      try {
        await saveLeaderboardScore({ playerId, username: displayName, categoryId: category.id, score: arenaScore, title: earnedRank, avatar: profileAvatar, weekKey: getWeekKey(), testInfo: `${correctAnswers}/${currentQuestions.length} doğru · ${currentQuestions.length} soru · %${Math.round(correctAnswers / currentQuestions.length * 100)}` })
        setLeaders(await getTopLeaderboardScores(category.id, getWeekKey()))
        setLeagueScore(arenaScore)
      } catch (error) {
        console.error('Liderlik tablosu yüklenemedi:', error)
        setLeaderboardError('Skorun kaydedilemedi. Lütfen biraz sonra yeniden dene.')
      } finally {
        setLeaderboardLoading(false)
        setScreen('league-result')
      }
      return
    }
    setQuestionIndex((value) => value + 1)
    setSeconds(10)
    setAnswer(null)
  }, [questionIndex, currentQuestions.length, displayName, category, arenaScore, correctAnswers, earnedRank, profileAvatar, playerId])

  const chooseAnswer = useCallback((index, timedOut = false) => {
    if (answer !== null) return
    setAnswer(index)
    setSpeedTime((value) => value + seconds)
    const correct = !timedOut && index === currentQuestion.answer
    playSoundEffect(category.id, timedOut || !correct ? 'wrong' : 'success', soundEnabled)
    if (correct) {
      const points = 100 + seconds * 10
      setCorrectAnswers((value) => value + 1)
      setLeagueScore((value) => value + points)
      setTotalScore((value) => { const next = value + points; localStorage.setItem('kult-score', String(next)); return next })
    }
  }, [answer, currentQuestion, category, seconds, soundEnabled])

  const toggleSound = () => {
    setSoundEnabled((enabled) => {
      const next = !enabled
      localStorage.setItem('kult-sound-enabled', String(next))
      return next
    })
  }

  useEffect(() => {
    if (screen !== 'quiz' || answer !== null) return undefined
    if (seconds <= 0) {
      chooseAnswer(-1, true)
      return undefined
    }
    const interval = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [screen, questionIndex, answer, chooseAnswer])

  useEffect(() => {
    if (screen !== 'quiz' || answer === null) return undefined
    const timer = window.setTimeout(() => { void nextQuestion() }, answer === -1 ? 1200 : 850)
    return () => window.clearTimeout(timer)
  }, [screen, answer, nextQuestion])

  useEffect(() => {
    if (!['room-play', 'room-result'].includes(screen) || !roomCode) return undefined
    return subscribeToRoom(roomCode, (updated) => {
      if (updated.round > roomRound.current) {
        roomRound.current = updated.round
        roomAdvancing.current = false
        setCurrentIndex(0)
        setMyAnswers([])
        setIsRevealing(false)
        setRoomResult(null)
        setRoomNotice('Yeni tur başladı.')
        setScreen('room-play')
      }
      setRoom((current) => {
        if (!current) return updated
        if (updated.round < current.round) return current
        return {
          ...updated,
          playerId: current.playerId,
          host_answers: updated.host_answers.length >= current.host_answers.length ? updated.host_answers : current.host_answers,
          guest_answers: updated.guest_answers.length >= current.guest_answers.length ? updated.guest_answers : current.guest_answers,
        }
      })
    })
  }, [screen, roomCode])

  useEffect(() => {
    if (!['room-play', 'room-result'].includes(screen) || !roomCode) return undefined
    let active = true
    const pollRoom = async () => {
      try {
        const updated = await getRoom(roomCode)
        if (active && updated) {
          if (updated.round > roomRound.current) {
            roomRound.current = updated.round
            roomAdvancing.current = false
            setCurrentIndex(0)
            setMyAnswers([])
            setIsRevealing(false)
            setRoomResult(null)
            setRoomNotice('Yeni tur başladı.')
            setScreen('room-play')
          }
          setRoom((current) => {
            if (!current) return updated
            if (updated.round < current.round) return current
            return {
              ...updated,
              playerId: current.playerId,
              host_answers: updated.host_answers.length >= current.host_answers.length ? updated.host_answers : current.host_answers,
              guest_answers: updated.guest_answers.length >= current.guest_answers.length ? updated.guest_answers : current.guest_answers,
            }
          })
        }
      } catch (error) {
        console.error('Oda durumu yenilenemedi:', error)
      }
    }
    const interval = window.setInterval(pollRoom, 1500)
    return () => { active = false; window.clearInterval(interval) }
  }, [screen, roomCode])

  useEffect(() => {
    if (screen !== 'room-play' || !roomCode || !totalCards || isRevealing) return undefined
    const everyoneAnswered = isGroupRoom ? roomParticipants.length >= 2 && roomParticipants.every((player) => (player.answers || []).length > currentIndex) : hostAnswers.length > currentIndex && guestAnswers.length > currentIndex
    if (!everyoneAnswered) return undefined
    setIsRevealing(true)
    return undefined
  }, [screen, roomCode, totalCards, currentIndex, hostAnswers.length, guestAnswers.length, roomParticipants, isGroupRoom, isRevealing])

  useEffect(() => {
    if (screen !== 'room-play' || !roomCode || !isRevealing) return undefined
    const timer = window.setTimeout(() => {
      setIsRevealing(false)
      if (currentIndex + 1 >= totalCards) {
        roomAdvancing.current = true
        setRoomResult(calculatedRoomResult)
        setScreen('room-result')
        return
      }
      setCurrentIndex((previous) => previous + 1)
    }, isGroupRoom ? 1500 : 1200)
    return () => window.clearTimeout(timer)
  }, [screen, roomCode, totalCards, currentIndex, isRevealing, calculatedRoomResult, isGroupRoom])

  useEffect(() => {
    if (screen !== 'leaderboard') return undefined
    let active = true
    getTopLeaderboardScores(leaderboardCategory === 'all' ? null : leaderboardCategory, getWeekKey())
      .then((rows) => { if (active) setGlobalLeaders(rows) })
      .catch((error) => {
        console.error('Liderlik tablosu yüklenemedi:', error)
        if (active) setGlobalLeaderboardError('Liderlik verileri şu anda yüklenemiyor.')
      })
      .finally(() => { if (active) setGlobalLeaderboardLoading(false) })
    return () => { active = false }
  }, [screen, leaderboardCategory])

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (screen === 'room-result' && room?.status === 'playing' && !room.host_answers.length && !room.guest_answers.length) {
      roomAdvancing.current = false
      setRoomResult(null)
      setScreen('room-play')
    }
  }, [screen, room])

  const beginCategory = (item) => { setPendingCategory(item); setScreen('question-count') }
  const startCategory = (count) => {
    const pool = [...(questions[pendingCategory.id] || [])].sort(() => Math.random() - 0.5)
    const selected = count === 'all' ? pool : pool.slice(0, Math.min(Number(count), pool.length))
    setCategory(pendingCategory); setSelectedQuestions(selected); setQuestionIndex(0); setSeconds(10); setAnswer(null); setLeagueScore(0); setCorrectAnswers(0); setSpeedTime(0); setScreen('quiz')
  }
  const startRoom = (nextRoom) => { roomAdvancing.current = false; roomRound.current = nextRoom.round ?? 1; setCurrentIndex(0); setMyAnswers([]); setIsRevealing(false); setRoom(nextRoom); setRoomResult(null); setRoomNotice(!nextRoom.guest_name && !nextRoom.guestName && nextRoom.status === 'waiting' ? 'Arkadaşın katılınca oyun başlayacak…' : 'İkinci oyuncu bağlandı. Oyun başladı!'); setScreen('room-play') }
  const createOnlineRoom = async () => { try { startRoom(await createRoom(displayName, selectedRoomMode || 'ok')) } catch (error) { window.alert(error.message) } }
  const openRoom = async () => { try { startRoom(await joinRoom(roomInput, displayName)) } catch (error) { window.alert(error.message) } }
  const launchGroupRoom = async () => { try { const updated = await startGroupRoom(room.code, room.playerId); setRoom((current) => ({ ...updated, playerId: current.playerId })) } catch (error) { window.alert(error.message) } }
  const saveProfile = async (event) => {
    event.preventDefault()
    const name = profileDraft.trim().slice(0, 24)
    setProfileName(name)
    setProfileDraft(name)
    localStorage.setItem('kult_arena_profile', JSON.stringify({ name, avatar: profileAvatar }))
    setProfileEditing(false)
    try {
      await updatePlayerLeaderboardProfile(playerId, name || 'Misafir Oyuncu', profileAvatar)
      setAccountNotice('Profil bilgilerin sıralamadaki kayıtlarına uygulandı.')
    } catch (error) {
      console.error('Profil bilgileri güncellenemedi:', error)
      setAccountNotice('Profilin kaydedildi ancak sıralamadaki eski kayıtlar güncellenemedi.')
    }
  }
  const chooseAvatar = (id) => {
    setProfileAvatar(id)
    setProfileDraft(profileName)
    setProfileEditing(true)
  }
  const linkAccount = (event) => {
    event.preventDefault()
    setAccountNotice('E-posta ile hesap koruma yakında açılıyor. Bu arada profilin bu cihazda saklanıyor.')
  }
  const openLeaderboard = () => {
    setGlobalLeaderboardLoading(true)
    setGlobalLeaderboardError('')
    setScreen('leaderboard')
  }
  const answerRoom = async (value) => {
    if (hasAnsweredRoomCard) return
    const activePlayer = room.playerId || 'host'
    const answerIndex = currentIndex
    setMyAnswers((answers) => [...answers, value])
    try {
      const updated = await submitAnswer(room.code, activePlayer, value, answerIndex)
      setRoom((current) => ({ ...updated, playerId: current.playerId }))
    } catch (error) {
      setMyAnswers((answers) => answers.slice(0, answerIndex))
      window.alert(error.message)
    }
  }
  const answerDailyQuestion = (index) => {
    if (dailySolved) return
    const today = localDateKey()
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const lastDate = localStorage.getItem('kult_last_daily_date')
    const nextStreak = lastDate === localDateKey(yesterday) ? streakCount + 1 : 1
    localStorage.setItem('kult_last_daily_date', today)
    localStorage.setItem('kult_streak_count', String(nextStreak))
    setDailyAnswer(index)
    setDailySolved(true)
    setDailyCelebrating(true)
    setStreakCount(nextStreak)
    localStorage.setItem('kult_daily_answer', String(index))
    localStorage.setItem('kult_daily_correct', String(index === dailyQuestion.answer))
    playSoundEffect('guncel_viral', index === dailyQuestion.answer ? 'success' : 'wrong', soundEnabled)
    window.setTimeout(() => setDailyCelebrating(false), 1600)
  }
  const replayRoomNow = async () => {
    try {
      const updated = await requestRoomRematch(room.code, room.playerId)
      if (updated.round > roomRound.current) {
        roomRound.current = updated.round
        roomAdvancing.current = false
        setCurrentIndex(0)
        setMyAnswers([])
        setIsRevealing(false)
        setRoomResult(null)
        setScreen('room-play')
      }
      setRoom((current) => ({ ...updated, playerId: current.playerId }))
    } catch (error) {
      window.alert(error.message)
    }
  }
  const shareText = `${category?.name} ${earnedRank} unvanı! ${arenaScore} Arena puanıyla Kült Arena'da zirveye oynuyorum. Sıradaki düello sende!`
  const copyShare = async () => { await navigator.clipboard?.writeText(shareText); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }

  return <main className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => setScreen('home')} aria-label="Ana sayfa"><span className="brand-mark"><Swords size={19} /></span><span>KÜLT<span className="brand-accent">ARENA</span></span></button>
      <div className="header-stats"><span className="stat-chip"><Flame size={15} fill="currentColor" /> {streakCount} gün</span><span className="stat-chip score-chip"><Zap size={15} fill="currentColor" /> {money(totalScore)}</span><button className={`sound-toggle ${soundEnabled ? 'sound-on' : 'sound-off'}`} onClick={toggleSound} aria-label={soundEnabled ? 'Ses açık. Sesi kapat' : 'Ses kapalı. Sesi aç'} aria-pressed={soundEnabled} title={soundEnabled ? 'Ses açık' : 'Ses kapalı'}>{soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}</button></div>
    </header>

    {screen === 'home' && <div className="page-content home-content">
      <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> ARENAYA HOŞ GELDİN</div><h1>Bugün ne<br />oynayacaksın?</h1></div><div className="profile-orb"><Crown size={24} /><span>7</span></div></div>
      <button className="daily-card" onClick={() => setScreen('daily')}><span className="daily-icon"><Flame size={18} /></span><span className="daily-copy"><small>GÜNÜN SORUSU · {streakCount} GÜNLÜK SERİ</small><strong>GÜNÜN SORUSU</strong><span>{dailySolved ? 'Bugünkü seri tamamlandı! Yarın yeni soru burada.' : 'Seriyi koru, güne damganı vur!'}</span></span><ChevronRight size={18} /></button>
      <section className="featured-card league-feature" onClick={() => setScreen('league')} role="button" tabIndex={0}>
        <div className="card-glow" /><div className="feature-top"><span className="feature-kicker"><Shield size={14} /> TEK KİŞİLİK MOD</span><span className="round-icon"><ArrowRight size={17} /></span></div>
        <div className="feature-illustration"><div className="crest crest-back"><Crown /></div><div className="crest crest-front"><Trophy /></div><Sparkles className="spark spark-one" size={17} /><Sparkles className="spark spark-two" size={12} /></div>
        <div className="feature-copy"><h2>Konsey &amp;<br />Fandom Ligleri</h2><p>Diziler, futbol, tarih ve müzik<br />bilginle zirveye çık.</p><span className="feature-action">KATEGORİLERİ KEŞFET <ChevronRight size={14} /></span></div>
        <div className="feature-foot"><span><Users size={14} /> 8 LİG</span><span><Clock3 size={14} /> 10 SN / SORU</span><span><Trophy size={14} /> HAFTALIK SIRALAMA</span></div>
      </section>
      <section className="featured-card room-feature" onClick={() => { setSelectedRoomMode(null); setScreen('room') }} role="button" tabIndex={0}>
        <div className="room-decor decor-one">OK</div><div className="room-decor decor-two">NOK</div>
        <div className="feature-top"><span className="feature-kicker"><Heart size={14} /> ARKADAŞ · ÇİFT · AİLE</span><span className="round-icon"><ArrowRight size={17} /></span></div>
        <div className="room-feature-copy"><h2>Canlı Oda<br />Kur veya Katıl</h2><p>Arkadaşlarınla, ailenle ya da<br />partnerinle aynı oyunda buluş.</p><span className="feature-action pink-action">OYUN MODLARINI GÖR <ChevronRight size={14} /></span></div>
        <div className="feature-foot"><span><Users size={14} /> 2–10 OYUNCU</span><span><Gamepad2 size={14} /> CANLI ODA</span><span><Heart size={14} /> OK / NOK</span></div>
      </section>

      <button className="home-bottom profile-home-card" onClick={() => { setProfileDraft(profileName); setScreen('profile') }}><div><span className="bottom-icon"><Medal size={17} /></span><div><strong>{displayName}</strong><small>{profileName ? 'Profilin hazır' : 'İsmini profilinden ekleyebilirsin'}</small></div></div><ChevronRight size={17} className="home-profile-chevron" /></button>
    </div>}

    {screen === 'daily' && <div className={`page-content daily-page ${dailySolved ? 'daily-complete' : ''}`}><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow pink-eyebrow"><Flame size={14} /> GÜNÜN SORUSU</span><h1>Günün<br />sorusu.</h1><p>Seriyi koru, güne damganı vur!</p></div>{dailySolved && !dailyCelebrating ? <div className="daily-question-card daily-result-card"><span className="daily-result-icon">{localStorage.getItem('kult_daily_correct') === 'true' ? '🎉' : '💫'}</span><h2>{localStorage.getItem('kult_daily_correct') === 'true' ? 'Harika! Bugünkü soruyu bildin. Yarın yeni soru için tekrar gel! 🔥' : 'Bugünkü soruyu çözdün, sağlık olsun! Yarın seriyi büyütmek için tekrar gel. 🔥'}</h2><span className="daily-streak-badge"><Flame size={15} /> {streakCount} GÜNLÜK SERİ</span><p>Yeni soruya: {dailyCountdown}</p></div> : <><div className={`daily-question-card ${dailyCelebrating ? 'daily-celebrating' : ''}`}><span className="question-label">BUGÜNÜN SORUSU</span><h2>{dailyQuestion.q}</h2><span className="daily-streak-badge"><Flame size={15} /> {streakCount} GÜNLÜK SERİ</span>{dailyCelebrating && <p className="daily-feedback">{dailyAnswer === dailyQuestion.answer ? 'Harika, doğru bildin!' : 'Cevabın alındı; yarın yeniden dene!'}</p>}</div>{!dailySolved && <div className="answer-list">{dailyQuestion.options.map((option, index) => <button key={option} className={`answer-option ${dailyAnswer === index && index === dailyQuestion.answer ? 'is-correct' : ''} ${dailyAnswer === index && index !== dailyQuestion.answer ? 'is-wrong' : ''}`} onClick={() => answerDailyQuestion(index)}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span></button>)}</div>}{dailySolved && !dailyCelebrating && <div className="daily-question-card daily-result-card"><h2>{dailyAnswer === dailyQuestion.answer ? 'Harika! Bugünkü soruyu bildin. Yarın yeni soru için tekrar gel! 🔥' : 'Bugünkü soruyu çözdün, sağlık olsun! Yarın seriyi büyütmek için tekrar gel. 🔥'}</h2><p>Yeni soruya: {dailyCountdown}</p></div>}</>}<p className="daily-feedback">{dailySolved ? `Bugünkü seri tamamlandı! Şu an ${streakCount} günlük seridesin.` : 'Cevabını seç, bugünün serisini tamamla.'}</p></div>}

    {screen === 'league' && <div className="page-content"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ARENAYA DÖN</button><div className="section-heading"><span className="eyebrow">KONSEY &amp; FANDOM LİGLERİ</span><h1>Hangi evrende<br />söz sahibi olacaksın?</h1><p>Bir kategori seç, soru sayısını belirle ve zirveye oyna.</p></div><div className="category-list">{categories.map((item, index) => <button className={`category-card category-${item.color}`} key={item.id} onClick={() => beginCategory(item)} style={{ '--category-bg': item.gradient }}><span className="category-symbol">{item.icon}</span><span className="category-info"><strong>{item.name}</strong><small>{item.subtitle}</small></span><span className="category-rank">{item.rank}</span><ChevronRight size={17} className="category-chevron" /><span className="category-index">{String(index + 1).padStart(2, '0')}</span></button>)}</div></div>}

    {screen === 'question-count' && pendingCategory && <div className="page-content question-count-page"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> LİGLERE DÖN</button><div className="section-heading"><span className="eyebrow">{pendingCategory.name.toUpperCase()}</span><h1>Kaç soru<br />çözmek istiyorsun?</h1><p>Her turda sorular karışık sırayla gelir.</p></div><div className="question-count-options">{[[5, 'Hızlı'], [10, 'Klasik'], [15, 'Maraton']].filter(([count]) => (questions[pendingCategory.id] || []).length >= count).map(([count, label]) => <button className="question-count-option" key={count} onClick={() => startCategory(count)}><span>{count} Soru</span><small>{label}</small><ArrowRight size={17} /></button>)}{(questions[pendingCategory.id] || []).length > 15 && <button className="question-count-option" onClick={() => startCategory('all')}><span>Tümü</span><small>{questions[pendingCategory.id].length} soru</small><ArrowRight size={17} /></button>}</div></div>}

    {screen === 'quiz' && currentQuestion && <div className="page-content quiz-page">
      <button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> LİGLERE DÖN</button><div className="quiz-meta"><span className="eyebrow">{category.name.toUpperCase()}</span><span className="question-count">SORU {questionIndex + 1} <i>/ {currentQuestions.length}</i></span></div>
      <div className="progress-track"><span style={{ width: `${(questionIndex + 1) / currentQuestions.length * 100}%` }} /></div>
      <div className={`timer-ring ${seconds <= 3 ? 'timer-danger' : ''}`}><Clock3 size={16} /><strong>00:{String(seconds).padStart(2, '0')}</strong></div>
      <div className="question-card"><span className="question-label">BİLGİNİ KONUŞTUR</span><h2>{currentQuestion.q}</h2><span className="question-motif">{category.icon}</span></div>
      <div className="answer-list">{currentQuestion.options.map((option, index) => <button key={option} className={`answer-option ${answer !== null && index === currentQuestion.answer ? 'is-correct' : ''} ${answer === index && index !== currentQuestion.answer ? 'is-wrong' : ''}`} disabled={answer !== null} onClick={() => chooseAnswer(index)}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>{answer !== null && index === currentQuestion.answer && <Check size={18} />}{answer === index && index !== currentQuestion.answer && <X size={18} />}</button>)}</div>
      <div className="quiz-footer"><span><Zap size={15} /> DOĞRU CEVAP +{100 + seconds * 10} PUAN</span><span>{answer !== null ? (answer === currentQuestion.answer ? 'HARİKA! ?' : 'SIRADAKİ SORU') : 'HIZLI CEVAPLA, BONUSU KAP'}</span></div>
    </div>}

    {screen === 'league-result' && <div className="page-content result-page"><div className="result-emblem"><Trophy size={35} /></div><span className="eyebrow">TUR TAMAMLANDI</span><h1>Konseydeki<br />yerin belli.</h1><div className="rank-card" style={{ '--rank-bg': category.gradient }}><span className="rank-card-label">KAZANDIĞIN UNVAN</span><div className="rank-icon">{category.icon}</div><strong>{earnedRank}</strong><small>{category.name} · %{Math.round(correctAnswers / currentQuestions.length * 100)} başarı</small><div className="rank-score"><span>{displayName.toUpperCase()} · ARENA PUANI</span><b>{money(arenaScore)}</b></div></div>{!profileName && <p className="profile-reminder">Kayıtlı profil ismi yok; skorun “Misafir Oyuncu” adıyla kaydedildi. Profilinden bir isim ekleyebilirsin.</p>}<button className="primary-button copy-button" onClick={copyShare}><Share2 size={17} /> {copied ? 'KOPYALANDI!' : 'UNVANINI PAYLAŞ'} {copied ? <Check size={16} /> : <Copy size={15} />}</button><section className="leaderboard"><div className="leader-heading"><div><span className="eyebrow">{category.name.toUpperCase()} · {getWeekKey()}</span><h2>Liderlik Tablosu</h2></div><span className="week-chip">HAFTALIK</span></div>{leaderboardLoading ? <p className="leader-message">Skorlar yükleniyor…</p> : leaderboardError ? <p className="leader-message leader-error">{leaderboardError}</p> : leaders.length ? leaders.map((leader, index) => <div className="leader-row" key={leader.id}><span className={`leader-place place-${index + 1}`}>{index === 0 ? <Crown size={15} /> : String(index + 1).padStart(2, '0')}</span><span className="leader-avatar">{avatars.find((item) => item.id === leader.avatar)?.icon || '🎮'}</span><span className="leader-name"><b>{leader.player_name}</b><small>{leader.title}</small></span><strong>{money(leader.score)} <small>PUAN</small><small className="score-test-badge">{leader.test_info}</small></strong></div>) : <p className="leader-message">Bu kategoride bu hafta henüz skor yok.</p>}</section><button className="secondary-button" onClick={() => setScreen('home')}>BAŞKA LİG SEÇ</button></div>}

    {screen === 'profile' && <div className="page-content profile-page"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow">OYUNCU KARTI</span><h1>Profilini<br />kişiselleştir.</h1><p>Oyuncu adın ve avatarın sıralamada görünür.</p></div><div className="profile-card"><div className="profile-avatar">{selectedAvatar.icon}</div><span className="eyebrow">SEÇİLİ PROFİL</span><strong>{displayName}</strong><small>{selectedAvatar.label} · {profileName ? 'Profilin hazır' : 'Henüz özel bir isim kaydetmedin'}</small>{!profileEditing && <button className="profile-edit-button" onClick={() => { setProfileDraft(profileName); setProfileEditing(true) }}><Pencil size={14} /> Düzenle</button>}<div className="profile-points"><Zap size={15} /> {money(totalScore)} TOPLAM PUAN</div></div><section className="avatar-picker"><span className="eyebrow">AVATARINI SEÇ</span><div className="avatar-grid">{avatars.map((avatar) => <button type="button" key={avatar.id} title={avatar.label} aria-label={avatar.label} aria-pressed={profileAvatar === avatar.id} className={profileAvatar === avatar.id ? 'avatar-choice avatar-selected' : 'avatar-choice'} onClick={() => chooseAvatar(avatar.id)}>{avatar.icon}</button>)}</div></section>{profileEditing && <form className="profile-form" onSubmit={saveProfile}><label htmlFor="profile-name">KULLANICI ADI / İSİM</label><input id="profile-name" value={profileDraft} maxLength={24} placeholder="Örn. Sıla veya test1" onChange={(event) => setProfileDraft(event.target.value)} /><button className="primary-button" type="submit">KAYDET <Check size={16} /></button></form>}<section className="account-card"><span className="eyebrow">HESABINI KORU</span><p>Profilini e-posta adresinle güvenceye al.</p><form className="account-form" onSubmit={linkAccount}><input type="email" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} placeholder="E-posta adresin" required /><button type="submit">E-posta ile bağla</button></form>{accountNotice && <small className="account-notice">{accountNotice}</small>}</section>{!profileName && <p className="profile-reminder">Bir isim kaydedene kadar lig skorların “Misafir Oyuncu” adıyla görünür.</p>}</div>}

    {screen === 'leaderboard' && <div className="page-content global-leaderboard"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow">KONSEY SIRALAMASI · {getWeekKey()}</span><h1>Arena’nın<br />en iyileri.</h1><p>Haftalık sıralama her Pazartesi sıfırlanır.</p></div><div className="leader-tabs"><button className={leaderboardCategory === 'all' ? 'leader-tab active' : 'leader-tab'} onClick={() => setLeaderboardCategory('all')}>Genel</button>{categories.map((item) => <button key={item.id} className={leaderboardCategory === item.id ? 'leader-tab active' : 'leader-tab'} onClick={() => setLeaderboardCategory(item.id)}>{item.name}</button>)}</div><section className="leaderboard"><div className="leader-heading"><div><span className="eyebrow">{leaderboardCategory === 'all' ? 'TÜM KATEGORİLER' : categories.find((item) => item.id === leaderboardCategory)?.name.toUpperCase()}</span><h2>İlk 10 Oyuncu</h2></div><Trophy size={18} className="global-trophy" /></div>{globalLeaderboardLoading ? <p className="leader-message">Skorlar yükleniyor…</p> : globalLeaderboardError ? <p className="leader-message leader-error">{globalLeaderboardError}</p> : globalLeaders.length ? globalLeaders.map((leader, index) => { const podium = { kv: ['Baron', 'Kılıç', 'Polat'], ezel: ['Ezel', 'Eyşan', 'Ramiz Dayı'], yeni_diziler: ['Dizi Profesörü', 'İlkkan', 'Yılmaz'], muzik_guncel: ['Prodüktör', 'MC', 'Beatmaker'], guncel_viral: ['Gündem Belirleyici', 'Trend Avcısı', 'Viral Kralı'] }; const fallback = { all: ['Kült Efsanesi', 'Arena Ustası', 'Şampiyon'], kv: ['Baron', 'Kılıç', 'Polat'], ezel: ['Ezel', 'Eyşan', 'Ramiz Dayı'], yeni_diziler: ['Dizi Profesörü', 'İlkkan', 'Yılmaz'], muzik_guncel: ['Prodüktör', 'MC', 'Beatmaker'], guncel_viral: ['Gündem Belirleyici', 'Trend Avcısı', 'Viral Kralı'] }; const titles = fallback[leaderboardCategory] || podium[leader.category] || ['Kült Efsanesi', 'Arena Ustası', 'Şampiyon']; const title = titles[index] || ({ kv: 'Konsey Üyesi', ezel: 'Kumarhane Müdavimi', yeni_diziler: 'Binge Watcher', muzik_guncel: 'Dinleyici', guncel_viral: 'Keşfet Gezgini', all: 'Oyuncu' }[leaderboardCategory] || 'Oyuncu'); const avatar = avatars.find((item) => item.id === leader.avatar)?.icon || '🎮'; return <div className="leader-row global-leader-row" key={leader.id}><span className={`leader-place place-${index + 1}`}>{index === 0 ? <Crown size={15} /> : String(index + 1).padStart(2, '0')}</span><span className="leader-avatar">{avatar}</span><span className="leader-name"><b>{leader.player_name}</b><small>{title}</small></span><strong>{money(leader.score)} <small>PUAN</small><small className="score-test-badge">{leader.test_info}</small></strong></div> }) : <p className="leader-message">Bu hafta henüz skor yok.</p>}</section></div>}

    {screen === 'room' && <div className="page-content room-setup">
      <button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ARENAYA DÖN</button>
      {!selectedRoomMode ? <><div className="section-heading"><span className="eyebrow pink-eyebrow"><Heart size={13} /> ARKADAŞ & AİLE MODLARI</span><h1>Hangi masaya<br />oturuyoruz?</h1><p>İki kişilik veya kalabalık bir masa seç.</p></div><div className="room-mode-grid">
        {roomModeOptions.map(([mode, title, description]) => <button key={mode} className="room-mode-card" onClick={() => setSelectedRoomMode(mode)}><span className="setup-icon"><Heart size={20} /></span><strong>{title}</strong><small>{description}</small><ChevronRight size={17} /></button>)}
      </div><div className="arena-join-card"><div><strong>Oda Koduyla Katıl</strong><small>Arkadaşının paylaştığı 4 haneli kodu gir.</small></div><div className="join-row"><input value={roomInput} onChange={(event) => setRoomInput(event.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="0000" aria-label="4 haneli oda kodu" /><button onClick={openRoom} disabled={roomInput.length !== 4}>KODA KATIL <ArrowRight size={15} /></button></div></div></> : <><div className="section-heading"><span className="eyebrow pink-eyebrow"><Heart size={13} /> {selectedRoomMode === 'ok' ? 'OK MU, NOK MU?' : selectedRoomMode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : selectedRoomMode === 'kim' ? 'KİM DAHA ÇOK?' : selectedRoomMode === 'aile_meclisi' ? 'AİLE MECLİSİ' : selectedRoomMode === 'aile_kim_daha_cok' ? 'AİLEDE KİM DAHA ÇOK?' : 'ARKADAŞ GRUBU'}</span><h1>Masaya kimleri<br />çağırıyoruz?</h1><p>Odayı kur, kodu arkadaşlarınla paylaş.</p></div><div className="room-profile-note">Oyuncu adı: <strong>{displayName}</strong> <button onClick={() => setScreen('profile')}>Düzenle</button></div><button className="create-room-card" onClick={createOnlineRoom}><span className="setup-icon"><Plus size={22} /></span><span><strong>Oda Kur</strong><small>4 haneli kod oluştur, arkadaşını davet et</small></span><ChevronRight size={18} /></button><div className="room-how"><span>01 <small>MASANI KUR</small></span><span className="how-line" /><span>02 <small>10 KART OYNA</small></span><span className="how-line" /><span>03 <small>SONUCU GÖR</small></span></div></>}
    </div>}

    {screen === 'room-play' && room && !roomComplete && <div className="page-content room-game"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ARENAYA DÖN</button><div className="room-code-pill"><span className="live-dot" /> ODA KODU <b>{room.code}</b><button onClick={() => navigator.clipboard?.writeText(room.code)} aria-label="Kodu kopyala"><Copy size={14} /></button></div><span className="room-self-avatar" title={selectedAvatar.label}>{selectedAvatar.icon} {displayName}</span>{roomWaiting ? isGroupRoom ? <GroupLobby room={room} onStart={launchGroupRoom} /> : <div className="waiting-room"><div className="waiting-orbit"><Users size={30} /></div><span className="eyebrow">ODA HAZIR</span><h1>Arkadaşın<br />bekleniyor…</h1><p>Oda kodunu arkadaşına gönder. Katıldığı anda oyun iki ekranda da başlayacak.</p><div className="waiting-code">{room.code}</div><span className="waiting-hint"><span className="live-dot" /> {roomNotice}</span></div> : <><div className="room-progress"><span>KART {Math.min(currentIndex + 1, totalCards)} <i>/ {String(totalCards).padStart(2, '0')}</i></span><div className="progress-track"><span style={{ width: `${Math.min(currentIndex + 1, totalCards) / totalCards * 100}%` }} /></div><span><Users size={14} /> {isGroupRoom ? `${answeredPlayers} / ${roomParticipants.length}` : '2'}</span></div><div className="scenario-card"><span className="scenario-top"><Heart size={14} /> {roomModeTitle} <span>{String(Math.min(currentIndex + 1, totalCards)).padStart(2, '0')}</span></span><div className="scenario-decoration">“</div><h1>{roomCard}</h1><span className="scenario-caption">{room.mode === 'kim' ? 'BEN Mİ, SEN Mİ?' : room.mode === 'kirmizi' ? 'KABUL EDEMEM Mİ, OLABİLİR Mİ?' : isGroupRoom ? 'OY VERECEĞİN KİŞİYİ SEÇ' : 'OK MU, NOK MU?'}</span></div><RoomVotingChoices room={room} answer={ownRoomAnswer} disabled={hasAnsweredRoomCard || isRevealing || currentIndex >= totalCards} onAnswer={answerRoom} /><p className="vote-note">{roomVoteStatus}</p></>}</div>}

    {screen === 'room-result' && room && isGroupRoom && <GroupRoomResultPanel room={room} onReplay={replayRoomNow} onHome={() => setScreen('home')} />}
    {(screen === 'room-result' || (screen === 'room-play' && roomComplete)) && !isGroupRoom && activeRoomResult && <RoomResultPanel room={room} result={activeRoomResult} totalCards={totalCards} onReplay={replayRoomNow} onHome={() => setScreen('home')} />}

    <nav className="bottom-nav"><button className={['home', 'league', 'quiz', 'league-result', 'daily', 'question-count', 'room', 'room-play', 'room-result'].includes(screen) ? 'nav-active' : ''} onClick={() => setScreen('home')}><Shield size={19} /><span>ARENA</span></button><button className={screen === 'leaderboard' ? 'nav-active' : ''} onClick={openLeaderboard}><Trophy size={19} /><span>SIRALAMA</span></button><button className={screen === 'profile' ? 'nav-active' : ''} onClick={() => { setProfileDraft(profileName); setScreen('profile') }}><Music2 size={19} /><span>PROFİL</span></button></nav>
    <div className="safe-space" />
  </main>
}

export default App
