import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function InboxDrawer({
  isOpen,
  onClose,
  user,
  items = [],
  pendingShare = null,
  onClearPendingShare,
}) {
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

  // Fit Check picker state
  const [showPicker, setShowPicker] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const messagesEndRef = useRef(null);

  // If the user selected clothes to share, pre-select them in the picker.
  useEffect(() => {
    if (pendingShare) {
      setActiveRoom(null);
      setSelectedIds([]);
    }
  }, [pendingShare]);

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

  const toggleItemSelection = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) return prev; // Max 4 items per Fit Check
      return [...prev, id];
    });
  };

  const sendFitCheck = async (targetRoom, chosenItems, captionText) => {
    if (!targetRoom?.id || chosenItems.length === 0 || sending) return;

    setSending(true);
    const payloadItems = chosenItems.map((i) => ({
      name: i.name || 'Clothing Item',
      category: i.category || '',
      color: i.color || '',
      image_url: i.imageUrl || i.image_url || '',
    }));

    const { error } = await supabase.from('messages').insert({
      room_id: targetRoom.id,
      sender_id: user.id,
      content: captionText.trim() || (payloadItems.length > 1 ? 'Fit Check' : payloadItems[0].name),
      metadata: {
        type: 'fit_check',
        items: payloadItems,
      },
    });

    setSending(false);
    if (!error) {
      setNewMessage('');
      setSelectedIds([]);
      setShowPicker(false);
      if (onClearPendingShare) onClearPendingShare();
    }
  };

  const handleOpenRoom = async (room) => {
    setActiveRoom(room);
    if (pendingShare?.items?.length) {
      await sendFitCheck(
        room,
        pendingShare.items,
        pendingShare.caption || pendingShare.title
      );
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!activeRoom?.id || sending) return;

    // If user selected wardrobe items, send a Fit Check message
    if (selectedIds.length > 0) {
      const chosen = items.filter((i) => selectedIds.includes(i.id));
      await sendFitCheck(activeRoom, chosen, newMessage);
      return;
    }

    const text = newMessage.trim();
    if (!text) return;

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
            <button
              type="button"
              className="inbox-back-btn"
              onClick={() => {
                setActiveRoom(null);
                setShowPicker(false);
                setSelectedIds([]);
              }}
            >
              ← Back
            </button>
          ) : (
            <h3>Inbox</h3>
          )}
          {activeRoom && <h4>{activeRoom.friend.display_name}</h4>}
          <button
            type="button"
            className="inbox-close-btn"
            onClick={() => {
              if (onClearPendingShare) onClearPendingShare();
              onClose();
            }}
            aria-label="Close inbox"
          >
            ✕
          </button>
        </div>

        {!activeRoom ? (
          <div className="inbox-body">
            {/* Banner when sharing directly from the wardrobe or outfit generator */}
            {pendingShare && (
              <div className="pending-share-banner">
                {(pendingShare.items?.[0]?.image_url ||
                  pendingShare.items?.[0]?.imageUrl) && (
                  <img
                    src={
                      pendingShare.items[0].image_url ||
                      pendingShare.items[0].imageUrl
                    }
                    alt={pendingShare.title}
                  />
                )}
                <div>
                  <span>
                    Tap a friend to share ({pendingShare.items?.length || 0} items)
                  </span>
                  <strong>{pendingShare.title}</strong>
                </div>
                <button type="button" onClick={onClearPendingShare} aria-label="Cancel share">
                  ✕
                </button>
              </div>
            )}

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
                    onClick={() => handleOpenRoom(room)}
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
                      <span>
                        {pendingShare ? 'Tap to send Fit Check →' : room.friend.friend_code}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="chat-view">
            <div className="chat-notice">
              Chats & Fit Checks auto-delete after 15 mins of inactivity.
            </div>

            <div className="chat-messages">
              {messages.length === 0 ? (
                <p className="inbox-empty">Say hi or tap the hanger icon to send a Fit Check!</p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.sender_id === user.id;
                  const fitItems = msg.metadata?.type === 'fit_check' ? msg.metadata.items || [] : [];

                  return (
                    <div key={msg.id} className={`chat-bubble ${isMine ? 'mine' : 'theirs'}`}>
                      {fitItems.length > 0 && (
                        <div className={`fit-check-grid count-${Math.min(fitItems.length, 4)}`}>
                          {fitItems.map((piece, idx) => (
                            <div key={idx} className="fit-check-card">
                              {piece.image_url && (
                                <img src={piece.image_url} alt={piece.name} loading="lazy" />
                              )}
                              <div className="fit-check-meta">
                                <strong>{piece.name}</strong>
                                {(piece.category || piece.color) && (
                                  <span>
                                    {[piece.category, piece.color].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {msg.content && <p className="chat-caption">{msg.content}</p>}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* In-Chat Wardrobe Picker */}
            {showPicker && (
              <div className="fit-picker-panel">
                <div className="fit-picker-header">
                  <span>Pick up to 4 items ({selectedIds.length}/4)</span>
                  <button type="button" onClick={() => setShowPicker(false)}>
                    Done
                  </button>
                </div>
                {items.length === 0 ? (
                  <p className="inbox-empty">Your wardrobe is empty.</p>
                ) : (
                  <div className="fit-picker-grid">
                    {items.map((item) => {
                      const isSelected = selectedIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`fit-picker-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => toggleItemSelection(item.id)}
                        >
                          {(item.imageUrl || item.image_url) && (
                            <img
                              src={item.imageUrl || item.image_url}
                              alt={item.name}
                            />
                          )}
                          <span>{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <form className="chat-input-bar" onSubmit={handleSendMessage}>
              <button
                type="button"
                className={`fit-picker-toggle ${showPicker || selectedIds.length > 0 ? 'active' : ''}`}
                onClick={() => setShowPicker((prev) => !prev)}
                title="Share clothes (Fit Check)"
                aria-label="Share clothes"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 6a2 2 0 1 0-2-2" />
                  <path d="M12 6v2.5L3.5 15a2 2 0 0 0 1.2 3.5h14.6a2 2 0 0 0 1.2-3.5L12 8.5" />
                </svg>
                {selectedIds.length > 0 && <span className="picker-badge">{selectedIds.length}</span>}
              </button>

              <input
                type="text"
                placeholder={
                  selectedIds.length > 0
                    ? `Add caption for ${selectedIds.length} item(s)...`
                    : 'Message...'
                }
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                maxLength={1000}
              />
              <button
                type="submit"
                disabled={sending || (!newMessage.trim() && selectedIds.length === 0)}
              >
                Send
              </button>
            </form>
          </div>
        )}
      </aside>
    </div>
  );
}