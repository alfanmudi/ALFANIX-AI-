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
import { SocialAnalyzerView } from './components/SocialAnalyzerView';
import { ToolsHubView } from './components/ToolsHubView';
import { PlansBillingView } from './components/PlansBillingView';
import { AboutView } from './components/AboutView';
import { SettingsView } from './components/SettingsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { DirectMessagesView } from './components/DirectMessagesView';
import { LiveVoiceOverlay, type LiveVoiceTranscriptTurn } from './components/LiveVoiceOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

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
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [founderLoginHint, setFounderLoginHint] = useState(false);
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
  const [installBarDismissed, setInstallBarDismissed] = useState(() => {
    try {
      return localStorage.getItem('alfinix_install_bar_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const t = getText(language);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0b0b0f' : '#F4F6FB');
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

  const openAuth = (mode: 'signin' | 'signup', isFounderFlow = false) => {
    setAuthModalMode(mode);
    setFounderLoginHint(isFounderFlow);
    setAuthModalOpen(true);
  };

  const handleFounderClick = () => {
    if (firebaseUser) {
      setView('admin');
      setSidebarOpen(false);
      return;
    }
    openAuth('signin', true);
  };

  const handleDismissInstallBar = () => {
    setInstallBarDismissed(true);
    try {
      localStorage.setItem('alfinix_install_bar_dismissed', '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="alfinix-shell">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
          className="alfinix-sidebar-backdrop"
        />
      )}

      {/* Collapsible Left Sidebar (#111117 — hidden on mobile, opens via hamburger) */}
      <aside
        className={`alfinix-sidebar ${sidebarOpen ? 'alfinix-sidebar-open' : ''} ${
          sidebarCollapsed ? 'alfinix-sidebar-collapsed' : ''
        }`}
      >
        <div className="w-[264px] h-full flex flex-col">
          {/* Top Brand + Collapse/Close Row */}
          <div className="h-14 px-3.5 flex items-center justify-between shrink-0" style={{ borderBottom: '1px solid #1f1f2a' }}>
            <button
              type="button"
              onClick={handleNewChat}
              className="alfinix-nav-btn"
              style={{ width: 'auto', padding: '4px 6px' }}
            >
              <AlfanixLogo size={26} showWordmark forceLightText />
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title={language === 'sw' ? 'Funga menyu' : 'Collapse sidebar'}
                aria-label="Collapse sidebar"
                className="alfinix-icon-btn alfinix-desktop-only"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="alfinix-icon-btn alfinix-mobile-only"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary New Chat CTA */}
          <div className="p-3 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="alfinix-hdr-btn w-full justify-start"
              style={{ height: '40px', fontSize: '13px', padding: '0 12px', gap: '8px' }}
            >
              <SquarePen className="w-4 h-4 shrink-0" style={{ color: '#3987FF' }} />
              <span>{t.newChat}</span>
            </button>
          </div>

          {/* Explore AI, Images, Videos, Voice Links */}
          <nav className="px-2.5 space-y-1 shrink-0" aria-label="Workspace navigation">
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
                  className={`alfinix-nav-btn ${active ? 'alfinix-nav-btn-active' : ''}`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? item.color : ''}`} />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Chat History */}
          <div className="mt-4 pt-3 flex-1 flex flex-col min-h-0 px-2.5" style={{ borderTop: '1px solid #1f1f2a' }}>
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider" style={{ color: '#8f8fa4' }}>
                {language === 'sw' ? 'Historia' : 'Chat History'}
              </span>
            </div>

            {chats.length > 3 && (
              <div className="relative mb-2 shrink-0">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: '#8f8fa4' }} />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder={t.searchChats}
                  className="w-full rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white focus:outline-none"
                  style={{ backgroundColor: '#0b0b0f', border: '1px solid #2b2b38' }}
                />
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-1 pb-2">
              {!firebaseUser ? (
                <p className="px-2.5 py-2 text-xs leading-relaxed" style={{ color: '#8f8fa4' }}>
                  {t.signInPrompt}
                </p>
              ) : filteredChats.length === 0 ? (
                <p className="px-2.5 py-2 text-xs" style={{ color: '#8f8fa4' }}>
                  {t.noChats}
                </p>
              ) : (
                filteredChats.map((chat) => {
                  const isActive = view === 'chat' && activeChat?.id === chat.id;
                  const isEditing = editingChatId === chat.id;
                  return (
                    <div
                      key={chat.id}
                      className={`group flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.83rem] ${
                        isActive ? 'alfinix-nav-btn-active' : ''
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
                            className="flex-1 min-w-0 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                            style={{ backgroundColor: '#0b0b0f', border: '1px solid #3987FF' }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveRename(chat.id)}
                            aria-label={t.chat.saveTitle}
                            className="alfinix-icon-btn"
                            style={{ padding: '2px', border: 0, backgroundColor: 'transparent', color: '#20D6C2' }}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSelectChat(chat)}
                            className="flex-1 min-w-0 text-left truncate py-0.5 text-white"
                            style={{ background: 'transparent', border: 0 }}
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
                            className="p-1 opacity-70 hover:opacity-100"
                            style={{ background: 'transparent', border: 0, color: '#a1a1b5' }}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteChat(chat.id)}
                            aria-label={t.chat.delete}
                            className="p-1 opacity-70 hover:opacity-100"
                            style={{ background: 'transparent', border: 0, color: '#f87171' }}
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

          {/* Footer Utilities, Language/Theme & Profile */}
          <div className="p-2.5 space-y-1 shrink-0" style={{ borderTop: '1px solid #1f1f2a' }}>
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
                  className={`alfinix-nav-btn ${active ? 'alfinix-nav-btn-active' : ''}`}
                  style={{ fontSize: '0.82rem', padding: '7px 11px' }}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#3987FF]' : item.id === 'messages' ? 'text-[#20D6C2]' : ''}`} />
                  <span className="truncate whitespace-nowrap flex-1 text-left">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold shrink-0" style={{ backgroundColor: '#20D6C2', color: '#0b0b0f' }}>
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {/* Language + Theme Quick Row inside sidebar */}
            <div className="flex items-center gap-1.5 pt-1.5 px-1">
              <button
                type="button"
                onClick={() => handleLanguageChange(language === 'en' ? 'sw' : 'en')}
                className="alfinix-hdr-btn flex-1 justify-center"
              >
                {language === 'en' ? 'Kiswahili (SW)' : 'English (EN)'}
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                title={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
                aria-label={theme === 'dark' ? t.theme.switchToLight : t.theme.switchToDark}
                className="alfinix-icon-btn"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            {firebaseUser && profile && (
              <button
                type="button"
                onClick={() => {
                  setView('settings');
                  setSidebarOpen(false);
                }}
                className="alfinix-nav-btn mt-1"
                style={{ padding: '8px' }}
              >
                {profile.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                    style={{ border: '1px solid #30303f' }}
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0" style={{ background: 'linear-gradient(135deg,#3987FF,#925CFF)' }}>
                    {(profile.displayName || 'A').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs font-medium text-white truncate">{profile.displayName}</p>
                  <p className="text-[11px] capitalize" style={{ color: '#a1a1b5' }}>{profile.plan}</p>
                </div>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area (#0b0b0f) */}
      <div className="alfinix-main">
        {/* Single-Row Header: ALFINIX AI left | Install App / Login / Sign up / Founder Login right (NO wrap on mobile) */}
        <header className="alfinix-header">
          <div className="alfinix-header-left">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="alfinix-icon-btn alfinix-mobile-only"
              style={{ padding: '6px' }}
            >
              <Menu className="w-4 h-4" />
            </button>

            {sidebarCollapsed && (
              <div className="alfinix-desktop-only items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  title={language === 'sw' ? 'Fungua menyu' : 'Expand sidebar'}
                  aria-label="Expand sidebar"
                  className="alfinix-icon-btn"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  title={t.newChat}
                  aria-label={t.newChat}
                  className="alfinix-icon-btn"
                >
                  <SquarePen className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ background: 'transparent', border: 0, padding: 0, color: '#ffffff' }}
            >
              <span className="font-display text-[13px] sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
                {view === 'chat' ? (
                  <>
                    ALFINIX <span style={{ color: '#3987FF' }}>AI</span>
                  </>
                ) : (
                  activeNavLabel
                )}
              </span>
            </button>
          </div>

          <div className="alfinix-header-right">
            <PWAInstallButton language={language} variant="header" />

            {!firebaseUser ? (
              <>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => openAuth('signin', false)}
                  className="alfinix-hdr-btn"
                >
                  Login
                </button>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => openAuth('signup', false)}
                  className="alfinix-hdr-btn alfinix-hdr-btn-primary"
                >
                  Sign up
                </button>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={handleFounderClick}
                  className="alfinix-hdr-btn alfinix-hdr-btn-founder"
                >
                  Founder Login
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleFounderClick}
                  className="alfinix-hdr-btn alfinix-hdr-btn-founder"
                >
                  {isAdmin ? 'Admin' : 'Founder Login'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('settings');
                    setSidebarOpen(false);
                  }}
                  className="alfinix-hdr-btn"
                >
                  {(profile?.displayName || 'Account').split(' ')[0]}
                </button>
              </>
            )}
          </div>
        </header>

        {/* Dismissible Install App Bar */}
        {!installBarDismissed && (
          <PWAInstallButton
            language={language}
            variant="bar"
            onDismissBar={handleDismissInstallBar}
          />
        )}

        {/* Optional Admin Announcement */}
        {announcement && (
          <div
            className="px-4 py-1.5 text-xs text-center"
            style={{ backgroundColor: '#132038', borderBottom: '1px solid rgba(57,135,255,0.25)', color: '#bfdbfe' }}
          >
            {announcement}
          </div>
        )}

        {/* Missing Key Alert */}
        {keyConfigured === false && (
          <div
            className="px-4 py-1.5 text-xs text-center"
            style={{ backgroundColor: '#2c1f0e', borderBottom: '1px solid rgba(245,158,11,0.35)', color: '#fde68a' }}
          >
            Live AI service key is not configured on the server yet. Add it in server secrets to enable responses.
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 min-h-0 overflow-hidden" style={{ backgroundColor: '#0b0b0f' }}>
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

          {view === 'social' && (
            <SocialAnalyzerView
              language={language}
              onAskInChat={(prompt) => handleLaunchTool('social', prompt)}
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
        onClose={() => {
          setAuthModalOpen(false);
          setFounderLoginHint(false);
        }}
        language={language}
        initialMode={authModalMode}
        founderHint={founderLoginHint}
        onSuccess={() => {
          if (founderLoginHint) {
            setView('admin');
            setSidebarOpen(false);
          }
        }}
      />

      <OfflineIndicator />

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
