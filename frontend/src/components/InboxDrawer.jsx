import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function InboxDrawer({ isOpen, onClose, user }) {
  const [myCode, setMyCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef(null);

  // Load user's friend code & chat rooms when drawer opens
  useEffect(() => {
    if (!isOpen || !user?.id) return;

    const loadInbox = async () => {
      const { data: profile } = await supabase
        .from('profiles')
        .select('friend_code')
        .eq('id', user.id)
        .single();

      if (profile?.friend_code) setMyCode(profile.friend_code);

      const { data: roomRows } = await supabase
        .from('chat_rooms')
        .select(`
          id,
          user_a,
          user_b,
          last_activity_at,
          profile_a:profiles!chat_rooms_user_a_fkey(id, display_name, avatar_url, friend_code),
          profile_b:profiles!chat_rooms_user_b_fkey(id, display_name, avatar_url, friend_code)
        `)
        .order('last_activity_at', { ascending: false });

      if (roomRows) {
        const formatted = roomRows.map((r) => {
          const friend = r.user_a === user.id ? r.profile_b : r.profile_a;
          return {
            id: r.id,
            last_activity_at: r.last_activity_at,
            friend: friend || { display_name: 'Friend', friend_code: '' },
          };
        });
        setRooms(formatted);
      }
    };

    loadInbox();
  }, [isOpen, user?.id]);

  // Load messages & subscribe to Realtime for the active room
  useEffect(() => {
    if (!activeRoom?.id) return;

    const fetchMessages = async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('room_id', activeRoom.id)
        .order('created_at', { ascending: true });

      setMessages(data || []);
    };

    fetchMessages();

    const channel = supabase
      .channel(`room:${activeRoom.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `room_id=eq.${activeRoom.id}`,
        },
        (payload) => {
          setMessages((prev) =>
            prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
          filter: `room_id=eq.${activeRoom.id}`,
        },
        (payload) => {
          setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeRoom?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCopyCode = () => {
    if (!myCode) return;
    navigator.clipboard.writeText(myCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAddFriend = async (e) => {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;

    setAdding(true);
    setAddError('');

    const { data: roomId, error } = await supabase.rpc('add_friend_by_code', {
      target_code: friendCodeInput.trim(),
    });

    setAdding(false);

    if (error) {
      setAddError(error.message);
      return;
    }

    setFriendCodeInput('');
    // Refresh rooms list and open the new chat
    const { data: roomRow } = await supabase
      .from('chat_rooms')
      .select(`
        id,
        user_a,
        user_b,
        last_activity_at,
        profile_a:profiles!chat_rooms_user_a_fkey(id, display_name, avatar_url, friend_code),
        profile_b:profiles!chat_rooms_user_b_fkey(id, display_name, avatar_url, friend_code)
      `)
      .eq('id', roomId)
      .single();

    if (roomRow) {
      const friend = roomRow.user_a === user.id ? roomRow.profile_b : roomRow.profile_a;
      const newRoomObj = { id: roomRow.id, last_activity_at: roomRow.last_activity_at, friend };
      setRooms((prev) => [newRoomObj, ...prev.filter((r) => r.id !== newRoomObj.id)]);
      setActiveRoom(newRoomObj);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = newMessage.trim();
    if (!text || !activeRoom?.id || sending) return;

    setSending(true);
    setNewMessage('');

    const { error } = await supabase.from('messages').insert({
      room_id: activeRoom.id,
      sender_id: user.id,
      content: text,
    });

    setSending(false);
    if (error) setNewMessage(text);
  };

  if (!isOpen) return null;

  return (
    <div className="inbox-backdrop" onClick={onClose}>
      <aside className="inbox-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="inbox-header">
          {activeRoom ? (
            <button type="button" className="inbox-back-btn" onClick={() => setActiveRoom(null)}>
              ← Back
            </button>
          ) : (
            <h3>Inbox</h3>
          )}
          {activeRoom && <h4>{activeRoom.friend.display_name}</h4>}
          <button type="button" className="inbox-close-btn" onClick={onClose} aria-label="Close inbox">
            ✕
          </button>
        </div>

        {!activeRoom ? (
          <div className="inbox-body">
            {/* My Friend Code */}
            <div className="friend-code-card">
              <span>Your Friend Code</span>
              <div className="friend-code-row">
                <strong>{myCode || '...'}</strong>
                <button type="button" onClick={handleCopyCode}>
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Add Friend Form */}
            <form className="add-friend-form" onSubmit={handleAddFriend}>
              <input
                type="text"
                placeholder="Enter code (e.g. CLST-7K2P)"
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value)}
                disabled={adding}
              />
              <button type="submit" disabled={adding}>
                {adding ? '...' : 'Add'}
              </button>
            </form>
            {addError && <p className="inbox-error">{addError}</p>}

            {/* Friends List */}
            <div className="inbox-rooms-list">
              {rooms.length === 0 ? (
                <p className="inbox-empty">No chats yet. Share your code or add a friend above.</p>
              ) : (
                rooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    className="inbox-room-item"
                    onClick={() => setActiveRoom(room)}
                  >
                    <div className="inbox-avatar">
                      {room.friend.avatar_url ? (
                        <img src={room.friend.avatar_url} alt={room.friend.display_name} />
                      ) : (
                        (room.friend.display_name || 'F').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="inbox-room-meta">
                      <strong>{room.friend.display_name}</strong>
                      <span>{room.friend.friend_code}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="chat-view">
            <div className="chat-notice">
              Chats auto-delete after 15 mins of inactivity.
            </div>

            <div className="chat-messages">
              {messages.length === 0 ? (
                <p className="inbox-empty">Say hi! Messages disappear after 15 mins of silence.</p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.sender_id === user.id;
                  return (
                    <div key={msg.id} className={`chat-bubble ${isMine ? 'mine' : 'theirs'}`}>
                      <p>{msg.content}</p>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="chat-input-bar" onSubmit={handleSendMessage}>
              <input
                type="text"
                placeholder="Message..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                maxLength={1000}
              />
              <button type="submit" disabled={sending || !newMessage.trim()}>
                Send
              </button>
            </form>
          </div>
        )}
      </aside>
    </div>
  );
}