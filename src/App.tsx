import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Check,
  Compass,
  CreditCard,
  Crown,
  Download,
  Film,
  Image as ImageIcon,
  Info,
  Menu,
  MessageCircle,
  Mic,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  Shield,
  SquarePen,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  checkIsAdminUser,
  createChatThread,
  DEFAULT_PLATFORM_SETTINGS,
  deleteChatThread,
  ensureUserProfile,
  fetchPlatformSettings,
  listChatMessages,
  listUserChats,
  renameChatThread,
  saveChatMessage,
  subscribeDirectThread,
  updateUserPreferences,
} from './lib/firestoreService';
import { fetchHealth } from './lib/apiClient';
import { getText } from './lib/i18n';
import type {
  AppView,
  ChatMessage,
  ChatThread,
  Language,
  PlatformSettings,
  ThemeMode,
  ToolMode,
  UserProfile,
} from './lib/types';
import { AlfanixLogo } from './components/AlfanixLogo';
import { AuthModal } from './components/AuthModal';
import { ChatView } from './components/ChatView';
import { VoiceStudioView } from './components/VoiceStudioView';
import { ImageStudioView } from './components/ImageStudioView';
import { VideoStudioView } from './components/VideoStudioView';
import { ToolsHubView } from './components/ToolsHubView';
import { PlansBillingView } from './components/PlansBillingView';
import { AboutView } from './components/AboutView';
import { SettingsView } from './components/SettingsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { DirectMessagesView } from './components/DirectMessagesView';
import { LiveVoiceOverlay, type LiveVoiceTranscriptTurn } from './components/LiveVoiceOverlay';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('alfinix_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('alfinix_lang') || localStorage.getItem('alfanix_lang');
      return saved === 'sw' ? 'sw' : 'en';
    } catch {
      return 'en';
    }
  });

  const [view, setView] = useState<AppView>('chat');
  const [toolMode, setToolMode] = useState<ToolMode>('general');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup'>('signin');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);

  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChat, setActiveChat] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatSearch, setChatSearch] = useState('');
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [initialPrompt, setInitialPrompt] = useState('');
  const [imageInitialPrompt, setImageInitialPrompt] = useState('');
  const [unreadDirectCount, setUnreadDirectCount] = useState(0);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);

  const t = getText(language);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#101522' : '#F4F6FB');
    }
    try {
      localStorage.setItem('alfinix_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('alfinix_lang', language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    void fetchHealth().then((h) => {
      if (h) setKeyConfigured(h.keyConfigured);
    });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const [prof, adminFlag, userChats, platSettings] = await Promise.all([
            ensureUserProfile(
              user.uid,
              user.displayName || user.email?.split('@')[0] || 'ALFINIX Member',
              user.email || '',
              user.photoURL || '',
              language
            ),
            checkIsAdminUser(user.uid, user.email, user.emailVerified),
            listUserChats(user.uid).catch(() => []),
            fetchPlatformSettings(),
          ]);
          setProfile(prof);
          setIsAdmin(adminFlag);
          setChats(userChats);
          setSettings(platSettings);
          if (prof.preferredLanguage === 'en' || prof.preferredLanguage === 'sw') {
            setLanguage(prof.preferredLanguage);
          }
        } catch (err) {
          console.error('Auth hydration error:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setChats([]);
        setActiveChat(null);
        setMessages([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setUnreadDirectCount(0);
      return;
    }
    const unsub = subscribeDirectThread(
      firebaseUser.uid,
      (thread) => setUnreadDirectCount(thread?.unreadForUser || 0),
      () => setUnreadDirectCount(0)
    );
    return () => unsub();
  }, [firebaseUser]);

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    if (firebaseUser) {
      void updateUserPreferences(firebaseUser.uid, { preferredLanguage: nextLang }).catch(() => {});
    }
  };

  const handleNewChat = () => {
    setActiveChat(null);
    setMessages([]);
    setToolMode('general');
    setView('chat');
    setSidebarOpen(false);
  };

  const handleInstallApp = async () => {
    if (!installPrompt) {
      window.alert('To install ALFINIX, use your browser menu and choose “Install app” or “Add to home screen”.');
      return;
    }
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const handleSelectChat = async (thread: ChatThread) => {
    setActiveChat(thread);
    setToolMode((thread.toolMode as ToolMode) || 'general');
    setView('chat');
    setSidebarOpen(false);
    if (!firebaseUser) return;
    try {
      const msgs = await listChatMessages(firebaseUser.uid, thread.id);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  };

  const handleSaveRename = async (chatId: string) => {
    const trimmed = editingTitle.trim();
    setEditingChatId(null);
    if (!trimmed || !firebaseUser) return;
    try {
      await renameChatThread(firebaseUser.uid, chatId, trimmed);
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, title: trimmed } : c)));
      if (activeChat?.id === chatId) {
        setActiveChat((prev) => (prev ? { ...prev, title: trimmed } : prev));
      }
    } catch {
      // Ignore rename error
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteChatThread(firebaseUser.uid, chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChat?.id === chatId) {
        setActiveChat(null);
        setMessages([]);
      }
    } catch {
      // Ignore delete error
    }
  };

  const handleLaunchTool = (mode: ToolMode, starterPrompt: string) => {
    setActiveChat(null);
    setMessages([]);
    setToolMode(mode);
    setInitialPrompt(starterPrompt);
    setView('chat');
    setSidebarOpen(false);
  };

  const handleOpenImageStudioWithPrompt = (prompt: string) => {
    if (prompt) setImageInitialPrompt(prompt);
    setView('images');
    setSidebarOpen(false);
  };

  const filteredChats = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, chatSearch]);

  const primaryLinks: Array<{ id: AppView; label: string; icon: typeof Compass; color: string }> = [
    { id: 'tools', label: t.nav.tools, icon: Compass, color: 'text-[#3987FF]' },
    { id: 'images', label: t.nav.images, icon: ImageIcon, color: 'text-[#925CFF]' },
    { id: 'video', label: t.nav.video, icon: Film, color: 'text-[#20D6C2]' },
    { id: 'voice', label: t.nav.voice, icon: Mic, color: 'text-[#3987FF]' },
  ];

  const utilityLinks: Array<{ id: AppView; label: string; icon: typeof Settings; badge?: number }> = [
    { id: 'messages', label: t.nav.messages, icon: MessageCircle, badge: unreadDirectCount },
    { id: 'plans', label: t.nav.plans, icon: CreditCard },
    { id: 'settings', label: t.nav.settings, icon: Settings },
    { id: 'about', label: t.nav.about, icon: Info },
  ];
  if (isAdmin) {
    utilityLinks.push({ id: 'admin', label: t.nav.admin, icon: Shield });
  }

  const allViews = [
    { id: 'chat' as AppView, label: 'ALFINIX AI' },
    ...primaryLinks,
    ...utilityLinks,
    { id: 'profile' as AppView, label: t.nav.settings },
  ];

  const activeNavLabel = allViews.find((n) => n.id === view)?.label || 'ALFINIX AI';
  const announcement = language === 'sw' ? settings.announcementSw : settings.announcementEn;

  return (
    <div className="h-[100dvh] w-full flex bg-[#F4F6FB] dark:bg-[#101522] text-slate-900 dark:text-[#F5F7FF] overflow-hidden transition-colors duration-200">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-[#0A0E18]/65 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* Collapsible Left Sidebar (#151B2B Charcoal Navy) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 shrink-0 bg-white dark:bg-[#151B2B] border-r border-slate-200/80 dark:border-[#8BA8E0]/[0.12] flex flex-col transition-all duration-200 ease-out overflow-hidden ${
          sidebarOpen ? 'translate-x-0 w-[264px]' : '-translate-x-full lg:translate-x-0'
        } ${sidebarCollapsed ? 'lg:w-0 lg:border-r-0 lg:pointer-events-none' : 'lg:w-[264px]'}`}
      >
        <div className="w-[264px] h-full flex flex-col">
          {/* Top Brand + Collapse Row */}
          <div className="h-14 px-3.5 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex items-center px-1.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
            >
              <AlfanixLogo size={27} showWordmark />
            </button>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title={language === 'sw' ? 'Funga menyu' : 'Collapse sidebar'}
                aria-label="Collapse sidebar"
                className="hidden lg:flex p-2 rounded-lg text-slate-500 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <PanelLeftClose className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="p-2 rounded-lg text-slate-500 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF] lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary New Chat CTA */}
          <div className="px-3 pb-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#3987FF]/12 to-[#925CFF]/12 dark:from-[#3987FF]/18 dark:to-[#925CFF]/18 hover:from-[#3987FF]/22 hover:to-[#925CFF]/24 border border-[#3987FF]/25 dark:border-[#3987FF]/30 text-sm font-medium text-slate-900 dark:text-[#F5F7FF] transition-all"
            >
              <SquarePen className="w-4 h-4 text-[#3987FF] shrink-0" />
              <span>{t.newChat}</span>
            </button>
          </div>

          {/* Explore AI, Images, Videos, Voice Links */}
          <nav className="px-2.5 space-y-0.5 shrink-0" aria-label="Workspace navigation">
            {primaryLinks.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[0.875rem] transition-all ${
                    active
                      ? 'bg-slate-100 dark:bg-white/[0.08] text-slate-950 dark:text-[#F5F7FF] font-medium border border-slate-200/70 dark:border-[#8BA8E0]/15'
                      : 'text-slate-600 dark:text-[#A6AEC0] hover:text-slate-950 dark:hover:text-[#F5F7FF] hover:bg-slate-100/80 dark:hover:bg-white/[0.045] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? item.color : ''}`} />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Chat History */}
          <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-[#8BA8E0]/[0.1] flex-1 flex flex-col min-h-0 px-2.5">
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-[#A6AEC0]/70">
                {language === 'sw' ? 'Historia' : 'Chat History'}
              </span>
            </div>

            {chats.length > 3 && (
              <div className="relative mb-2 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#A6AEC0]/70 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder={t.searchChats}
                  className="w-full rounded-lg bg-slate-100 dark:bg-[#101522] border border-slate-200 dark:border-[#8BA8E0]/[0.12] pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A6AEC0]/60 focus:border-[#3987FF]/60 focus:outline-none"
                />
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-0.5 pb-2">
              {!firebaseUser ? (
                <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-[#A6AEC0]/75 leading-relaxed">
                  {t.signInPrompt}
                </p>
              ) : filteredChats.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-[#A6AEC0]/75">
                  {t.noChats}
                </p>
              ) : (
                filteredChats.map((chat) => {
                  const isActive = view === 'chat' && activeChat?.id === chat.id;
                  const isEditing = editingChatId === chat.id;
                  return (
                    <div
                      key={chat.id}
                      className={`group flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.83rem] transition-colors ${
                        isActive
                          ? 'bg-[#3987FF]/12 dark:bg-[#3987FF]/16 text-slate-950 dark:text-[#F5F7FF] font-medium'
                          : 'text-slate-600 dark:text-[#A6AEC0] hover:bg-slate-100 dark:hover:bg-white/[0.045] hover:text-slate-950 dark:hover:text-[#F5F7FF]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1 flex-1 min-w-0">
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleSaveRename(chat.id);
                              if (e.key === 'Escape') setEditingChatId(null);
                            }}
                            autoFocus
                            maxLength={120}
                            className="flex-1 min-w-0 bg-white dark:bg-[#101522] border border-[#3987FF]/60 rounded px-1.5 py-0.5 text-xs text-slate-900 dark:text-[#F5F7FF] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveRename(chat.id)}
                            aria-label={t.chat.saveTitle}
                            className="p-0.5 text-[#20D6C2]"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSelectChat(chat)}
                            className="flex-1 min-w-0 text-left truncate py-0.5"
                          >
                            {chat.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingChatId(chat.id);
                              setEditingTitle(chat.title);
                            }}
                            aria-label={t.chat.rename}
                            className="p-1 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-[#3987FF] transition-opacity"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteChat(chat.id)}
                            aria-label={t.chat.delete}
                            className="p-1 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-400 transition-opacity"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer Utilities & Profile */}
          <div className="p-2.5 border-t border-slate-200/70 dark:border-[#8BA8E0]/[0.1] space-y-0.5 shrink-0">
            {utilityLinks.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-[0.82rem] transition-colors ${
                    active
                      ? 'bg-slate-100 dark:bg-white/[0.08] text-slate-950 dark:text-[#F5F7FF] font-medium'
                      : 'text-slate-600 dark:text-[#A6AEC0] hover:text-slate-950 dark:hover:text-[#F5F7FF] hover:bg-slate-100/80 dark:hover:bg-white/[0.045]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#3987FF]' : item.id === 'messages' ? 'text-[#20D6C2]' : ''}`} />
                  <span className="truncate whitespace-nowrap flex-1 text-left">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#20D6C2] text-[#0A0E18] text-[10px] font-bold tabular-nums shrink-0">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <div className="grid grid-cols-2 gap-1 pt-2">
              <button
                type="button"
                disabled={!authReady}
                onClick={() => {
                  setAuthInitialMode('signin');
                  setAuthModalOpen(true);
                  setSidebarOpen(false);
                }}
                className="rounded-lg border border-slate-200 dark:border-[#8BA8E0]/20 px-2 py-2 text-xs font-medium text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
              >
                Login
              </button>
              <button
                type="button"
                disabled={!authReady}
                onClick={() => {
                  setAuthInitialMode('signup');
                  setAuthModalOpen(true);
                  setSidebarOpen(false);
                }}
                className="rounded-lg bg-[#3987FF] px-2 py-2 text-xs font-semibold text-white hover:bg-[#2876ED] disabled:opacity-50"
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('admin');
                  setSidebarOpen(false);
                }}
                className="rounded-lg border border-slate-200 dark:border-[#8BA8E0]/20 px-2 py-2 text-xs font-medium text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Founder Login
              </button>
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="rounded-lg border border-slate-200 dark:border-[#8BA8E0]/20 px-2 py-2 text-xs font-medium text-slate-700 dark:text-[#D5DCF0] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Install App
              </button>
            </div>

            <div className="pt-1.5">
              {firebaseUser && profile ? (
                <button
                  type="button"
                  onClick={() => {
                    setView('settings');
                    setSidebarOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors text-left"
                >
                  {profile.photoURL ? (
                    <img
                      src={profile.photoURL}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#8BA8E0]/20"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#3987FF] to-[#925CFF] flex items-center justify-center text-xs font-semibold text-white shrink-0">
                      {(profile.displayName || 'A').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                      {profile.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A6AEC0] capitalize">
                      {profile.plan}
                    </p>
                  </div>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area (#101522 Midnight Navy) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Clean Minimal Top Bar */}
        <header
          className={`${
            view === 'chat'
              ? 'min-h-14 h-auto py-2'
              : 'h-14'
          } px-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 shrink-0 backdrop-blur-md z-10 ${
            view === 'chat'
              ? 'bg-[#030611] text-[#F5F7FF]'
              : 'bg-[#F4F6FB]/90 dark:bg-[#101522]/90 border-b border-slate-200/80 dark:border-[#8BA8E0]/[0.1]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="p-2 rounded-lg text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] lg:hidden shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {sidebarCollapsed && (
              <div className="hidden lg:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  title={language === 'sw' ? 'Fungua menyu' : 'Expand sidebar'}
                  aria-label="Expand sidebar"
                  className="p-2 rounded-lg text-[#A6AEC0] hover:text-[#F5F7FF] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <PanelLeftOpen className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  title={t.newChat}
                  aria-label={t.newChat}
                  className="p-2 rounded-lg text-[#A6AEC0] hover:text-[#F5F7FF] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <SquarePen className="w-[18px] h-[18px]" />
                </button>
              </div>
            )}

            {view === 'chat' ? (
              <AlfanixLogo size={32} showTile={false} showWordmark forceLightText />
            ) : (
              <span className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF] truncate whitespace-nowrap">
                {activeNavLabel}
              </span>
            )}
          </div>

          {view === 'chat' ? (
            <div className="flex w-full sm:w-auto items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#8BA8E0]/30 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-medium text-[#E8ECF8] hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
              <button
                type="button"
                disabled={!authReady}
                onClick={() => {
                  setAuthInitialMode('signin');
                  setAuthModalOpen(true);
                  setSidebarOpen(false);
                }}
                className="rounded-xl px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-medium text-[#E8ECF8] hover:bg-white/[0.06] disabled:opacity-50 whitespace-nowrap"
              >
                Login
              </button>
              <button
                type="button"
                disabled={!authReady}
                onClick={() => {
                  setAuthInitialMode('signup');
                  setAuthModalOpen(true);
                  setSidebarOpen(false);
                }}
                className="rounded-xl bg-gradient-to-r from-[#3987FF] to-[#7048E8] px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold text-white shadow-[0_4px_18px_rgba(57,135,255,0.24)] hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('admin');
                  setSidebarOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CDA85B]/70 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold text-[#F5D98D] hover:bg-[#CDA85B]/10 whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5" />
                Founder Login
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleLanguageChange(language === 'en' ? 'sw' : 'en')}
                title={language === 'en' ? 'Switch to Kiswahili' : 'Badili kwenda Kiingereza'}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
              >
                {language === 'en' ? 'SW' : 'EN'}
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                title={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
                aria-label={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
                className="p-2 rounded-lg text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
              </button>
            </div>
          )}
        </header>

        {/* Optional Admin Announcement */}
        {announcement && (
          <div className="px-4 sm:px-6 py-2 bg-[#3987FF]/12 border-b border-[#3987FF]/20 text-xs text-blue-800 dark:text-blue-200 text-center">
            {announcement}
          </div>
        )}

        {/* Missing Key Alert */}
        {keyConfigured === false && (
          <div className="px-4 sm:px-6 py-2 bg-amber-500/12 border-b border-amber-400/25 text-xs text-amber-800 dark:text-amber-200 text-center">
            Live AI service key is not configured on the server yet. Add it in server secrets to enable responses.
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {view === 'chat' && (
            <ChatView
              language={language}
              toolMode={toolMode}
              onToolModeChange={setToolMode}
              userId={firebaseUser?.uid || null}
              activeChat={activeChat}
              messages={messages}
              onMessagesChange={setMessages}
              onChatCreated={(thread) => {
                setActiveChat(thread);
                setChats((prev) => [thread, ...prev.filter((c) => c.id !== thread.id)]);
              }}
              onChatUpdated={(chatId, title, preview, count) => {
                setChats((prev) => {
                  const updated = prev.map((c) =>
                    c.id === chatId ? { ...c, title, lastMessagePreview: preview, messageCount: count } : c
                  );
                  const target = updated.find((c) => c.id === chatId);
                  if (!target) return updated;
                  return [target, ...updated.filter((c) => c.id !== chatId)];
                });
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onOpenImageStudioWithPrompt={handleOpenImageStudioWithPrompt}
              onOpenLiveVoice={() => setLiveVoiceOpen(true)}
              initialPrompt={initialPrompt}
              onClearInitialPrompt={() => setInitialPrompt('')}
            />
          )}

          {view === 'voice' && (
            <VoiceStudioView
              language={language}
              userId={firebaseUser?.uid || null}
              onOpenLiveVoice={() => setLiveVoiceOpen(true)}
            />
          )}

          {view === 'images' && (
            <ImageStudioView
              language={language}
              userId={firebaseUser?.uid || null}
              imageCredits={profile?.imageCredits ?? 0}
              onCreditsUpdated={(delta) =>
                setProfile((prev) =>
                  prev ? { ...prev, imageCredits: Math.max(0, prev.imageCredits + delta) } : prev
                )
              }
              initialPrompt={imageInitialPrompt}
              onClearInitialPrompt={() => setImageInitialPrompt('')}
            />
          )}

          {view === 'video' && (
            <VideoStudioView
              language={language}
              userId={firebaseUser?.uid || null}
              videoCredits={profile?.videoCredits ?? 0}
              onCreditsUpdated={(delta) =>
                setProfile((prev) =>
                  prev ? { ...prev, videoCredits: Math.max(0, prev.videoCredits + delta) } : prev
                )
              }
            />
          )}

          {view === 'tools' && (
            <ToolsHubView
              language={language}
              onLaunchTool={handleLaunchTool}
              onNavigate={(nextView) => {
                setView(nextView);
                setSidebarOpen(false);
              }}
            />
          )}

          {view === 'plans' && (
            <PlansBillingView
              language={language}
              userId={firebaseUser?.uid || null}
              currentPlan={profile?.plan ?? 'free'}
              settings={settings}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {(view === 'settings' || view === 'profile') && (
            <SettingsView
              language={language}
              onLanguageChange={handleLanguageChange}
              theme={theme}
              onThemeChange={setTheme}
              profile={profile}
              email={firebaseUser?.email || null}
              onProfileUpdated={(name) =>
                setProfile((prev) => (prev ? { ...prev, displayName: name } : prev))
              }
              onOpenAuth={() => setAuthModalOpen(true)}
              onNavigate={(nextView) => {
                setView(nextView);
                setSidebarOpen(false);
              }}
            />
          )}

          {view === 'messages' && (
            <DirectMessagesView
              language={language}
              userId={firebaseUser?.uid || null}
              profile={profile}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}

          {view === 'about' && <AboutView language={language} />}

          {view === 'admin' && (
            <AdminConsoleView
              isAdmin={isAdmin}
              adminUid={firebaseUser?.uid || null}
              adminName={profile?.displayName || 'Alfan Mudi · ALFINIX Team'}
              settings={settings}
              onSettingsUpdated={setSettings}
            />
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        language={language}
        initialMode={authInitialMode}
      />

      <LiveVoiceOverlay
        open={liveVoiceOpen}
        language={language}
        onLanguageChange={handleLanguageChange}
        userId={firebaseUser?.uid || null}
        onClose={() => setLiveVoiceOpen(false)}
        onSyncTranscript={(voiceTurns: LiveVoiceTranscriptTurn[]) => {
          if (voiceTurns.length === 0) return;
          const baseTitle = voiceTurns[0].userText.replace(/\s+/g, ' ').slice(0, 64) || 'Live Voice Chat';
          const uid = firebaseUser?.uid || null;

          void (async () => {
            let thread = activeChat;
            let threadId = thread?.id || `local-live-${Date.now()}`;
            let isNew = false;

            if (uid && !thread) {
              try {
                thread = await createChatThread(uid, baseTitle, language, toolMode);
                threadId = thread.id;
                isNew = true;
                setActiveChat(thread);
                setChats((prev) => [thread as ChatThread, ...prev.filter((c) => c.id !== threadId)]);
              } catch {
                // Keep turns locally even if persistence fails
              }
            }

            const newMsgs: ChatMessage[] = [];
            voiceTurns.forEach((turn, idx) => {
              newMsgs.push({
                id: `lv-u-${Date.now()}-${idx}`,
                ownerId: uid || 'guest',
                chatId: threadId,
                role: 'user',
                content: turn.userText,
                model: 'user',
                attachmentNames: [],
              });
              if (turn.aiText) {
                newMsgs.push({
                  id: `lv-a-${Date.now()}-${idx}`,
                  ownerId: uid || 'guest',
                  chatId: threadId,
                  role: 'assistant',
                  content: turn.aiText,
                  model: 'ALFINIX Live Voice',
                  attachmentNames: [],
                });
              }
            });

            setMessages((prev) => [...prev, ...newMsgs]);

            if (uid && thread) {
              let runningCount = messages.length;
              for (const m of newMsgs) {
                runningCount += 1;
                void saveChatMessage(
                  uid,
                  threadId,
                  m.role,
                  m.content,
                  m.model,
                  [],
                  {
                    title: isNew && runningCount === 1 ? baseTitle : undefined,
                    messageCount: runningCount,
                  }
                ).catch(() => {});
              }
              const lastMsg = newMsgs[newMsgs.length - 1];
              setChats((prev) => {
                const updated = prev.map((c) =>
                  c.id === threadId
                    ? {
                        ...c,
                        title: isNew ? baseTitle : c.title,
                        lastMessagePreview: lastMsg.content.replace(/\s+/g, ' ').slice(0, 140),
                        messageCount: runningCount,
                      }
                    : c
                );
                const target = updated.find((c) => c.id === threadId);
                return target ? [target, ...updated.filter((c) => c.id !== threadId)] : updated;
              });
            }
          })();
        }}
      />
    </div>
  );
}
