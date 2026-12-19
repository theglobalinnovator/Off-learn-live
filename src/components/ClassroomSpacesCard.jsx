import { useState } from 'react'
import { Users, Plus } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export default function ClassroomSpacesCard({ classrooms = [], onJoinClassroom }) {
  const [roomCode, setRoomCode] = useState('')
  const [roomName, setRoomName] = useState('')

  function handleSubmit(e) {
    e.preventDefault()
    const code = roomCode.trim().toUpperCase()
    if (!code) return
    onJoinClassroom?.({
      code,
      title: roomName.trim() || code,
      joinedAt: new Date().toLocaleDateString(),
    })
    setRoomCode('')
    setRoomName('')
  }

  return (
    <Card className="p-7">
      <CardHeader className="mb-5">
        <CardTitle className="flex items-center gap-2 text-xl">
          <Users className="h-5 w-5 text-amber" />
          Classroom Spaces
        </CardTitle>
        <CardDescription>
          Join or create a class room code to group shared packs, Q&amp;A threads, and cohort streaks.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input
          type="text"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value)}
          placeholder="Room code (e.g. GET307-A)"
          className="rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
        />
        <input
          type="text"
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
          placeholder="Course / group name (optional)"
          className="rounded-xl border border-white/15 bg-navy px-4 py-2.5 text-xs text-surface"
        />
        <Button type="submit" size="sm" className="justify-center px-6">
          <Plus className="h-4 w-4" /> Join / Create room
        </Button>
      </form>

      {classrooms.length === 0 ? (
        <p className="mt-4 text-xs text-muted">No classrooms joined yet.</p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classrooms.map((room) => (
            <div
              key={room.code}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-navy/55 p-3.5 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-bold text-surface">{room.title || room.code}</p>
                <p className="mt-0.5 font-mono text-[11px] text-amber">{room.code}</p>
              </div>
              <Badge variant="green">Joined</Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}