import { supabase } from './supabase'

export async function upsertClassroom({ code, name, username }) {
  if (!supabase || !code) return null
  const cleanCode = code.trim().toUpperCase()
  const { data, error } = await supabase
    .from('classrooms')
    .upsert(
      {
        code: cleanCode,
        name: (name || cleanCode).trim(),
        created_by: username || 'guest',
      },
      { onConflict: 'code' }
    )
    .select()
    .single()
  if (error) throw error
  return data
}

export async function syncMemberToClassroom({ roomCode, session, stats }) {
  if (!supabase || !roomCode || !session?.username) return null
  const { data, error } = await supabase
    .from('classroom_members')
    .upsert(
      {
        room_code: roomCode.trim().toUpperCase(),
        username: session.username,
        display_name: session.name || session.username,
        level: session.level || '300L',
        streak_days: stats?.streakDays || 0,
        points: stats?.points || 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'room_code,username' }
    )
    .select()
    .single()
  if (error) throw error
  return data
}

export async function fetchClassroomMembers(roomCode) {
  if (!supabase || !roomCode) return []
  const { data, error } = await supabase
    .from('classroom_members')
    .select('*')
    .eq('room_code', roomCode.trim().toUpperCase())
    .order('points', { ascending: false })
  if (error) throw error
  return data || []
}

export async function publishSharedCbt(cbt, { roomCode = null, username = 'guest' } = {}) {
  if (!supabase || !cbt?.shareCode) return null
  const { data, error } = await supabase
    .from('shared_cbts')
    .upsert(
      {
        share_code: cbt.shareCode.trim().toUpperCase(),
        room_code: roomCode ? roomCode.trim().toUpperCase() : null,
        title: cbt.title,
        topic: cbt.topic || 'General',
        duration_seconds: Number(cbt.durationSeconds) || 300,
        questions: cbt.questions || [],
        created_by: username,
      },
      { onConflict: 'share_code' }
    )
    .select()
    .single()
  if (error) throw error
  return data
}

export async function fetchSharedCbtByCode(code) {
  if (!supabase || !code) return null
  const { data, error } = await supabase
    .from('shared_cbts')
    .select('*')
    .eq('share_code', code.trim().toUpperCase())
    .maybeSingle()
  if (error || !data) return null
  return {
    id: `sb-${data.share_code}`,
    shareCode: data.share_code,
    title: data.title,
    topic: data.topic,
    durationSeconds: data.duration_seconds,
    questions: data.questions,
  }
}