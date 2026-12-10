import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, uploadMediaFile } from '../lib/firebase';
import {
  ensureConversation,
  markConversationRead,
  sendDirectMessage,
  toMillis,
} from '../lib/vybexService';
import type { ConversationItem, DirectMessageItem, UserProfile } from '../types/vybex';
import { formatRelativeTime, validateMediaFile } from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';

export function MessagesView({
  currentUser,
  users,
  blockedIds,
  initialTargetUid,
  onToast,
}: {
  currentUser: UserProfile;
  users: UserProfile[];
  blockedIds: string[];
  initialTargetUid?: string | null;
  onToast: (msg: string) => void;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [text, setText] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState('');
  const [attachmentType, setAttachmentType] = useState<'none' | 'image' | 'video'>('none');
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Subscribe to conversations list
  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', currentUser.uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              participantIds: Array.isArray(data.participantIds)
                ? data.participantIds.map(String)
                : [],
              lastMessageText: String(data.lastMessageText ?? ''),
              lastMessageSenderId: String(data.lastMessageSenderId ?? ''),
              unreadBy: Array.isArray(data.unreadBy) ? data.unreadBy.map(String) : [],
              createdAt: toMillis(data.createdAt),
              updatedAt: toMillis(data.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt - a.updatedAt);
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );
    return unsub;
  }, [currentUser.uid]);

  // Open target user conversation if requested
  useEffect(() => {
    if (!initialTargetUid || initialTargetUid === currentUser.uid) return;
    ensureConversation(currentUser.uid, initialTargetUid)
      .then((id) => setActiveConvId(id))
      .catch(() => {});
  }, [initialTargetUid, currentUser.uid]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  // Subscribe to messages in active conversation
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      where('conversationId', '==', activeConvId),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              conversationId: String(data.conversationId),
              senderId: String(data.senderId),
              text: String(data.text ?? ''),
              mediaType: (data.mediaType === 'image' || data.mediaType === 'video'
                ? data.mediaType
                : 'none') as 'none' | 'image' | 'video',
              mediaUrl: String(data.mediaUrl ?? ''),
              readBy: Array.isArray(data.readBy) ? data.readBy.map(String) : [],
              createdAt: toMillis(data.createdAt),
            };
          })
          .sort((a, b) => a.createdAt - b.createdAt);
        setMessages(list);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `conversations/${activeConvId}/messages`
        )
    );
    return unsub;
  }, [activeConvId]);

  // Mark messages read when viewing thread
  useEffect(() => {
    if (!activeConv || messages.length === 0) return;
    void markConversationRead(activeConv, currentUser.uid, messages);
  }, [activeConv, messages, currentUser.uid]);

  const getOtherParticipant = (conv: ConversationItem): UserProfile | undefined => {
    const otherId = conv.participantIds.find((id) => id !== currentUser.uid);
    return users.find((u) => u.uid === otherId);
  };

  const handleStartNewChat = async (targetUid: string) => {
    setPickerOpen(false);
    try {
      const id = await ensureConversation(currentUser.uid, targetUid);
      setActiveConvId(id);
    } catch {
      onToast('Could not open conversation.');
    }
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateMediaFile(file, 'both');
    if (err) return onToast(err);
    setAttachmentFile(file);
    setAttachmentType(file.type.startsWith('video/') ? 'video' : 'image');
    setAttachmentPreview(URL.createObjectURL(file));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const recipientId = activeConv.participantIds.find((id) => id !== currentUser.uid);
    if (!recipientId) return;
    if (blockedIds.includes(recipientId)) {
      return onToast('Unblock this user in Settings before sending a message.');
    }
    if (!text.trim() && !attachmentFile) return;

    setSending(true);
    try {
      let mediaUrl = '';
      if (attachmentFile) {
        mediaUrl = await uploadMediaFile(
          attachmentFile,
          `messages/${activeConv.id}/${currentUser.uid}/${Date.now()}_${attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, '')}`
        );
      }
      await sendDirectMessage(activeConv.id, currentUser, recipientId, {
        text,
        mediaType: attachmentFile ? attachmentType : 'none',
        mediaUrl,
      });
      setText('');
      setAttachmentFile(null);
      setAttachmentPreview('');
      setAttachmentType('none');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const availablePeers = users.filter(
    (u) => u.uid !== currentUser.uid && !blockedIds.includes(u.uid) && u.status === 'active'
  );

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 px-4 h-[calc(100vh-124px)] md:h-[calc(100vh-32px)]">
      <div className="h-full bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Conversation List */}
        <aside
          className={`md:col-span-4 border-r border-[#E5E5EA] dark:border-[#232329] flex flex-col ${
            activeConvId ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-[#E5E5EA] dark:border-[#232329] flex items-center justify-between">
            <h1 className="font-display text-lg font-bold">Messages</h1>
            <button
              type="button"
              onClick={() => setPickerOpen((p) => !p)}
              aria-label="New conversation"
              className="w-9 h-9 rounded-xl bg-[#F4F4F6] dark:bg-[#1C1C21] flex items-center justify-center hover:bg-[#E5E5EA] dark:hover:bg-[#2A2A32] cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          </div>

          {pickerOpen && (
            <div className="p-3 border-b border-[#E5E5EA] dark:border-[#232329] bg-[#FAFAFA] dark:bg-[#0E0E11] space-y-2 max-h-52 overflow-y-auto">
              <p className="text-[11px] font-semibold text-[#6B6B76] dark:text-[#9494A0]">
                Start a chat with
              </p>
              {availablePeers.length === 0 ? (
                <p className="text-xs text-[#6B6B76]">No other active creators yet.</p>
              ) : (
                availablePeers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => void handleStartNewChat(u.uid)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white dark:hover:bg-[#1A1A1F] text-left cursor-pointer"
                  >
                    <MediaAvatar
                      src={u.avatarUrl}
                      alt={u.fullName}
                      username={u.username}
                      size="xs"
                      isOnline={u.isOnline}
                    />
                    <span className="text-xs font-semibold truncate">@{u.username}</span>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-[#E5E5EA] dark:divide-[#232329]">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B6B76] dark:text-[#9494A0] space-y-3">
                <p>No conversations yet.</p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#FF3B30] text-white font-semibold cursor-pointer"
                >
                  Message someone
                </button>
              </div>
            ) : (
              conversations.map((conv) => {
                const peer = getOtherParticipant(conv);
                const isUnread = conv.unreadBy.includes(currentUser.uid);
                const isSelected = conv.id === activeConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F4F4F6] dark:bg-[#1C1C21]'
                        : 'hover:bg-[#FAFAFA] dark:hover:bg-[#18181D]'
                    }`}
                  >
                    <MediaAvatar
                      src={peer?.avatarUrl}
                      alt={peer?.fullName || 'Creator'}
                      username={peer?.username || 'user'}
                      size="md"
                      isOnline={Boolean(peer?.isOnline)}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          @{peer?.username || 'creator'}
                        </span>
                        <span className="text-[11px] text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums">
                          {formatRelativeTime(conv.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-xs truncate ${
                            isUnread
                              ? 'font-semibold text-[#111113] dark:text-white'
                              : 'text-[#6B6B76] dark:text-[#9494A0]'
                          }`}
                        >
                          {conv.lastMessageText || 'Say hello...'}
                        </p>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-[#FF3B30] shrink-0" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <section
          className={`md:col-span-8 flex flex-col h-full ${
            activeConvId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <h2 className="font-display text-xl font-bold">Real-Time Direct Messaging</h2>
              <p className="text-sm text-[#6B6B76] dark:text-[#9494A0] max-w-sm">
                Select a conversation or start a new chat to exchange messages, photos, and videos with read receipts.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              {(() => {
                const peer = getOtherParticipant(activeConv);
                return (
                  <div className="px-4 py-3 border-b border-[#E5E5EA] dark:border-[#232329] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveConvId(null)}
                        className="md:hidden px-2.5 py-1.5 rounded-lg border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold cursor-pointer"
                      >
                        Back
                      </button>
                      <MediaAvatar
                        src={peer?.avatarUrl}
                        alt={peer?.fullName || 'Creator'}
                        username={peer?.username || 'user'}
                        size="sm"
                        isOnline={Boolean(peer?.isOnline)}
                      />
                      <div>
                        <p className="text-sm font-semibold">@{peer?.username || 'creator'}</p>
                        <p className="text-[11px] text-[#6B6B76] dark:text-[#9494A0]">
                          {peer?.isOnline
                            ? 'Active now'
                            : peer?.lastSeenAt
                            ? `Active ${formatRelativeTime(peer.lastSeenAt)} ago`
                            : 'Offline'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAFA] dark:bg-[#0E0E11]">
                {messages.map((m) => {
                  const mine = m.senderId === currentUser.uid;
                  const seenByPeer = m.readBy.some((id) => id !== m.senderId);
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm space-y-2 ${
                          mine
                            ? 'bg-[#FF3B30] text-white'
                            : 'bg-white dark:bg-[#19191E] border border-[#E5E5EA] dark:border-[#232329]'
                        }`}
                      >
                        {m.mediaType !== 'none' && m.mediaUrl && (
                          <div className="rounded-xl overflow-hidden max-w-xs">
                            <ResilientMedia
                              mediaType={m.mediaType}
                              mediaUrl={m.mediaUrl}
                              alt="Shared attachment"
                              controls={m.mediaType === 'video'}
                              className="w-full max-h-60 object-cover"
                            />
                          </div>
                        )}
                        {m.text && <p className="leading-snug break-words">{m.text}</p>}
                      </div>
                      <div className="flex items-center gap-1 mt-1 text-[10px] text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums">
                        <span>{formatRelativeTime(m.createdAt)}</span>
                        {mine &&
                          (seenByPeer ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#FF3B30]" aria-label="Read" />
                          ) : (
                            <Check className="w-3.5 h-3.5" aria-label="Sent" />
                          ))}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] space-y-2"
              >
                {attachmentPreview && (
                  <div className="relative inline-block rounded-xl overflow-hidden border border-[#E5E5EA] dark:border-[#232329]">
                    {attachmentType === 'video' ? (
                      <video src={attachmentPreview} className="h-20 w-28 object-cover" />
                    ) : (
                      <img src={attachmentPreview} alt="Attachment" className="h-20 w-20 object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentFile(null);
                        setAttachmentPreview('');
                        setAttachmentType('none');
                      }}
                      aria-label="Remove attachment"
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="dm-media-upload"
                    aria-label="Attach photo or video"
                    className="w-10 h-10 rounded-xl bg-[#F4F4F6] dark:bg-[#1C1C21] flex items-center justify-center hover:bg-[#E5E5EA] dark:hover:bg-[#2A2A32] cursor-pointer shrink-0"
                  >
                    <ImagePlus className="w-4 h-4" />
                  </label>
                  <input
                    id="dm-media-upload"
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleAttachFile}
                    className="sr-only"
                  />
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Write a message..."
                    aria-label="Message input"
                    className="flex-1 h-10 px-3.5 rounded-xl bg-[#F4F4F6] dark:bg-[#1C1C21] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send message"
                    className="h-10 px-4 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E0352B] disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Send
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
