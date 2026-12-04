"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  MessageSquareMore,
  Phone,
  Video,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import CallPanel from "@/components/call/CallPanel";
import ChatWindow from "@/components/chat/ChatWindow";
import type { CallKind, ChatMessage, User, WebRTCCall } from "@/types";

interface CommunicationPanelProps {
  currentUser: User;
  selectedUser: User;
  onlineUsers: Set<string>;
  call: WebRTCCall;
  onBack: () => void;
  /** Lets the workspace update the contact-list preview after a send. */
  onOutgoingMessage?: (message: ChatMessage) => void;
  /** Clears the unread badge once the open conversation is read. */
  onMarkedSeen?: (peerId: string) => void;
}

type Tab = "chat" | CallKind;

const TABS: Array<{ id: Tab; label: string; icon: typeof Phone }> = [
  { id: "chat", label: "Chat", icon: MessageSquareMore },
  { id: "audio", label: "Audio", icon: Phone },
  { id: "video", label: "Video", icon: Video },
];

/**
 * The right-hand workspace for a selected contact.
 * Switches between chat, audio call, and video call, and shows call UI instead
 * of the tabs whenever a call is in progress.
 */
const CommunicationPanel = ({
  currentUser,
  selectedUser,
  onlineUsers,
  call,
  onBack,
  onOutgoingMessage,
  onMarkedSeen,
}: CommunicationPanelProps) => {
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const isOnline = onlineUsers.has(selectedUser._id);
  const inCall = call.status !== "idle";

  // Always return to chat when the user picks a different contact.
  useEffect(() => {
    setActiveTab("chat");
  }, [selectedUser._id]);

  /** Ends any active call before navigating back to the contact list. */
  const handleBack = () => {
    if (inCall) call.endCall();
    onBack();
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-slate-900/40">
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-800 hover:text-white md:hidden"
            aria-label="Back to contacts"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <Avatar name={selectedUser.name} size="md" online={isOnline} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white sm:text-base">
              {selectedUser.name}
            </p>
            <p
              className={`text-xs ${
                isOnline ? "text-emerald-400" : "text-slate-500"
              }`}
            >
              {isOnline ? "Online" : "Offline"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-800/70 p-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && !inCall;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                disabled={inCall}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition sm:px-3 ${
                  isActive
                    ? "bg-indigo-500 text-white shadow"
                    : "text-slate-400 hover:bg-slate-700/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                }`}
                aria-label={tab.label}
                title={tab.label}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {inCall ? (
          <CallPanel
            call={call}
            contact={selectedUser}
            defaultKind={call.kind}
            onClose={() => {
              call.endCall();
              setActiveTab("chat");
            }}
          />
        ) : activeTab === "chat" ? (
          <ChatWindow
            currentUser={currentUser}
            selectedUser={selectedUser}
            onOutgoingMessage={onOutgoingMessage}
            onMarkedSeen={onMarkedSeen}
          />
        ) : (
          <CallPanel call={call} contact={selectedUser} defaultKind={activeTab} />
        )}
      </div>
    </div>
  );
};

export default CommunicationPanel;
