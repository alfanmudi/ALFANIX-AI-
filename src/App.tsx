import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Check,
  Compass,
  CreditCard,
  Film,
  Image as ImageIcon,
  Info,
  Menu,
  Mic,
  Moon,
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
  DEFAULT_PLATFORM_SETTINGS,
  deleteChatThread,
  ensureUserProfile,
  fetchPlatformSettings,
  listChatMessages,
  listUserChats,
  renameChatThread,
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
  const [authModalOpen, setAuthModalOpen] = useState(false);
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

  const t = getText(language);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0B0F17' : '#FFFFFF');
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

  const primaryLinks: Array<{ id: AppView; label: string; icon: typeof Compass }> = [
    { id: 'tools', label: t.nav.tools, icon: Compass },
    { id: 'voice', label: t.nav.voice, icon: Mic },
    { id: 'images', label: t.nav.images, icon: ImageIcon },
    { id: 'video', label: t.nav.video, icon: Film },
  ];

  const utilityLinks: Array<{ id: AppView; label: string; icon: typeof Settings }> = [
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
    <div className="h-[100dvh] w-full flex bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-hidden transition-colors">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/45 dark:bg-black/65 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* ChatGPT-style Clean Left Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-slate-50 dark:bg-[#080C12] border-r border-slate-200/70 dark:border-white/[0.06] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Row: Brand + New Chat Icon */}
        <div className="h-14 px-3 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex items-center px-1.5 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
          >
            <AlfanixLogo size={26} showWordmark />
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleNewChat}
              title={t.newChat}
              aria-label={t.newChat}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] transition-colors"
            >
              <SquarePen className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Primary New Chat + Explore / Studio Links */}
        <div className="px-2 space-y-0.5 shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[0.875rem] transition-colors ${
              view === 'chat' && !activeChat
                ? 'bg-teal-500/12 dark:bg-teal-500/15 text-teal-800 dark:text-teal-200 font-medium'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]'
            }`}
          >
            <SquarePen className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span>{t.newChat}</span>
          </button>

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
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[0.875rem] transition-colors ${
                  active
                    ? 'bg-slate-200/80 dark:bg-white/[0.09] text-slate-950 dark:text-white font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'}`} />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Chat History */}
        <div className="mt-4 flex-1 flex flex-col min-h-0 px-2">
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-500">
              {language === 'sw' ? 'Historia' : 'Chats'}
            </span>
          </div>

          {chats.length > 4 && (
            <div className="relative mb-2 px-0.5 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder={t.searchChats}
                className="w-full rounded-lg bg-white dark:bg-[#0F1520] border border-slate-200 dark:border-white/[0.08] pl-8 pr-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-500/60 focus:outline-none"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-0.5 pb-2">
            {!firebaseUser ? (
              <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-500 leading-relaxed">
                {t.signInPrompt}
              </p>
            ) : filteredChats.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-500">
                {t.noChats}
              </p>
            ) : (
              filteredChats.map((chat) => {
                const isActive = view === 'chat' && activeChat?.id === chat.id;
                const isEditing = editingChatId === chat.id;
                return (
                  <div
                    key={chat.id}
                    className={`group flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.84rem] transition-colors ${
                      isActive
                        ? 'bg-slate-200/80 dark:bg-white/[0.09] text-slate-950 dark:text-white font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/[0.05]'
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
                          className="flex-1 min-w-0 bg-white dark:bg-[#0B0F17] border border-teal-500/60 rounded px-1.5 py-0.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(chat.id)}
                          aria-label={t.chat.saveTitle}
                          className="p-0.5 text-teal-600 dark:text-teal-400"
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
                          className="p-1 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-opacity"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteChat(chat.id)}
                          aria-label={t.chat.delete}
                          className="p-1 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 transition-opacity"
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

        {/* Bottom Utility Links & Profile */}
        <div className="p-2 border-t border-slate-200/70 dark:border-white/[0.06] space-y-0.5 shrink-0">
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
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-[0.83rem] transition-colors ${
                  active
                    ? 'bg-slate-200/80 dark:bg-white/[0.09] text-slate-950 dark:text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-600 dark:text-teal-400' : ''}`} />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-1">
            {firebaseUser && profile ? (
              <button
                type="button"
                onClick={() => {
                  setView('settings');
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors text-left"
              >
                {profile.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-white/10"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-500 to-sky-600 flex items-center justify-center text-xs font-semibold text-white shrink-0">
                    {(profile.displayName || 'A').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                    {profile.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {profile.plan}
                  </p>
                </div>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={() => setAuthModalOpen(true)}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-semibold text-xs hover:opacity-92 transition-opacity disabled:opacity-50"
              >
                {t.auth.signIn}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Minimal Borderless ChatGPT Top Bar */}
        <header
          className={`h-14 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#0B0F17] ${
            view !== 'chat' ? 'border-b border-slate-200/70 dark:border-white/[0.06]' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] lg:hidden shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate whitespace-nowrap">
              {view === 'chat' ? (
                <>
                  ALFINIX{' '}
                  <span className="bg-gradient-to-r from-teal-600 via-sky-600 to-amber-500 dark:from-teal-400 dark:via-sky-400 dark:to-amber-300 bg-clip-text text-transparent">
                    AI
                  </span>
                </>
              ) : (
                activeNavLabel
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact Language Toggle */}
            <button
              type="button"
              onClick={() => handleLanguageChange(language === 'en' ? 'sw' : 'en')}
              title={language === 'en' ? 'Switch to Kiswahili' : 'Badili kwenda Kiingereza'}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
            >
              {language === 'en' ? 'SW' : 'EN'}
            </button>

            {/* Compact Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
              aria-label={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </header>

        {/* Optional Admin Announcement */}
        {announcement && (
          <div className="px-4 sm:px-6 py-2 bg-teal-50 dark:bg-teal-500/10 border-b border-teal-200 dark:border-teal-400/20 text-xs text-teal-800 dark:text-teal-200 text-center">
            {announcement}
          </div>
        )}

        {/* Missing Key Alert */}
        {keyConfigured === false && (
          <div className="px-4 sm:px-6 py-2 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-400/25 text-xs text-amber-800 dark:text-amber-200 text-center">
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
              onOpenVoiceStudio={() => {
                setView('voice');
                setSidebarOpen(false);
              }}
              initialPrompt={initialPrompt}
              onClearInitialPrompt={() => setInitialPrompt('')}
            />
          )}

          {view === 'voice' && (
            <VoiceStudioView language={language} userId={firebaseUser?.uid || null} />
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

          {view === 'about' && <AboutView language={language} />}

          {view === 'admin' && (
            <AdminConsoleView
              isAdmin={isAdmin}
              adminUid={firebaseUser?.uid || null}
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
      />
    </div>
  );
}
