'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation'; // NEW IMPORTS
import { supabase } from '../utils/supabase';

const NOTIFICATION_SOUND = 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3';

export default function Dashboard({ session }: { session: any }) {
  // NEW: Router Hooks
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const activeChatId = searchParams.get('chat'); // Read URL param

  const [activeTab, setActiveTab] = useState<'search' | 'requests' | 'chat'>('search');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  
  // Data States
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<string[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  
  // Chat States
  const [selectedFriend, setSelectedFriend] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Unread Counts
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [notification, setNotification] = useState<{ message: string, sender: string } | null>(null);

  const processedMessageIds = useRef<Set<number>>(new Set());

  const totalUnread = useMemo(() => {
    return Object.values(unreadCounts).reduce((a, b) => a + b, 0);
  }, [unreadCounts]);

  // --- NEW: URL SYNC LOGIC ---
  // This ensures the Back Button works for Chat
  useEffect(() => {
    if (activeChatId) {
      // If URL has ?chat=ID, try to find that friend
      const friend = friends.find(f => f.id === activeChatId);
      if (friend) {
        setSelectedFriend(friend);
        setActiveTab('chat');
        // Mark as read immediately if opening via URL
        markAsRead(friend.id);
      }
    } else {
      // If URL has no chat param, close the chat window
      setSelectedFriend(null);
    }
  }, [activeChatId, friends]); // Re-run when URL or Friends list changes

  // --- FETCHERS ---
  const fetchUnreadMessages = useCallback(async () => {
    const { data } = await supabase
      .from('messages')
      .select('sender_id')
      .eq('receiver_id', session.user.id)
      .eq('is_read', false);

    if (data) {
      const counts: Record<string, number> = {};
      data.forEach((msg) => {
        counts[msg.sender_id] = (counts[msg.sender_id] || 0) + 1;
      });
      setUnreadCounts(counts);
    }
  }, [session.user.id]);

  const fetchIncomingRequests = useCallback(async () => {
    const { data } = await supabase
      .from('friend_requests')
      .select('*, sender:sender_id(email, full_name)')
      .eq('receiver_email', session.user.email)
      .eq('status', 'pending');
    if (data) setIncomingRequests(data);
  }, [session.user.email]);

  const fetchOutgoingRequests = useCallback(async () => {
    const { data } = await supabase
      .from('friend_requests')
      .select('receiver_email')
      .eq('sender_id', session.user.id)
      .eq('status', 'pending');
    if (data) setOutgoingRequests(data.map(r => r.receiver_email));
  }, [session.user.id]);

  const fetchFriends = useCallback(async () => {
    const { data: connections } = await supabase
      .from('friend_requests')
      .select('*')
      .or(`sender_id.eq.${session.user.id},receiver_email.eq.${session.user.email}`)
      .eq('status', 'accepted');

    if (!connections || connections.length === 0) {
      setFriends([]);
      return;
    }
    const friendIdentifiers = connections.map(c => 
       c.sender_id === session.user.id ? c.receiver_email : c.sender_id
    );
    const { data: profiles } = await supabase
      .from('profiles')
      .select('*')
      .or(`email.in.(${friendIdentifiers.filter(x => x.includes('@')).join(',')}),id.in.(${friendIdentifiers.filter(x => !x.includes('@')).join(',')})`);
    setFriends(profiles || []);
  }, [session.user.id, session.user.email]);

  const fetchChatMessages = async (friendId: string) => {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .or(`and(sender_id.eq.${session.user.id},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${session.user.id})`)
      .order('created_at', { ascending: true });
    if (data) setChatMessages(data);
    setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  // --- ACTIONS ---
  const markAsRead = async (friendId: string) => {
    setUnreadCounts(prev => ({ ...prev, [friendId]: 0 }));
    await supabase.from('messages').update({ is_read: true }).eq('sender_id', friendId).eq('receiver_id', session.user.id).eq('is_read', false);
  };

  // NEW: Updated Selection Logic
  const handleSelectFriend = (friend: any) => {
    // Instead of setting state, we PUSH to the URL.
    // The useEffect above will catch this and update the state.
    router.push(`${pathname}?chat=${friend.id}`);
  };
  
  // NEW: Updated Back Logic
  const handleBackToDashboard = () => {
    // Remove the ?chat param to go back to list
    router.push(pathname);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedFriend) return;
    const { error } = await supabase.from('messages').insert({
      sender_id: session.user.id,
      receiver_id: selectedFriend.id,
      content: newMessage
    });
    if (error) console.error('Error sending:', error);
    else setNewMessage('');
  };

  const playNotificationSound = () => {
    const audio = new Audio(NOTIFICATION_SOUND);
    audio.volume = 0.5;
    audio.play().catch(e => console.log("Audio blocked"));
  };

  // --- LISTENERS ---
  useEffect(() => {
    fetchIncomingRequests();
    fetchFriends();
    fetchOutgoingRequests();
    fetchUnreadMessages();

    const requestChannel = supabase.channel('global-requests').on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friend_requests' },
        (payload) => {
          const newRow = payload.new as any;
          const oldRow = payload.old as any;
          const involvedEmail = newRow?.receiver_email || oldRow?.receiver_email;
          const involvedSender = newRow?.sender_id || oldRow?.sender_id;
          if (involvedEmail === session.user.email || involvedSender === session.user.id) {
             if (payload.eventType === 'INSERT' && newRow.receiver_email === session.user.email) playNotificationSound();
             fetchIncomingRequests(); fetchOutgoingRequests(); fetchFriends();
          }
        }
    ).subscribe();

    const messageChannel = supabase.channel('global-messages').on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${session.user.id}` },
      async (payload) => {
        const newMsg = payload.new as any;
        if (processedMessageIds.current.has(newMsg.id)) return;
        processedMessageIds.current.add(newMsg.id);
        playNotificationSound();
        setSelectedFriend(currentSelected => {
          if (currentSelected?.id !== newMsg.sender_id) {
             fetchUnreadMessages();
             supabase.from('profiles').select('full_name').eq('id', newMsg.sender_id).single()
             .then(({ data }) => {
                setNotification({ message: newMsg.content, sender: data?.full_name || 'Someone' });
                setTimeout(() => setNotification(null), 4000);
             });
          } else {
             markAsRead(newMsg.sender_id);
          }
          return currentSelected;
        });
      }
    ).subscribe();

    return () => { supabase.removeChannel(requestChannel); supabase.removeChannel(messageChannel); };
  }, [session.user.email, session.user.id]);

  useEffect(() => {
    if (!selectedFriend) return;
    fetchChatMessages(selectedFriend.id);
    const chatChannel = supabase.channel(`chat:${selectedFriend.id}`).on(
      'postgres_changes', 
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_id=in.(${session.user.id},${selectedFriend.id})` }, 
      (payload) => {
        const newMsg = payload.new as any;
        setChatMessages((prev) => {
            if (prev.some(m => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
        });
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
        if (newMsg.receiver_id === session.user.id) markAsRead(newMsg.sender_id);
      }
    ).subscribe();
    return () => { supabase.removeChannel(chatChannel); };
  }, [selectedFriend]);

  // --- SEARCH ACTIONS ---
  const handleSearch = async () => {
    if (!searchTerm) return;
    await fetchFriends(); await fetchOutgoingRequests(); await fetchIncomingRequests();
    const { data } = await supabase.from('profiles').select('*').or(`email.ilike.%${searchTerm}%,full_name.ilike.%${searchTerm}%`).neq('id', session.user.id);
    if (data) setSearchResults(data);
  };
  const clearSearch = () => { setSearchTerm(''); setSearchResults([]); };
  const sendRequest = async (email: string) => {
    setOutgoingRequests([...outgoingRequests, email]);
    await supabase.from('friend_requests').insert({ sender_id: session.user.id, receiver_email: email });
  };
  const cancelSentRequest = async (email: string) => {
    setOutgoingRequests(outgoingRequests.filter(e => e !== email));
    await supabase.from('friend_requests').delete().eq('sender_id', session.user.id).eq('receiver_email', email).eq('status', 'pending');
  };
  const acceptRequest = async (id: number) => {
    await supabase.from('friend_requests').update({ status: 'accepted' }).eq('id', id);
    setIncomingRequests(incomingRequests.filter(r => r.id !== id));
    fetchFriends(); 
  };
  const declineRequest = async (id: number) => {
    await supabase.from('friend_requests').delete().eq('id', id);
    setIncomingRequests(incomingRequests.filter(r => r.id !== id));
  };

  // --- RENDER ---
  if (activeTab === 'chat' && selectedFriend) {
    return (
      <div className="flex flex-col h-screen bg-gray-50">
        <div className="bg-white px-4 py-3 border-b flex items-center gap-3 shadow-sm sticky top-0 z-10">
          {/* UPDATED: Uses the router function to clear the URL param */}
          <button onClick={handleBackToDashboard} className="text-blue-600 font-bold text-sm hover:bg-blue-50 p-2 rounded-lg">← Back</button>
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center font-bold">{selectedFriend.full_name?.[0]?.toUpperCase()}</div>
             <div><p className="font-bold text-gray-900 leading-tight">{selectedFriend.full_name}</p><p className="text-xs text-gray-500">{selectedFriend.email}</p></div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {chatMessages.length === 0 && <div className="text-center text-gray-400 mt-10 text-sm">Say hello to start the conversation!</div>}
          {chatMessages.map((msg) => {
            const isMe = msg.sender_id === session.user.id;
            return (
              <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] p-3 rounded-2xl text-sm ${isMe ? 'bg-blue-600 text-white rounded-br-none' : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none'}`}>
                  {msg.content}
                </div>
              </div>
            );
          })}
          <div ref={chatScrollRef} />
        </div>
        <div className="p-3 bg-white border-t">
          <div className="flex gap-2 max-w-3xl mx-auto">
            <input 
              className="flex-1 bg-gray-100 border-0 rounded-full px-4 py-3 text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
            />
            <button onClick={sendMessage} disabled={!newMessage.trim()} className="bg-blue-600 text-white w-12 h-12 rounded-full flex items-center justify-center hover:bg-blue-700 disabled:opacity-50 transition">➤</button>
          </div>
        </div>
      </div>
    );
  }

  // ... (Rest of the render return remains the same, but `handleSelectFriend` is now used for clicking friends)
  return (
    <div className="flex flex-col h-screen bg-gray-50 relative">
      {notification && (
        <div className="fixed top-5 right-5 z-50 bg-white border border-blue-100 shadow-xl rounded-xl p-4 flex items-center gap-3 animate-bounce-in max-w-sm">
          <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold">!</div>
          <div><p className="text-sm font-bold text-gray-900">{notification.sender}</p><p className="text-xs text-gray-500 truncate max-w-[200px]">{notification.message}</p></div>
          <button onClick={() => setNotification(null)} className="text-gray-400 hover:text-gray-600 ml-2">✕</button>
        </div>
      )}

      <header className="bg-white border-b px-6 py-4 flex justify-between items-center sticky top-0 z-10">
        <h1 className="text-xl font-bold text-blue-600 tracking-tight">Connect.</h1>
        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium text-gray-900">{session.user.user_metadata.full_name || 'User'}</p>
            <button onClick={() => supabase.auth.signOut()} className="text-xs text-red-500 hover:text-red-700">Logout</button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 w-full max-w-3xl mx-auto">
        <div className="flex bg-white rounded-xl shadow-sm p-1.5 mb-6 border border-gray-100">
          {['search', 'requests', 'chat'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${
                activeTab === tab ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-gray-500 hover:bg-gray-50'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === 'requests' && incomingRequests.length > 0 && <span className="ml-2 bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{incomingRequests.length}</span>}
              {tab === 'chat' && totalUnread > 0 && <span className="ml-2 bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{totalUnread}</span>}
            </button>
          ))}
        </div>

        {activeTab === 'search' && (
          <div className="space-y-6">
            <div className="flex gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Search..."
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 pr-10 outline-none text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 transition shadow-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                {searchTerm && <button onClick={clearSearch} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">✕</button>}
              </div>
              <button onClick={handleSearch} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium hover:bg-blue-700 transition">Search</button>
            </div>
            <div className="space-y-3">
              {searchResults.map((user) => {
                const isPending = outgoingRequests.includes(user.email);
                const incomingReq = incomingRequests.find(req => req.sender?.email === user.email);
                if (friends.some(f => f.email === user.email)) return null;
                return (
                  <div key={user.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold">{user.full_name?.[0]?.toUpperCase()}</div>
                      <div><p className="font-semibold text-gray-900">{user.full_name || 'Unknown'}</p><p className="text-xs text-gray-500">{user.email}</p></div>
                    </div>
                    {isPending ? <button onClick={() => cancelSentRequest(user.email)} className="text-xs bg-red-50 text-red-600 px-4 py-2 rounded-full font-bold border border-red-200">Cancel</button> : incomingReq ? <button onClick={() => acceptRequest(incomingReq.id)} className="text-xs bg-green-500 text-white px-4 py-2 rounded-full font-bold hover:bg-green-600 shadow-md shadow-green-200">Accept Request</button> : <button onClick={() => sendRequest(user.email)} className="text-xs bg-blue-50 text-blue-600 px-4 py-2 rounded-full font-bold hover:bg-blue-100">Add</button>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-4">
            {incomingRequests.length === 0 ? <div className="text-center py-20 text-gray-400">No pending requests</div> : 
              incomingRequests.map((req) => (
                <div key={req.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center">
                  <div><p className="font-bold text-gray-900">{req.sender?.full_name}</p><p className="text-xs text-gray-500">wants to connect</p></div>
                  <div className="flex gap-2"><button onClick={() => declineRequest(req.id)} className="bg-gray-100 text-gray-600 px-4 py-2 rounded-lg text-sm font-bold">Decline</button><button onClick={() => acceptRequest(req.id)} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold">Accept</button></div>
                </div>
              ))
            }
          </div>
        )}

        {activeTab === 'chat' && (
           <div className="space-y-3">
             <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Your Friends</h2>
             {friends.length === 0 && <div className="text-center py-10 text-gray-400">No friends yet.</div>}
             {friends.map((friend) => (
               <div key={friend.id} onClick={() => handleSelectFriend(friend)} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition">
                 <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center font-bold">{friend.full_name?.[0]?.toUpperCase()}</div>
                    <div><p className="font-semibold text-gray-900">{friend.full_name || 'Unknown'}</p><p className="text-xs text-gray-500">Tap to chat</p></div>
                 </div>
                 {unreadCounts[friend.id] > 0 && <div className="bg-red-500 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center">{unreadCounts[friend.id]}</div>}
               </div>
             ))}
           </div>
        )}
      </main>
    </div>
  );
}